"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { entorno, modoDemo } from "@/lib/entorno";
import { clienteUsuario } from "@/lib/supabase/clientes";
import { exigirAccesoTablero, exigirEdicion, exigirEquipoTablero } from "@/lib/tablero/acceso";
import { indicadoresMes } from "@/lib/tablero/calculos/analisis";
import { almacenTablero, cargarTablero } from "@/lib/tablero/datos";
import { esquemaDe, FILAS_POR_ENVIO } from "@/lib/tablero/importar/esquemas";
import { PERFILES, perfilDe } from "@/lib/tablero/perfiles";
import { supuestosSchema } from "@/lib/tablero/supuestos";
import { TIPOS_CARGA } from "@/lib/tablero/tipos";

type Resultado = { ok: boolean; mensaje: string } | null;
const id = (v: unknown) => z.uuid().parse(v);
const error = (e: unknown) => ({ ok: false, mensaje: e instanceof Error ? e.message : "No se pudo guardar." });

// ---------------------------------------------------------------------------
// Ingreso de clientes y equipo
// ---------------------------------------------------------------------------
export async function pedirEnlaceTablero(_prev: { mensaje: string } | null, form: FormData) {
  const correo = z.email().safeParse(String(form.get("correo") ?? "").trim().toLowerCase());
  if (!correo.success) return { mensaje: "Escribe un correo válido." };
  if (modoDemo) redirect("/tablero");
  const sb = await clienteUsuario();
  // Solo entran cuentas creadas por la consultora (invitación desde Administrar).
  await sb.auth.signInWithOtp({
    email: correo.data,
    options: { shouldCreateUser: false, emailRedirectTo: `${entorno.urlSitio}/tablero/auth/confirmar` },
  });
  return { mensaje: "Si tu correo tiene acceso, te llegará un enlace para entrar." };
}

// ---------------------------------------------------------------------------
// Cargas de archivos (el navegador lee y convierte; el servidor valida y guarda en partes)
// ---------------------------------------------------------------------------
export async function iniciarCarga(empresaId: string, tipo: string, archivo: string, mapeo: Record<string, string>) {
  const e = id(empresaId);
  await exigirEdicion(e);
  const t = z.enum(TIPOS_CARGA).parse(tipo);
  const a = almacenTablero();
  const cargaId = await a.crearCarga(e, t, z.string().min(1).max(200).parse(archivo));
  await a.guardarMapeo(e, t, z.record(z.string().max(40), z.string().max(200)).parse(mapeo));
  return cargaId;
}

export async function enviarFilas(empresaId: string, cargaId: string, tipo: string, filas: unknown[]) {
  const e = id(empresaId);
  await exigirEdicion(e);
  const t = z.enum(TIPOS_CARGA).parse(tipo);
  const validas = z.array(esquemaDe(t)).max(FILAS_POR_ENVIO).parse(filas);
  await almacenTablero().agregarFilas(e, id(cargaId), t, validas);
}

export async function confirmarCarga(empresaId: string, cargaId: string) {
  const e = id(empresaId);
  await exigirEdicion(e);
  const n = await almacenTablero().confirmarCarga(e, id(cargaId));
  refresh();
  return n;
}

export async function borrarCarga(empresaId: string, cargaId: string) {
  const e = id(empresaId);
  await exigirEdicion(e);
  await almacenTablero().borrarCarga(e, id(cargaId));
  refresh();
}

// ---------------------------------------------------------------------------
// Supuestos y alertas
// ---------------------------------------------------------------------------
export async function guardarSupuestos(empresaId: string, _prev: Resultado, form: FormData): Promise<Resultado> {
  const e = id(empresaId);
  try {
    await exigirEdicion(e);
    const crudo = JSON.parse(String(form.get("supuestos") ?? "{}"));
    const parsed = supuestosSchema.safeParse(crudo);
    if (!parsed.success) return { ok: false, mensaje: "Revisa los valores: hay montos o porcentajes fuera de rango." };
    await almacenTablero().guardarSupuestos(e, parsed.data);
    const correos = String(form.get("correos") ?? "")
      .split(/[\s,;]+/)
      .map((c) => c.trim().toLowerCase())
      .filter(Boolean);
    const validos = z.array(z.email()).max(20).safeParse(correos);
    if (!validos.success) return { ok: false, mensaje: "Hay un correo de alertas que no es válido." };
    await almacenTablero().guardarCorreosAlerta(e, validos.data);
  } catch (x) {
    return error(x);
  }
  refresh();
  return { ok: true, mensaje: "Supuestos guardados. El margen y la caja ya se recalcularon." };
}

// ---------------------------------------------------------------------------
// Compromisos de pago
// ---------------------------------------------------------------------------
export async function registrarCompromiso(empresaId: string, _prev: Resultado, form: FormData): Promise<Resultado> {
  const e = id(empresaId);
  const parsed = z
    .object({
      clienteCodigo: z.string().min(1).max(80),
      clienteNombre: z.string().min(1).max(200),
      monto: z.coerce.number().int().positive().max(1e13),
      fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      nota: z.string().max(500),
    })
    .safeParse({
      clienteCodigo: form.get("clienteCodigo"),
      clienteNombre: form.get("clienteNombre"),
      monto: String(form.get("monto") ?? "").replace(/\D/g, ""),
      fecha: form.get("fecha"),
      nota: form.get("nota") ?? "",
    });
  if (!parsed.success) return { ok: false, mensaje: "Indica monto y fecha del compromiso." };
  try {
    await exigirEdicion(e);
    await almacenTablero().agregarCompromiso(e, { ...parsed.data, nota: parsed.data.nota || null });
  } catch (x) {
    return error(x);
  }
  refresh();
  return { ok: true, mensaje: "Compromiso registrado." };
}

export async function marcarCompromiso(empresaId: string, compromisoId: string, cumplido: boolean | null) {
  const e = id(empresaId);
  await exigirEdicion(e);
  await almacenTablero().marcarCompromiso(e, z.string().min(1).max(60).parse(compromisoId), cumplido);
  refresh();
}

// ---------------------------------------------------------------------------
// Línea base y metas (solo el equipo)
// ---------------------------------------------------------------------------
export async function fijarLineaBase(empresaId: string, form: FormData) {
  const e = id(empresaId);
  const a = await exigirAccesoTablero(e);
  if (!a.usuario.esEquipo) throw new Error("Solo el equipo de la consultora fija la línea base.");
  const mes = z.string().regex(/^\d{4}-\d{2}$/).parse(form.get("mes"));
  const t = await cargarTablero(e);
  if (!t?.analisis) throw new Error("No hay datos para fijar la línea base.");
  await almacenTablero().fijarLineaBase(e, mes, indicadoresMes(t.datos, t.analisis.lineas, mes, t.analisis.corte, t.analisis.medio));
  refresh();
}

export async function guardarMetas(empresaId: string, _prev: Resultado, form: FormData): Promise<Resultado> {
  const e = id(empresaId);
  try {
    const a = await exigirAccesoTablero(e);
    if (!a.usuario.esEquipo) return { ok: false, mensaje: "Solo el equipo de la consultora fija las metas." };
    const num = (k: string) => {
      const v = String(form.get(k) ?? "").trim().replace(/\./g, "").replace(",", ".");
      return v === "" ? undefined : Number(v);
    };
    const pctAFraccion = (v: number | undefined) => (v === undefined ? undefined : v / 100);
    const metas = z
      .object({
        diasCalle: z.number().min(0).max(365).optional(),
        carteraVencida30: z.number().min(0).max(1).optional(),
        montoRecuperado: z.number().min(0).max(1e13).optional(),
        margenContribucion: z.number().min(-1).max(1).optional(),
        diasCalleMunicipal: z.number().min(0).max(365).optional(),
        ingresoPorMilVisitas: z.number().min(0).max(1e9).optional(),
      })
      .safeParse({
        diasCalle: num("diasCalle"),
        carteraVencida30: pctAFraccion(num("carteraVencida30")),
        montoRecuperado: num("montoRecuperado"),
        margenContribucion: pctAFraccion(num("margenContribucion")),
        diasCalleMunicipal: num("diasCalleMunicipal"),
        ingresoPorMilVisitas: num("ingresoPorMilVisitas"),
      });
    if (!metas.success) return { ok: false, mensaje: "Revisa las metas: los porcentajes van de 0 a 100." };
    await almacenTablero().guardarMetas(e, metas.data);
  } catch (x) {
    return error(x);
  }
  refresh();
  return { ok: true, mensaje: "Metas guardadas." };
}

// ---------------------------------------------------------------------------
// Administración (solo el equipo)
// ---------------------------------------------------------------------------
export async function activarTablero(form: FormData) {
  await exigirEquipoTablero();
  const e = id(form.get("empresa"));
  await almacenTablero().activarTablero(e, perfilDe(form.get("perfil")));
  redirect(`/tablero/${e}/datos`);
}

export async function crearEjemplo(form: FormData) {
  await exigirEquipoTablero();
  const e = await almacenTablero().crearEjemplo(perfilDe(form.get("perfil")));
  redirect(`/tablero/${e}`);
}

/** Cambia el perfil de un tablero (distribuidora o medio). Solo el equipo; la base de datos lo exige también. */
export async function cambiarPerfil(empresaId: string, form: FormData) {
  await exigirEquipoTablero();
  const perfil = z.enum(PERFILES).parse(form.get("perfil"));
  await almacenTablero().cambiarPerfil(id(empresaId), perfil);
  refresh();
}

export async function darAcceso(empresaId: string, _prev: Resultado, form: FormData): Promise<Resultado> {
  const e = id(empresaId);
  const correo = z.email().safeParse(String(form.get("correo") ?? "").trim().toLowerCase());
  const rol = z.enum(["dueno", "editor", "lector"]).safeParse(form.get("rol"));
  if (!correo.success || !rol.success) return { ok: false, mensaje: "Escribe un correo válido y elige un rol." };
  try {
    await exigirEquipoTablero();
    const r = await almacenTablero().darAcceso(e, correo.data, rol.data);
    refresh();
    return { ok: true, mensaje: r === "invitado" ? `Invitación enviada a ${correo.data}.` : `${correo.data} ya tenía cuenta: se le dio acceso.` };
  } catch (x) {
    return error(x);
  }
}

export async function quitarAcceso(empresaId: string, userId: string) {
  await exigirEquipoTablero();
  await almacenTablero().quitarAcceso(id(empresaId), z.string().min(1).parse(userId));
  refresh();
}
