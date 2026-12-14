"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirEquipo } from "@/lib/auth";
import { almacenPanel } from "@/lib/datos";
import { ESTADOS_COMERCIALES } from "@/lib/datos/tipos";
import { almacenErp } from "@/lib/erp/datos";
import { horaChileAIso } from "@/lib/erp/pipeline";
import { ESTADOS_CITA, SERVICIOS, TIPOS_INTERACCION, TIPOS_TAREA } from "@/lib/erp/tipos";

export interface EstadoForm {
  ok: boolean;
  mensaje: string;
}

const uuid = z.uuid();
const campo = (form: FormData, k: string) => String(form.get(k) ?? "").trim();
/** Texto opcional: vacío → null. */
const opcional = (max: number) =>
  z
    .string()
    .max(max)
    .transform((s) => (s === "" ? null : s));
const idOpcional = z.union([uuid, z.literal("demo"), z.literal("")]).transform((s) => (s === "" ? null : s));
/** Monto en UF opcional ("1.200,5" → 1200.5; vacío → null). */
const uf = z
  .string()
  .transform((s) => s.replace(/\./g, "").replace(",", "."))
  .refine((s) => s === "" || (Number.isFinite(Number(s)) && Number(s) >= 0 && Number(s) <= 1e9))
  .transform((s) => (s === "" ? null : Number(s)));
const servicio = z.union([z.enum(SERVICIOS.map((s) => s.id) as [string, ...string[]]), z.literal("")]).transform((s) => (s === "" ? null : s));

// ---------------------------------------------------------------------------
// Empresas
// ---------------------------------------------------------------------------

export async function crearEmpresa(_prev: EstadoForm | null, form: FormData): Promise<EstadoForm> {
  const yo = await exigirEquipo();
  const d = z
    .object({
      nombre: z.string().min(1).max(200),
      rut: opcional(20),
      rubro: opcional(100),
      origen: opcional(100),
      responsableId: idOpcional,
      valorEstimadoUf: uf,
      servicioInteres: servicio,
      contactoNombre: opcional(200),
      contactoCorreo: z.union([z.email(), z.literal("")]),
      contactoTelefono: opcional(40),
      contactoCargo: opcional(100),
    })
    .safeParse(Object.fromEntries(["nombre", "rut", "rubro", "origen", "responsableId", "valorEstimadoUf", "servicioInteres", "contactoNombre", "contactoCorreo", "contactoTelefono", "contactoCargo"].map((k) => [k, campo(form, k)])));
  if (!d.success) return { ok: false, mensaje: "Revisa el nombre de la empresa, el correo del contacto y el valor estimado." };
  const v = d.data;
  if (v.contactoNombre && !v.contactoCorreo) return { ok: false, mensaje: "El contacto necesita un correo." };
  let id: string;
  try {
    id = await almacenErp().crearEmpresa(
      {
        nombre: v.nombre,
        rut: v.rut,
        rubro: v.rubro,
        origen: v.origen,
        responsableId: v.responsableId,
        valorEstimadoUf: v.valorEstimadoUf,
        servicioInteres: v.servicioInteres,
        contacto: v.contactoNombre
          ? { nombre: v.contactoNombre, correo: v.contactoCorreo.toLowerCase(), telefono: v.contactoTelefono, cargo: v.contactoCargo }
          : null,
      },
      yo.id,
    );
  } catch (e) {
    return { ok: false, mensaje: e instanceof Error ? e.message : "No se pudo crear la empresa." };
  }
  redirect(`/erp/empresas/${id}`);
}

export async function cambiarEstadoErp(empresaId: string, estado: string) {
  await exigirEquipo();
  await almacenPanel().actualizarProspecto(uuid.parse(empresaId), { estado: z.enum(ESTADOS_COMERCIALES).parse(estado) });
  refresh();
}

export async function guardarDatosComerciales(empresaId: string, _prev: EstadoForm | null, form: FormData): Promise<EstadoForm> {
  await exigirEquipo();
  const d = z
    .object({
      nombre: z.string().min(1).max(200),
      rut: opcional(20),
      rubro: opcional(100),
      origen: opcional(100),
      responsableId: idOpcional,
      valorEstimadoUf: uf,
      servicioInteres: servicio,
      motivoDescarte: opcional(500),
    })
    .safeParse(Object.fromEntries(["nombre", "rut", "rubro", "origen", "responsableId", "valorEstimadoUf", "servicioInteres", "motivoDescarte"].map((k) => [k, campo(form, k)])));
  if (!d.success) return { ok: false, mensaje: "Revisa los datos: el nombre es obligatorio y el valor va en UF." };
  try {
    await almacenErp().actualizarEmpresa(uuid.parse(empresaId), d.data);
  } catch (e) {
    return { ok: false, mensaje: e instanceof Error ? e.message : "No se pudo guardar." };
  }
  refresh();
  return { ok: true, mensaje: "Guardado." };
}

export async function guardarNotasErp(empresaId: string, form: FormData) {
  await exigirEquipo();
  await almacenPanel().actualizarProspecto(uuid.parse(empresaId), { notas: z.string().max(5000).parse(form.get("notas") ?? "") });
  refresh();
}

// ---------------------------------------------------------------------------
// Contactos e interacciones
// ---------------------------------------------------------------------------

export async function guardarContacto(empresaId: string, _prev: EstadoForm | null, form: FormData): Promise<EstadoForm> {
  await exigirEquipo();
  const d = z
    .object({
      id: z.union([uuid, z.literal("")]),
      nombre: z.string().min(1).max(200),
      correo: z.email(),
      telefono: opcional(40),
      cargo: opcional(100),
    })
    .safeParse({ id: campo(form, "id"), nombre: campo(form, "nombre"), correo: campo(form, "correo").toLowerCase(), telefono: campo(form, "telefono"), cargo: campo(form, "cargo") });
  if (!d.success) return { ok: false, mensaje: "El contacto necesita nombre y un correo válido." };
  try {
    await almacenErp().guardarContacto(uuid.parse(empresaId), { ...d.data, id: d.data.id || undefined });
  } catch (e) {
    return { ok: false, mensaje: e instanceof Error ? e.message : "No se pudo guardar el contacto." };
  }
  refresh();
  return { ok: true, mensaje: "Contacto guardado." };
}

export async function borrarContacto(contactoId: string) {
  await exigirEquipo();
  await almacenErp().borrarContacto(uuid.parse(contactoId));
  refresh();
}

export async function registrarInteraccion(empresaId: string, _prev: EstadoForm | null, form: FormData): Promise<EstadoForm> {
  const yo = await exigirEquipo();
  const d = z
    .object({ tipo: z.enum(TIPOS_INTERACCION), texto: z.string().min(1).max(5000) })
    .safeParse({ tipo: campo(form, "tipo"), texto: campo(form, "texto") });
  if (!d.success) return { ok: false, mensaje: "Escribe qué pasó." };
  await almacenErp().registrarInteraccion(uuid.parse(empresaId), d.data.tipo, d.data.texto, yo.id);
  refresh();
  return { ok: true, mensaje: "Registrado." };
}

// ---------------------------------------------------------------------------
// Tareas
// ---------------------------------------------------------------------------

export async function crearTarea(_prev: EstadoForm | null, form: FormData): Promise<EstadoForm> {
  await exigirEquipo();
  const d = z
    .object({
      empresaId: z.union([uuid, z.literal("")]).transform((s) => (s === "" ? null : s)),
      titulo: z.string().min(1).max(300),
      detalle: opcional(2000),
      tipo: z.enum(TIPOS_TAREA),
      vence: z.iso.date(),
      asignadoId: idOpcional,
    })
    .safeParse(Object.fromEntries(["empresaId", "titulo", "detalle", "tipo", "vence", "asignadoId"].map((k) => [k, campo(form, k)])));
  if (!d.success) return { ok: false, mensaje: "La tarea necesita un título y una fecha." };
  await almacenErp().crearTarea(d.data);
  refresh();
  return { ok: true, mensaje: "Tarea creada." };
}

export async function marcarTarea(tareaId: string, hecha: boolean) {
  await exigirEquipo();
  await almacenErp().marcarTarea(uuid.parse(tareaId), hecha);
  refresh();
}

export async function borrarTarea(tareaId: string) {
  await exigirEquipo();
  await almacenErp().borrarTarea(uuid.parse(tareaId));
  refresh();
}

// ---------------------------------------------------------------------------
// Citas
// ---------------------------------------------------------------------------

export async function crearCita(_prev: EstadoForm | null, form: FormData): Promise<EstadoForm> {
  await exigirEquipo();
  const d = z
    .object({
      empresaId: z.union([uuid, z.literal("")]).transform((s) => (s === "" ? null : s)),
      titulo: z.string().min(1).max(300),
      inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
      duracionMin: z.coerce.number().int().min(5).max(600),
      lugar: opcional(300),
      notas: opcional(2000),
    })
    .safeParse(Object.fromEntries(["empresaId", "titulo", "inicio", "duracionMin", "lugar", "notas"].map((k) => [k, campo(form, k)])));
  if (!d.success) return { ok: false, mensaje: "La cita necesita título, fecha y hora." };
  await almacenErp().crearCita({ ...d.data, inicio: horaChileAIso(d.data.inicio) });
  refresh();
  return { ok: true, mensaje: "Cita agendada." };
}

export async function cerrarCita(citaId: string, form: FormData) {
  const yo = await exigirEquipo();
  const estado = z.enum(ESTADOS_CITA).parse(campo(form, "estado"));
  const resultado = opcional(2000).parse(campo(form, "resultado"));
  const empresaId = z.union([uuid, z.literal("")]).parse(campo(form, "empresaId"));
  await almacenErp().cerrarCita(uuid.parse(citaId), estado, resultado);
  // Lo conversado en la reunión queda también en el historial de la empresa
  if (empresaId && estado === "realizada" && resultado) {
    await almacenErp().registrarInteraccion(empresaId, "reunion", resultado, yo.id);
  }
  refresh();
}

export async function borrarCita(citaId: string) {
  await exigirEquipo();
  await almacenErp().borrarCita(uuid.parse(citaId));
  refresh();
}
