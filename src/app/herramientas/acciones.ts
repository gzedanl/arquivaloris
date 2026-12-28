"use server";

import { z } from "zod";
import { cuentaSchema } from "@/lib/gratis/cuenta";
import { almacenGratis, herramientasAbiertas, type DatosHerramienta } from "@/lib/gratis/datos";
import { cuentaSinEstrenar, enviarActivacion } from "@/lib/gratis/enlaces";
import { resumirMapa, resumirSolvencia, textoMapa, textoSolvencia, type ResumenMapa, type ResumenSolvencia } from "@/lib/gratis/resumen";
import { validarRespuestas } from "@/lib/mapa/motor";
import { validarBalance } from "@/lib/solvencia/validar";

type Fallo = { ok: false; mensaje: string };
const falla = (mensaje: string): Fallo => ({ ok: false, mensaje });
const CERRADO = falla("Las herramientas gratuitas todavía no están disponibles.");
const ERROR = falla("Algo falló de nuestro lado. Inténtalo de nuevo en unos minutos.");

/** Vuelve a validar y calcular lo que trae el navegador: nada de lo que se guarda o se muestra al equipo sale de ahí sin revisar. */
async function leerMapa(crudo: unknown) {
  const c = await almacenGratis().cuestionarioMapa();
  if (!c) return CERRADO;
  const datos = validarRespuestas(c.contenido, crudo);
  if (!datos) return falla("Hay respuestas incompletas o no válidas.");
  const resumen = resumirMapa(c.contenido, datos);
  if (!resumen.respondidos) return falla("Responde al menos un bloque para ver tu resultado.");
  return { ok: true as const, datos, modelo: c.version, resumen };
}
async function leerSolvencia(crudo: unknown) {
  const v = validarBalance(crudo);
  if (!v.ok) return v;
  const m = await almacenGratis().modeloSolvencia();
  if (!m) return CERRADO;
  return { ok: true as const, datos: v.datos, modelo: m.version, resumen: resumirSolvencia(m.contenido, v.datos.cifras) };
}

export async function verResumenMapa(respuestas: unknown): Promise<{ ok: true; resumen: ResumenMapa } | Fallo> {
  if (!herramientasAbiertas()) return CERRADO;
  try {
    const r = await leerMapa(respuestas);
    return r.ok ? { ok: true, resumen: r.resumen } : r;
  } catch (e) {
    console.error("[herramientas] mapa:", e);
    return ERROR;
  }
}

export async function verResumenSolvencia(balance: unknown): Promise<{ ok: true; resumen: ResumenSolvencia } | Fallo> {
  if (!herramientasAbiertas()) return CERRADO;
  try {
    const r = await leerSolvencia(balance);
    return r.ok ? { ok: true, resumen: r.resumen } : r;
  } catch (e) {
    console.error("[herramientas] solvencia:", e);
    return ERROR;
  }
}

/** Guarda el registro y envía el correo de confirmación. La cuenta y la ficha en el ERP nacen al confirmar. */
export async function crearCuenta(campos: Record<string, unknown>, datos: unknown): Promise<{ ok: true; correo: string; enlaceDemo?: string } | Fallo> {
  if (!herramientasAbiertas()) return CERRADO;
  const c = cuentaSchema.safeParse(campos);
  if (!c.success) return falla(c.error.issues[0].message);
  const { nombre, empresa, correo, telefono, herramienta } = c.data;
  const cuenta = { nombre, empresa, correo, telefono, herramienta };
  // Campo trampa: a un bot se le responde como si hubiera funcionado
  if (campos.sitio_web) return { ok: true, correo: cuenta.correo };
  try {
    let resumen = "Usó el simulador de Negociación de capital.";
    let guardar: DatosHerramienta = { datos: null, modelo: null };
    if (cuenta.herramienta === "mapa") {
      const r = await leerMapa(datos);
      if (!r.ok) return r;
      guardar = r;
      resumen = textoMapa(r.resumen);
    } else if (cuenta.herramienta === "solvencia") {
      const r = await leerSolvencia(datos);
      if (!r.ok) return r;
      guardar = r;
      resumen = textoSolvencia(r.resumen);
    }
    const pideClave = await cuentaSinEstrenar(cuenta.correo);
    const { datos: d, modelo } = guardar;
    const envio = await enviarActivacion({ correo: cuenta.correo, pideClave }, () =>
      almacenGratis().registrar({ ...cuenta, ...({ datos: d, modelo } as DatosHerramienta), resumen, pideClave }),
    );
    // Misma respuesta exista o no la cuenta, para no revelar quién es cliente
    return envio.ok ? { ...envio, correo: cuenta.correo } : envio;
  } catch (e) {
    console.error("[herramientas] crear cuenta:", e);
    return ERROR;
  }
}

/** Desde un enlace vencido: manda uno nuevo al mismo correo del registro. */
export async function reenviarActivacion(registroId: string): Promise<{ ok: true; enlaceDemo?: string } | Fallo> {
  const id = z.uuid().safeParse(registroId);
  const vencido = falla("Este registro ya venció. Empieza de nuevo en las herramientas gratuitas.");
  if (!id.success) return vencido;
  try {
    const r = await almacenGratis().obtener(id.data);
    return r ? await enviarActivacion(r, async () => id.data) : vencido;
  } catch (e) {
    console.error("[herramientas] reenviar:", e);
    return ERROR;
  }
}
