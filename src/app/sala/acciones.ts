"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { entorno } from "@/lib/entorno";
import {
  contextoSala,
  esEquipo,
  exigirUsuario,
  puedeEditar,
  type ContextoSala,
} from "@/lib/sala/acceso";
import { ETAPAS_RONDA, ORIGENES } from "@/lib/sala/calculos";
import { invitarPorCorreo } from "@/lib/sala/invitar";
import { leerResumenModelo } from "@/lib/sala/modelo";
import { VERSION_NDA } from "@/lib/sala/nda";
import {
  CARPETAS_INICIALES,
  ESTADOS_CHECKLIST,
  ESTADOS_CLIENTE,
  PILARES_SALA,
  TEMAS_SALA,
  TIPOS_SALA,
  INSTRUMENTOS,
  documentosFijos,
  plantillaChecklist,
  type TipoSala,
  type TipoFijo,
} from "@/lib/sala/plantilla";
import { clienteServicio, clienteUsuario } from "@/lib/supabase/clientes";

/**
 * Acciones de la sala. Cada una verifica el rol en el servidor y escribe con la sesión del usuario,
 * así que las políticas de acceso se aplican de nuevo en la base de datos. La clave secreta se usa
 * solo donde es imprescindible (almacenamiento, invitaciones, aceptación del acuerdo) y siempre
 * después de verificar el permiso.
 */

export type Estado = { ok: boolean; mensaje: string } | null;

const uuid = z.uuid();
const texto = (max: number) => z.string().trim().max(max);
const opcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((s) => (s === "" ? null : s));
const monto = z
  .string()
  .trim()
  .transform((s) => s.replace(/\./g, "").replace(",", "."))
  .transform((s) => (s === "" ? null : Number(s)))
  .refine(
    (n) => n === null || (Number.isFinite(n) && n >= 0 && n < 1e15),
    "monto inválido",
  );

const campo = (form: FormData, k: string) => String(form.get(k) ?? "");

function falla(e: unknown): Estado {
  const msg = e instanceof Error ? e.message : String(e);
  console.error("[sala]", msg);
  if (/solo la consultora/.test(msg))
    return { ok: false, mensaje: "Eso solo lo puede hacer la consultora." };
  if (/row-level security|permission denied/.test(msg))
    return { ok: false, mensaje: "No tienes permiso para hacer eso." };
  if (/confirmación no coincide/.test(msg))
    return { ok: false, mensaje: "El nombre no coincide con el de la sala." };
  if (/duplicate key/.test(msg))
    return { ok: false, mensaje: "Ya existe un registro con esos datos." };
  return { ok: false, mensaje: "No se pudo guardar. Intenta de nuevo." };
}

async function interno(
  salaId: string,
): Promise<Extract<ContextoSala, { sala: unknown }>> {
  const ctx = await contextoSala(salaId);
  if (ctx.rol === "inversionista") throw new Error("permission denied");
  return ctx;
}
async function equipo(salaId: string) {
  const ctx = await interno(salaId);
  if (ctx.rol !== "equipo") throw new Error("permission denied");
  return ctx;
}
async function editor(salaId: string) {
  const ctx = await interno(salaId);
  if (!puedeEditar(ctx.rol)) throw new Error("permission denied");
  return ctx;
}

function ok<T>(r: {
  data: T;
  error: { message: string } | null;
}): NonNullable<T> {
  if (r.error) throw new Error(r.error.message);
  return r.data as NonNullable<T>;
}

// ---------------------------------------------------------------------------
// Salas
// ---------------------------------------------------------------------------

export async function crearSala(
  _prev: Estado,
  form: FormData,
): Promise<Estado> {
  const yo = await exigirUsuario();
  if (!(await esEquipo(yo.id)))
    return { ok: false, mensaje: "Solo la consultora crea salas." };
  const datos = z
    .object({
      empresaId: z.union([uuid, z.literal("")]),
      empresaNueva: texto(200),
      rut: texto(20),
      tipo: z.enum(Object.keys(TIPOS_SALA) as [TipoSala, ...TipoSala[]]),
      nombre: texto(200).min(1),
      moneda: z.enum(["CLP", "UF", "USD"]),
      meta: monto,
    })
    .refine((d) => d.empresaId !== "" || d.empresaNueva.length > 0)
    .safeParse({
      empresaId: campo(form, "empresaId"),
      empresaNueva: campo(form, "empresaNueva"),
      rut: campo(form, "rut"),
      tipo: campo(form, "tipo") || "en_marcha",
      nombre: campo(form, "nombre"),
      moneda: campo(form, "moneda"),
      meta: campo(form, "meta"),
    });
  if (!datos.success)
    return {
      ok: false,
      mensaje:
        "Elige la empresa (o escribe el nombre de una nueva) y el nombre de la sala.",
    };

  let empresaId = datos.data.empresaId;
  if (empresaId === "") {
    // La ficha de empresa no admite inserciones con la sesión del usuario: se crea con la clave de servicio
    // solo después de verificar arriba que quien la pide es del equipo.
    try {
      const empresa = ok(
        await clienteServicio()
          .from("empresas")
          .insert({
            nombre: datos.data.empresaNueva,
            rut: datos.data.rut || null,
            estado_comercial: "cliente",
            origen: "sala",
          })
          .select("id")
          .single(),
      );
      empresaId = empresa.id;
    } catch (e) {
      return falla(e);
    }
  }

  const sb = await clienteUsuario();
  let salaId: string;
  try {
    const sala = ok(
      await sb
        .from("salas")
        .insert({
          empresa_id: empresaId,
          tipo: datos.data.tipo,
          nombre: datos.data.nombre,
          moneda: datos.data.moneda,
          meta_monto: datos.data.meta,
          nda_version: VERSION_NDA,
          created_by: yo.id,
        })
        .select("id")
        .single(),
    );
    salaId = sala.id;
    const carpetas = ok(
      await sb
        .from("sala_carpetas")
        .insert(
          CARPETAS_INICIALES.map((c, i) => ({
            sala_id: salaId,
            nombre: c.nombre,
            orden: i,
            de_consultora: c.deConsultora,
          })),
        )
        .select("id, nombre"),
    );
    const idCarpeta = new Map(carpetas.map((c) => [c.nombre, c.id]));
    ok(
      await sb.from("sala_documentos").insert(
        (
          Object.entries(documentosFijos(datos.data.tipo)) as [
            TipoFijo,
            { nombre: string; carpeta: string },
          ][]
        ).map(([tipo, d]) => ({
          sala_id: salaId,
          carpeta_id: idCarpeta.get(d.carpeta),
          nombre: d.nombre,
          tipo_fijo: tipo,
          created_by: yo.id,
        })),
      ),
    );
    ok(
      await sb.from("sala_checklist").insert(
        plantillaChecklist(datos.data.tipo).map((it, i) => ({
          sala_id: salaId,
          pilar: it.pilar,
          tema: it.tema,
          titulo: it.titulo,
          detalle: it.detalle ?? null,
          orden: i * 10,
        })),
      ),
    );
  } catch (e) {
    return falla(e);
  }
  redirect(`/sala/${salaId}`);
}

export async function guardarSala(
  salaId: string,
  _prev: Estado,
  form: FormData,
): Promise<Estado> {
  try {
    await equipo(salaId);
    const d = z
      .object({
        nombre: texto(200).min(1),
        moneda: z.enum(["CLP", "UF", "USD"]),
        meta: monto,
        fee: z.coerce.number().min(0).max(100),
        feeMinimo: monto,
        umbral: z.coerce.number().int().min(0).max(100),
        instrumento: z.union([
          z.enum(Object.keys(INSTRUMENTOS) as [string, ...string[]]),
          z.literal(""),
        ]),
        valorizacionPre: monto,
        tope: monto,
        descuento: z.union([z.literal(""), z.coerce.number().min(0).max(100)]),
        ticketMinimo: monto,
      })
      .parse({
        nombre: campo(form, "nombre"),
        moneda: campo(form, "moneda"),
        meta: campo(form, "meta"),
        fee: campo(form, "fee").replace(",", "."),
        feeMinimo: campo(form, "feeMinimo"),
        umbral: campo(form, "umbral"),
        instrumento: campo(form, "instrumento"),
        valorizacionPre: campo(form, "valorizacionPre"),
        tope: campo(form, "tope"),
        descuento: campo(form, "descuento").trim().replace(",", "."),
        ticketMinimo: campo(form, "ticketMinimo"),
      });
    const sb = await clienteUsuario();
    ok(
      await sb
        .from("salas")
        .update({
          nombre: d.nombre,
          moneda: d.moneda,
          meta_monto: d.meta,
          fee_exito_pct: d.fee,
          fee_minimo: d.feeMinimo,
          umbral_apertura: d.umbral,
          instrumento: d.instrumento || null,
          valorizacion_pre: d.valorizacionPre,
          tope_valorizacion: d.tope,
          descuento_pct: d.descuento === "" ? null : d.descuento,
          ticket_minimo: d.ticketMinimo,
        })
        .eq("id", salaId),
    );
  } catch (e) {
    if (e instanceof z.ZodError)
      return {
        ok: false,
        mensaje:
          "Revisa los valores: fee, umbral y descuento van de 0 a 100, y los montos deben ser números.",
      };
    return falla(e);
  }
  refresh();
  return { ok: true, mensaje: "Guardado." };
}

export async function cambiarEstadoSala(
  salaId: string,
  estado: string,
): Promise<Estado> {
  try {
    await equipo(salaId);
    const e = z.enum(["preparacion", "abierta", "cerrada"]).parse(estado);
    const sb = await clienteUsuario();
    ok(await sb.from("salas").update({ estado: e }).eq("id", salaId));
  } catch (e) {
    return falla(e);
  }
  refresh();
  return { ok: true, mensaje: "Estado actualizado." };
}

/**
 * Elimina la sala completa: carpetas, documentos y sus archivos, checklist, inversionistas y sus accesos,
 * preguntas y registro. Solo el equipo, y solo si escribe el nombre exacto de la sala. La base de datos
 * vuelve a comprobar ambas cosas y devuelve las rutas de los archivos, que se borran del almacenamiento
 * con la clave de servicio. La empresa y sus encargos del ERP se mantienen.
 */
export async function eliminarSala(
  salaId: string,
  _prev: Estado,
  form: FormData,
): Promise<Estado> {
  let id: string;
  let rutas: string[];
  try {
    id = uuid.parse(salaId);
    const ctx = await equipo(id);
    const confirmacion = texto(200).parse(campo(form, "confirmacion"));
    if (confirmacion !== ctx.sala.nombre.trim())
      return {
        ok: false,
        mensaje: `Escribe el nombre exacto de la sala ("${ctx.sala.nombre}") para confirmar.`,
      };
    const sb = await clienteUsuario();
    const filas = ok(
      await sb.rpc("sala_eliminar", { p_sala: id, p_confirmacion: confirmacion }),
    ) as unknown as string[] | { sala_eliminar: string }[];
    rutas = filas.map((f) => (typeof f === "string" ? f : f.sala_eliminar));
  } catch (e) {
    return falla(e);
  }

  // Archivos: los de las versiones registradas y cualquier subida que quedó sin confirmar.
  try {
    const almacen = clienteServicio().storage.from("sala");
    const { data: subcarpetas } = await almacen.list(id, { limit: 1000 });
    for (const c of subcarpetas ?? []) {
      const { data: archivos } = await almacen.list(`${id}/${c.name}`, { limit: 1000 });
      for (const a of archivos ?? []) rutas.push(`${id}/${c.name}/${a.name}`);
    }
    const unicas = [...new Set(rutas)].filter((r) => r.startsWith(`${id}/`));
    for (let i = 0; i < unicas.length; i += 100) {
      const { error } = await almacen.remove(unicas.slice(i, i + 100));
      if (error) throw new Error(error.message);
    }
  } catch (e) {
    // La sala ya no existe: los archivos que queden son inaccesibles (bucket sin políticas).
    console.error("[sala] no se pudieron borrar todos los archivos de", id, e);
  }
  console.info("[sala] sala eliminada", id, "archivos:", rutas.length);
  redirect("/sala");
}

/** Pasa la sala a la versión vigente del acuerdo: todos los inversionistas deben aceptarla de nuevo. */
export async function exigirNdaVigente(salaId: string): Promise<Estado> {
  try {
    await equipo(salaId);
    const sb = await clienteUsuario();
    ok(
      await sb
        .from("salas")
        .update({ nda_version: VERSION_NDA })
        .eq("id", salaId),
    );
  } catch (e) {
    return falla(e);
  }
  refresh();
  return {
    ok: true,
    mensaje: "Listo: los inversionistas deberán aceptar el acuerdo vigente.",
  };
}

/** Da acceso a una persona del cliente a la empresa de la sala (dueño, editor o lector). */
export async function invitarMiembro(
  salaId: string,
  _prev: Estado,
  form: FormData,
): Promise<Estado> {
  let mensaje: string;
  try {
    const ctx = await equipo(salaId);
    const d = z
      .object({
        correo: z.email(),
        nombre: texto(200).min(1),
        rol: z.enum(["dueno", "editor", "lector"]),
      })
      .safeParse({
        correo: campo(form, "correo").trim().toLowerCase(),
        nombre: campo(form, "nombre"),
        rol: campo(form, "rol"),
      });
    if (!d.success)
      return {
        ok: false,
        mensaje: "Escribe nombre, un correo válido y el rol.",
      };
    const inv = await invitarPorCorreo({
      correo: d.data.correo,
      nombre: d.data.nombre,
      siguiente: `/sala/${salaId}`,
      asunto: `Arquivaloris: acceso a la sala de ${ctx.sala.empresa}`,
      parrafos: [
        `Arquivaloris te dio acceso a la sala "${ctx.sala.nombre}" de ${ctx.sala.empresa}, donde se ordena la evidencia para la ronda de capital.`,
      ],
    });
    // miembros_empresa no se escribe con la sesión del usuario: se hace aquí, tras verificar que es del equipo
    ok(
      await clienteServicio().from("miembros_empresa").upsert(
        {
          empresa_id: ctx.sala.empresaId,
          user_id: inv.userId,
          rol: d.data.rol,
        },
        { onConflict: "empresa_id,user_id" },
      ),
    );
    mensaje = inv.mensaje;
  } catch (e) {
    return falla(e);
  }
  refresh();
  return { ok: true, mensaje };
}

export async function quitarMiembro(
  salaId: string,
  userId: string,
): Promise<Estado> {
  try {
    const ctx = await equipo(salaId);
    ok(
      await clienteServicio()
        .from("miembros_empresa")
        .delete()
        .eq("empresa_id", ctx.sala.empresaId)
        .eq("user_id", uuid.parse(userId)),
    );
  } catch (e) {
    return falla(e);
  }
  refresh();
  return { ok: true, mensaje: "Acceso quitado." };
}

// ---------------------------------------------------------------------------
// Checklist
// ---------------------------------------------------------------------------

export async function guardarItem(
  salaId: string,
  itemId: string,
  _prev: Estado,
  form: FormData,
): Promise<Estado> {
  try {
    const ctx = await editor(salaId);
    const esEq = ctx.rol === "equipo";
    const estados = esEq
      ? (Object.keys(ESTADOS_CHECKLIST) as [string, ...string[]])
      : (ESTADOS_CLIENTE as [string, ...string[]]);
    const d = z
      .object({
        estado: z.enum(estados),
        responsable: opcional(120),
        fecha: z
          .union([z.literal(""), z.iso.date()])
          .transform((s) => s || null),
        documentoId: z.union([z.literal(""), uuid]).transform((s) => s || null),
        comentario: opcional(2000),
      })
      .parse({
        estado: campo(form, "estado"),
        responsable: campo(form, "responsable"),
        fecha: campo(form, "fecha"),
        documentoId: campo(form, "documentoId"),
        comentario: campo(form, "comentario"),
      });
    const sb = await clienteUsuario();
    const cambios: Record<string, unknown> = {
      responsable: d.responsable,
      fecha_compromiso: d.fecha,
      documento_id: d.documentoId,
    };
    // El cliente no toca un ítem ya revisado: su estado se queda como está
    const { data: actual } = await sb
      .from("sala_checklist")
      .select("estado")
      .eq("id", uuid.parse(itemId))
      .eq("sala_id", salaId)
      .single();
    if (!actual) return { ok: false, mensaje: "Ítem no encontrado." };
    if (esEq || !["aprobado", "no_aplica"].includes(actual.estado))
      cambios.estado = d.estado;
    if (esEq) cambios.comentario_revision = d.comentario;
    ok(
      await sb
        .from("sala_checklist")
        .update(cambios)
        .eq("id", itemId)
        .eq("sala_id", salaId),
    );
  } catch (e) {
    if (e instanceof z.ZodError)
      return { ok: false, mensaje: "Revisa los datos del ítem." };
    return falla(e);
  }
  refresh();
  return { ok: true, mensaje: "Guardado." };
}

export async function agregarItem(
  salaId: string,
  _prev: Estado,
  form: FormData,
): Promise<Estado> {
  try {
    await equipo(salaId);
    const d = z
      .object({
        pilar: z.enum(Object.keys(PILARES_SALA) as [string, ...string[]]),
        tema: z.enum(Object.keys(TEMAS_SALA) as [string, ...string[]]),
        titulo: texto(300).min(1),
      })
      .parse({
        pilar: campo(form, "pilar"),
        tema: campo(form, "tema"),
        titulo: campo(form, "titulo"),
      });
    const sb = await clienteUsuario();
    ok(
      await sb
        .from("sala_checklist")
        .insert({ sala_id: salaId, ...d, orden: 10000 }),
    );
  } catch (e) {
    if (e instanceof z.ZodError)
      return { ok: false, mensaje: "Escribe el ítem y elige pilar y tema." };
    return falla(e);
  }
  refresh();
  return { ok: true, mensaje: "Ítem agregado." };
}

// ---------------------------------------------------------------------------
// Documentos y versiones
// ---------------------------------------------------------------------------

const MAX_BYTES = 50 * 1024 * 1024;
const EXTENSIONES =
  /\.(pdf|xlsx|xls|xlsm|csv|docx|doc|pptx|ppt|png|jpg|jpeg|txt|zip)$/i;

export async function crearDocumento(
  salaId: string,
  _prev: Estado,
  form: FormData,
): Promise<Estado> {
  try {
    const ctx = await editor(salaId);
    const d = z
      .object({
        carpetaId: uuid,
        nombre: texto(200).min(1),
        descripcion: opcional(2000),
      })
      .parse({
        carpetaId: campo(form, "carpetaId"),
        nombre: campo(form, "nombre"),
        descripcion: campo(form, "descripcion"),
      });
    const sb = await clienteUsuario();
    ok(
      await sb.from("sala_documentos").insert({
        sala_id: salaId,
        carpeta_id: d.carpetaId,
        nombre: d.nombre,
        descripcion: d.descripcion,
        created_by: ctx.usuario.id,
      }),
    );
  } catch (e) {
    if (e instanceof z.ZodError)
      return {
        ok: false,
        mensaje: "Elige la carpeta y escribe el nombre del documento.",
      };
    return falla(e);
  }
  refresh();
  return {
    ok: true,
    mensaje: "Documento creado. Ahora sube su primera versión.",
  };
}

/**
 * Paso 1 de la subida: verifica el permiso y entrega una URL firmada de un solo uso para subir el archivo
 * directo al almacenamiento privado (sin pasar por el servidor de la app, que limita el tamaño).
 */
export async function prepararSubida(
  salaId: string,
  documentoId: string,
  archivo: { nombre: string; bytes: number },
): Promise<
  { ok: true; ruta: string; url: string } | { ok: false; mensaje: string }
> {
  try {
    const ctx = await editor(salaId);
    const nombre = z.string().min(1).max(255).parse(archivo.nombre);
    if (!EXTENSIONES.test(nombre))
      return { ok: false, mensaje: "Tipo de archivo no permitido." };
    if (!(archivo.bytes > 0 && archivo.bytes <= MAX_BYTES))
      return { ok: false, mensaje: "El archivo debe pesar menos de 50 MB." };
    const sb = await clienteUsuario();
    const { data: doc } = await sb
      .from("sala_documentos")
      .select("id, tipo_fijo, sala_carpetas(de_consultora)")
      .eq("id", uuid.parse(documentoId))
      .eq("sala_id", salaId)
      .maybeSingle();
    if (!doc) return { ok: false, mensaje: "Documento no encontrado." };
    const deConsultora = (
      doc.sala_carpetas as unknown as { de_consultora: boolean } | null
    )?.de_consultora;
    if (
      ctx.rol !== "equipo" &&
      (deConsultora || (doc.tipo_fijo && doc.tipo_fijo !== "modelo"))
    ) {
      return { ok: false, mensaje: "Este documento lo sube la consultora." };
    }
    const extension = nombre.slice(nombre.lastIndexOf(".")).toLowerCase();
    const ruta = `${salaId}/${doc.id}/${randomUUID()}${extension}`;
    const { data, error } = await clienteServicio()
      .storage.from("sala")
      .createSignedUploadUrl(ruta);
    if (error || !data) throw new Error(error?.message ?? "sin URL");
    return { ok: true, ruta, url: data.signedUrl };
  } catch (e) {
    return { ok: false, mensaje: falla(e)!.mensaje };
  }
}

/** Paso 2: comprueba que el archivo llegó y registra la versión (numerada por la base de datos). */
export async function confirmarSubida(
  salaId: string,
  documentoId: string,
  d: { ruta: string; nombre: string; nota: string },
): Promise<Estado> {
  const svc = clienteServicio();
  let ruta: string | null = null;
  try {
    await editor(salaId);
    const docId = uuid.parse(documentoId);
    ruta = z
      .string()
      .regex(new RegExp(`^${salaId}/${docId}/[0-9a-f-]{36}\\.[a-z0-9]{2,5}$`))
      .parse(d.ruta);
    const nombre = z.string().min(1).max(255).parse(d.nombre);
    const nota = opcional(1000).parse(d.nota);
    const carpeta = ruta.slice(0, ruta.lastIndexOf("/"));
    const { data: lista } = await svc.storage
      .from("sala")
      .list(carpeta, { search: ruta.slice(ruta.lastIndexOf("/") + 1) });
    const obj = lista?.[0];
    const bytes = Number(obj?.metadata?.size ?? 0);
    if (!obj || !bytes)
      return {
        ok: false,
        mensaje: "El archivo no llegó al almacenamiento. Intenta de nuevo.",
      };
    if (bytes > MAX_BYTES) throw new Error("archivo demasiado grande");
    const mime = String(obj.metadata?.mimetype ?? "application/octet-stream");

    const sb = await clienteUsuario();
    const { data: doc } = await sb
      .from("sala_documentos")
      .select("tipo_fijo")
      .eq("id", docId)
      .single();
    let resumen = null;
    if (doc?.tipo_fijo === "modelo" && /\.(xlsx|xlsm)$/i.test(nombre)) {
      const { data: blob } = await svc.storage.from("sala").download(ruta);
      if (blob)
        resumen = await leerResumenModelo(
          Buffer.from(await blob.arrayBuffer()),
        ).catch(() => null);
    }
    ok(
      await sb.from("sala_versiones").insert({
        documento_id: docId,
        sala_id: salaId,
        ruta,
        nombre_archivo: nombre,
        tipo_mime: mime,
        bytes,
        nota,
        resumen,
      }),
    );
  } catch (e) {
    if (ruta) await svc.storage.from("sala").remove([ruta]);
    return falla(e);
  }
  refresh();
  return { ok: true, mensaje: "Versión subida." };
}

export async function publicarDocumento(
  salaId: string,
  documentoId: string,
  visible: boolean,
): Promise<Estado> {
  try {
    await equipo(salaId);
    const sb = await clienteUsuario();
    ok(
      await sb
        .from("sala_documentos")
        .update({ visible_inversionistas: visible })
        .eq("id", uuid.parse(documentoId))
        .eq("sala_id", salaId),
    );
  } catch (e) {
    return falla(e);
  }
  refresh();
  return {
    ok: true,
    mensaje: visible
      ? "Publicado para inversionistas."
      : "Ya no lo ven los inversionistas.",
  };
}

export async function archivarDocumento(
  salaId: string,
  documentoId: string,
  archivado: boolean,
): Promise<Estado> {
  try {
    await editor(salaId);
    const sb = await clienteUsuario();
    ok(
      await sb
        .from("sala_documentos")
        .update({ archivado })
        .eq("id", uuid.parse(documentoId))
        .eq("sala_id", salaId),
    );
  } catch (e) {
    return falla(e);
  }
  refresh();
  return {
    ok: true,
    mensaje: archivado ? "Documento archivado." : "Documento restaurado.",
  };
}

export async function crearCarpeta(
  salaId: string,
  _prev: Estado,
  form: FormData,
): Promise<Estado> {
  try {
    await equipo(salaId);
    const nombre = texto(120).min(1).parse(campo(form, "nombre"));
    const sb = await clienteUsuario();
    ok(
      await sb
        .from("sala_carpetas")
        .insert({ sala_id: salaId, nombre, orden: 100 }),
    );
  } catch (e) {
    return falla(e);
  }
  refresh();
  return { ok: true, mensaje: "Carpeta creada." };
}

// ---------------------------------------------------------------------------
// Inversionistas y ronda
// ---------------------------------------------------------------------------

const esquemaInversionista = z.object({
  nombre: texto(200).min(1),
  correo: z.email().transform((s) => s.toLowerCase()),
  organizacion: opcional(200),
  etapa: z.enum(Object.keys(ETAPAS_RONDA) as [string, ...string[]]),
  origen: z.enum(Object.keys(ORIGENES) as [string, ...string[]]),
  montoComprometido: monto,
  montoCerrado: monto,
  notas: opcional(5000),
});

function leerInversionista(form: FormData) {
  return esquemaInversionista.parse({
    nombre: campo(form, "nombre"),
    correo: campo(form, "correo").trim(),
    organizacion: campo(form, "organizacion"),
    etapa: campo(form, "etapa") || "contactado",
    origen: campo(form, "origen") || "consultora",
    montoComprometido: campo(form, "montoComprometido"),
    montoCerrado: campo(form, "montoCerrado"),
    notas: campo(form, "notas"),
  });
}

export async function agregarInversionista(
  salaId: string,
  _prev: Estado,
  form: FormData,
): Promise<Estado> {
  try {
    const ctx = await equipo(salaId);
    const d = leerInversionista(form);
    const sb = await clienteUsuario();
    ok(
      await sb.from("sala_inversionistas").insert({
        sala_id: salaId,
        nombre: d.nombre,
        correo: d.correo,
        organizacion: d.organizacion,
        etapa: d.etapa,
        origen: d.origen,
        monto_comprometido: d.montoComprometido,
        monto_cerrado: d.montoCerrado,
        notas: d.notas,
        created_by: ctx.usuario.id,
      }),
    );
  } catch (e) {
    if (e instanceof z.ZodError)
      return { ok: false, mensaje: "Revisa nombre, correo y montos." };
    return falla(e);
  }
  refresh();
  return { ok: true, mensaje: "Inversionista registrado." };
}

export async function guardarInversionista(
  salaId: string,
  invId: string,
  _prev: Estado,
  form: FormData,
): Promise<Estado> {
  try {
    await equipo(salaId);
    const d = esquemaInversionista.omit({ correo: true }).parse({
      nombre: campo(form, "nombre"),
      organizacion: campo(form, "organizacion"),
      etapa: campo(form, "etapa"),
      origen: campo(form, "origen"),
      montoComprometido: campo(form, "montoComprometido"),
      montoCerrado: campo(form, "montoCerrado"),
      notas: campo(form, "notas"),
    });
    const sb = await clienteUsuario();
    ok(
      await sb
        .from("sala_inversionistas")
        .update({
          nombre: d.nombre,
          organizacion: d.organizacion,
          etapa: d.etapa,
          origen: d.origen,
          monto_comprometido: d.montoComprometido,
          monto_cerrado: d.montoCerrado,
          notas: d.notas,
        })
        .eq("id", uuid.parse(invId))
        .eq("sala_id", salaId),
    );
  } catch (e) {
    if (e instanceof z.ZodError)
      return { ok: false, mensaje: "Revisa los montos." };
    return falla(e);
  }
  refresh();
  return { ok: true, mensaje: "Guardado." };
}

export async function guardarAccesoInversionista(
  salaId: string,
  invId: string,
  _prev: Estado,
  form: FormData,
): Promise<Estado> {
  try {
    await equipo(salaId);
    const todas = form.get("todas") === "on";
    const carpetas = todas
      ? null
      : z.array(uuid).max(100).parse(form.getAll("carpetas").map(String));
    const sb = await clienteUsuario();
    ok(
      await sb
        .from("sala_inversionistas")
        .update({
          acceso_activo: form.get("activo") === "on",
          puede_descargar: form.get("descargar") === "on",
          carpetas_permitidas: carpetas,
        })
        .eq("id", uuid.parse(invId))
        .eq("sala_id", salaId),
    );
  } catch (e) {
    return falla(e);
  }
  refresh();
  return { ok: true, mensaje: "Acceso actualizado." };
}

/** Crea la cuenta del inversionista si hace falta, la enlaza a su ficha y le envía el enlace. */
export async function invitarInversionista(
  salaId: string,
  invId: string,
): Promise<Estado> {
  let mensaje: string;
  try {
    const ctx = await equipo(salaId);
    const sb = await clienteUsuario();
    const inv = ok(
      await sb
        .from("sala_inversionistas")
        .select("id, nombre, correo")
        .eq("id", uuid.parse(invId))
        .eq("sala_id", salaId)
        .single(),
    );
    if (ctx.sala.estado !== "abierta") {
      return {
        ok: false,
        mensaje:
          "Abre la sala antes de invitar: con la sala en preparación el inversionista no ve nada.",
      };
    }
    const r = await invitarPorCorreo({
      correo: inv.correo,
      nombre: inv.nombre,
      siguiente: `/sala/${salaId}/inversionista`,
      asunto: `${ctx.sala.empresa}: acceso a la sala de información`,
      parrafos: [
        `${ctx.sala.empresa} y Arquivaloris te invitan a revisar la sala de información de "${ctx.sala.nombre}".`,
        "Antes de ver los documentos te pediremos aceptar un acuerdo de confidencialidad. Los documentos llevan una marca de agua con tu correo y la sala registra qué abres.",
      ],
    });
    // Enlazar la cuenta a la ficha: user_id no se escribe con la sesión del usuario
    ok(
      await clienteServicio()
        .from("sala_inversionistas")
        .update({
          user_id: r.userId,
          invitado_at: new Date().toISOString(),
          acceso_activo: true,
        })
        .eq("id", inv.id),
    );
    mensaje = r.mensaje;
  } catch (e) {
    return falla(e);
  }
  refresh();
  return { ok: true, mensaje };
}

// ---------------------------------------------------------------------------
// Acuerdo de confidencialidad y preguntas
// ---------------------------------------------------------------------------

export async function aceptarNda(
  salaId: string,
  _prev: Estado,
  form: FormData,
): Promise<Estado> {
  const ctx = await contextoSala(salaId);
  if (ctx.rol !== "inversionista")
    return { ok: false, mensaje: "Solo para inversionistas." };
  const nombre = texto(200).min(3).safeParse(campo(form, "nombre"));
  if (form.get("acepto") !== "on" || !nombre.success) {
    return {
      ok: false,
      mensaje: "Escribe tu nombre completo y marca que aceptas el acuerdo.",
    };
  }
  const version = campo(form, "version");
  const h = await headers();
  const ip =
    (h.get("x-forwarded-for") ?? "").split(",")[0].trim() ||
    h.get("x-real-ip") ||
    "desconocida";
  const { data, error } = await clienteServicio().rpc("sala_aceptar_nda", {
    p_sala: ctx.salaId,
    p_user: ctx.usuario.id,
    p_version: version,
    p_nombre: nombre.data,
    p_ip: ip,
  });
  if (error || data !== true)
    return {
      ok: false,
      mensaje:
        "El acuerdo cambió o tu acceso no está activo. Recarga la página.",
    };
  refresh();
  return { ok: true, mensaje: "Gracias. Ya puedes ver la sala." };
}

export async function preguntar(
  salaId: string,
  _prev: Estado,
  form: FormData,
): Promise<Estado> {
  try {
    const ctx = await contextoSala(salaId);
    const t = texto(4000).min(3).parse(campo(form, "texto"));
    const sb = await clienteUsuario();
    let inversionistaId: string;
    if (ctx.rol === "inversionista") {
      if (!ctx.acceso.ndaAceptado) throw new Error("permission denied");
      inversionistaId = ctx.acceso.inversionistaId;
    } else {
      if (!puedeEditar(ctx.rol)) throw new Error("permission denied");
      inversionistaId = uuid.parse(campo(form, "inversionistaId"));
    }
    ok(
      await sb.from("sala_preguntas").insert({
        sala_id: salaId,
        inversionista_id: inversionistaId,
        texto: t,
      }),
    );
  } catch (e) {
    if (e instanceof z.ZodError)
      return { ok: false, mensaje: "Escribe la pregunta." };
    return falla(e);
  }
  refresh();
  return { ok: true, mensaje: "Pregunta enviada." };
}

export async function responder(
  salaId: string,
  preguntaId: string,
  _prev: Estado,
  form: FormData,
): Promise<Estado> {
  try {
    await editor(salaId);
    const d = z
      .object({
        respuesta: opcional(8000),
        igualA: z.union([z.literal(""), uuid]).transform((s) => s || null),
      })
      .parse({
        respuesta: campo(form, "respuesta"),
        igualA: campo(form, "igualA"),
      });
    const sb = await clienteUsuario();
    let respuesta = d.respuesta;
    if (d.igualA && !respuesta) {
      const { data: ref } = await sb
        .from("sala_preguntas")
        .select("respuesta")
        .eq("id", d.igualA)
        .eq("sala_id", salaId)
        .single();
      respuesta = ref?.respuesta ?? null;
    }
    ok(
      await sb
        .from("sala_preguntas")
        .update({
          respuesta,
          compartida: form.get("compartida") === "on",
          igual_a: d.igualA,
        })
        .eq("id", uuid.parse(preguntaId))
        .eq("sala_id", salaId),
    );
  } catch (e) {
    return falla(e);
  }
  refresh();
  return { ok: true, mensaje: "Respuesta guardada." };
}

// ---------------------------------------------------------------------------
// Ingreso
// ---------------------------------------------------------------------------

export async function pedirEnlaceSala(
  _prev: Estado,
  form: FormData,
): Promise<Estado> {
  const correo = z
    .email()
    .safeParse(campo(form, "correo").trim().toLowerCase());
  if (!correo.success)
    return { ok: false, mensaje: "Escribe un correo válido." };
  const sb = await clienteUsuario();
  // shouldCreateUser: false → solo entran personas invitadas
  await sb.auth.signInWithOtp({
    email: correo.data,
    options: {
      shouldCreateUser: false,
      emailRedirectTo: `${entorno.urlSitio}/auth/confirmar?next=/sala`,
    },
  });
  // Misma respuesta exista o no la cuenta, para no revelar quién está invitado
  return {
    ok: true,
    mensaje: "Si tu correo está invitado, te llegará un enlace para entrar.",
  };
}
