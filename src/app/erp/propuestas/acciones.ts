"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirEquipo } from "@/lib/auth";
import { almacenPanel } from "@/lib/datos";
import { hashToken, nuevoToken } from "@/lib/diagnostico/token";
import { entorno } from "@/lib/entorno";
import { enviarCorreo, escapar } from "@/lib/informe/correo";
import { almacenErp, almacenPropuestas } from "@/lib/erp/datos";
import { hoyChile, sumarDias } from "@/lib/erp/pipeline";
import { CONDICIONES_DEFECTO, configCotizadorSchema, itemSchema, plantillaServicio, totalesPropuesta } from "@/lib/erp/propuestas";
import { SERVICIOS } from "@/lib/erp/tipos";

export interface ResultadoAccion {
  ok: boolean;
  mensaje: string;
  enlace?: string;
}

const uuid = z.uuid();
const servicio = z.union([z.enum(SERVICIOS.map((s) => s.id) as [string, ...string[]]), z.literal("")]).transform((s) => (s === "" ? null : s));
const fallo = (e: unknown, defecto: string): ResultadoAccion => ({ ok: false, mensaje: e instanceof Error ? e.message : defecto });

/** Crea un borrador desde la plantilla del servicio y abre el editor. */
export async function crearPropuesta(_prev: ResultadoAccion | null, form: FormData): Promise<ResultadoAccion> {
  await exigirEquipo();
  const d = z
    .object({ empresaId: uuid, servicio })
    .safeParse({ empresaId: String(form.get("empresaId") ?? ""), servicio: String(form.get("servicio") ?? "") });
  if (!d.success) return { ok: false, mensaje: "Elige la empresa." };
  const almacen = almacenPropuestas();
  let id: string;
  try {
    const [cfg, ficha] = await Promise.all([almacen.config(), almacenErp().ficha(d.data.empresaId)]);
    if (!ficha) return { ok: false, mensaje: "Empresa no encontrada." };
    const servicioFinal = d.data.servicio ?? ficha.servicioInteres;
    const p = plantillaServicio(servicioFinal, cfg);
    id = await almacen.crear({
      empresaId: d.data.empresaId,
      contactoId: ficha.contactos[0]?.id ?? null,
      titulo: p.titulo,
      servicio: servicioFinal,
      alcance: p.alcance,
      condiciones: CONDICIONES_DEFECTO,
      validaHasta: null,
      cotizador: null,
      items: p.items,
    });
  } catch (e) {
    return fallo(e, "No se pudo crear la propuesta.");
  }
  redirect(`/erp/propuestas/${id}`);
}

const datosSchema = z.object({
  contactoId: z.union([uuid, z.null()]),
  titulo: z.string().trim().min(1).max(300),
  servicio: z.string().max(50).nullable(),
  alcance: z.string().max(20000).nullable(),
  condiciones: z.string().max(5000).nullable(),
  items: z.array(itemSchema).min(1).max(30),
  cotizador: z.unknown(),
});

export async function guardarPropuesta(id: string, datos: unknown): Promise<ResultadoAccion> {
  await exigirEquipo();
  const d = datosSchema.safeParse(datos);
  if (!d.success) return { ok: false, mensaje: d.error.issues[0]?.message ?? "Revisa los datos de la propuesta." };
  try {
    await almacenPropuestas().guardar(uuid.parse(id), { ...d.data, validaHasta: null, cotizador: d.data.cotizador ?? null });
  } catch (e) {
    return fallo(e, "No se pudo guardar.");
  }
  refresh();
  return { ok: true, mensaje: "Guardado." };
}

/**
 * Genera el enlace para el cliente (un token nuevo: los enlaces anteriores dejan de funcionar) y, si se pide,
 * lo envía por correo al contacto. El enlace se muestra una sola vez: solo se guarda su hash.
 */
export async function enviarPropuesta(id: string, _prev: ResultadoAccion | null, form: FormData): Promise<ResultadoAccion> {
  const yo = await exigirEquipo();
  const almacen = almacenPropuestas();
  const p = await almacen.obtener(uuid.parse(id));
  if (!p) return { ok: false, mensaje: "Propuesta no encontrada." };
  if (p.items.length === 0) return { ok: false, mensaje: "La propuesta no tiene ítems." };
  const t = totalesPropuesta(p.items);
  if (t.contratoUf <= 0 && t.exitoPct.length === 0) return { ok: false, mensaje: "Pon los montos antes de enviar." };
  const cfg = await almacen.config();
  const token = nuevoToken();
  const validaHasta = sumarDias(hoyChile(), cfg.diasValidez);
  const enlace = `${entorno.urlSitio}/propuesta/${p.id}?t=${token}`;
  try {
    await almacen.marcarEnviada(p.id, hashToken(token), validaHasta);
    if (p.estado === "borrador") {
      await almacenErp().registrarInteraccion(p.empresaId, "correo", `Propuesta N° ${p.numero} enviada: ${p.titulo}`, yo.id);
      const ficha = await almacenErp().ficha(p.empresaId);
      if (ficha && ["nuevo", "contactado", "reunion"].includes(ficha.estado)) {
        await almacenPanel().actualizarProspecto(p.empresaId, { estado: "propuesta" });
      }
    }
  } catch (e) {
    return fallo(e, "No se pudo enviar.");
  }
  let mensaje = `Enlace listo, válido hasta el ${validaHasta.split("-").reverse().join("-")}. Cópialo ahora: por seguridad no se vuelve a mostrar.`;
  if (form.get("correo") === "si" && p.contacto) {
    const enviado = await enviarCorreo({
      para: [p.contacto.correo],
      asunto: `Arquivaloris: propuesta para ${p.empresa}`,
      html: `<div style="font-family:Arial,sans-serif;color:#0B1B3A;max-width:560px">
        <p>Hola ${escapar(p.contacto.nombre)},</p>
        <p>Te enviamos la propuesta "${escapar(p.titulo)}". En el enlace puedes revisarla, descargarla en PDF y aceptarla en línea.</p>
        <p><a href="${escapar(enlace)}" style="display:inline-block;background:#0B1B3A;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">Ver la propuesta</a></p>
        <p style="font-size:12px;color:#4A5568">Válida hasta el ${validaHasta.split("-").reverse().join("-")}. ${escapar(yo.nombre)}, Arquivaloris.</p></div>`,
    });
    mensaje = enviado ? `Enviada por correo a ${p.contacto.correo}. ${mensaje}` : `No se pudo enviar el correo. ${mensaje}`;
  }
  refresh();
  return { ok: true, mensaje, enlace };
}

export async function volverABorrador(id: string): Promise<ResultadoAccion> {
  await exigirEquipo();
  try {
    await almacenPropuestas().volverABorrador(uuid.parse(id));
  } catch (e) {
    return fallo(e, "No se pudo.");
  }
  refresh();
  return { ok: true, mensaje: "Volvió a borrador: el enlace enviado ya no funciona." };
}

/** Para cuando el cliente responde por otra vía (correo, firma en papel). */
export async function registrarRespuesta(id: string, _prev: ResultadoAccion | null, form: FormData): Promise<ResultadoAccion> {
  const yo = await exigirEquipo();
  const acepta = form.get("respuesta") === "aceptada";
  const motivo = String(form.get("motivo") ?? "").trim().slice(0, 1000) || null;
  const almacen = almacenPropuestas();
  try {
    const p = await almacen.obtener(uuid.parse(id));
    if (!p) return { ok: false, mensaje: "Propuesta no encontrada." };
    await almacen.registrarRespuesta(p.id, acepta, motivo);
    await almacenErp().registrarInteraccion(
      p.empresaId,
      "nota",
      `Propuesta N° ${p.numero} ${acepta ? "aceptada" : "rechazada"} (registrada a mano)${motivo ? `: ${motivo}` : ""}`,
      yo.id,
    );
    if (acepta) await almacenPanel().actualizarProspecto(p.empresaId, { estado: "cliente" });
  } catch (e) {
    return fallo(e, "No se pudo registrar.");
  }
  refresh();
  return { ok: true, mensaje: "Registrado." };
}

/** Copia una propuesta como borrador nuevo (para cambiar una ya enviada o respondida). */
export async function duplicarPropuesta(id: string): Promise<ResultadoAccion> {
  await exigirEquipo();
  const almacen = almacenPropuestas();
  let nuevo: string;
  try {
    const p = await almacen.obtener(uuid.parse(id));
    if (!p) return { ok: false, mensaje: "Propuesta no encontrada." };
    nuevo = await almacen.crear({
      empresaId: p.empresaId,
      contactoId: p.contactoId,
      titulo: p.titulo,
      servicio: p.servicio,
      alcance: p.alcance,
      condiciones: p.condiciones,
      validaHasta: null,
      cotizador: p.cotizador,
      items: p.items,
    });
  } catch (e) {
    return fallo(e, "No se pudo duplicar.");
  }
  redirect(`/erp/propuestas/${nuevo}`);
}

export async function borrarPropuesta(id: string): Promise<ResultadoAccion> {
  await exigirEquipo();
  try {
    await almacenPropuestas().borrar(uuid.parse(id));
  } catch (e) {
    return fallo(e, "No se pudo borrar.");
  }
  redirect("/erp/propuestas");
}

export async function guardarAjustesCotizador(_prev: ResultadoAccion | null, form: FormData): Promise<ResultadoAccion> {
  const yo = await exigirEquipo();
  if (yo.rol !== "admin") return { ok: false, mensaje: "Solo un administrador cambia los parámetros." };
  const n = (k: string) => Number(String(form.get(k) ?? "").replace(",", "."));
  const d = configCotizadorSchema.safeParse({
    costoHoraUf: { socio: n("costoSocio"), senior: n("costoSenior"), analista: n("costoAnalista") },
    margenObjetivoPct: n("margenObjetivoPct"),
    pisoMultiplicador: n("pisoMultiplicador"),
    techoPctValor: n("techoPctValor"),
    diasValidez: n("diasValidez"),
    feeExitoPct: n("feeExitoPct"),
  });
  if (!d.success) return { ok: false, mensaje: "Revisa los valores: margen bajo 95%, piso entre 1 y 10, validez entre 1 y 180 días." };
  try {
    await almacenPropuestas().guardarConfig(d.data, yo.id);
  } catch (e) {
    return fallo(e, "No se pudo guardar.");
  }
  refresh();
  return { ok: true, mensaje: "Guardado. Aplica a las propuestas nuevas." };
}
