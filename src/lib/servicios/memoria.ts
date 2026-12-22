import "server-only";
import { randomUUID } from "node:crypto";
import { demoDb } from "@/lib/datos/memoria";
import { almacenErpMemoria } from "@/lib/erp/datos/memoria";
import { hoyChile } from "@/lib/erp/pipeline";
import { servicioPorId } from "./catalogo";
import type { AlmacenServicios, PersonaCliente, ServicioEmpresa, SolicitudServicio } from "./tipos";

/** Modo demostración: en memoria. La portada muestra todas las empresas con servicios, como si fueras su dueño. */
type PersonaDemo = PersonaCliente & { empresaId: string };
const g = globalThis as unknown as {
  __arqServicios?: { servicios: ServicioEmpresa[]; solicitudes: SolicitudServicio[]; personas: PersonaDemo[] };
};
const db = (g.__arqServicios ??= { servicios: [], solicitudes: [], personas: [] });

const quitarSolicitud = (empresaId: string, servicio: string) => {
  db.solicitudes = db.solicitudes.filter((s) => !(s.empresaId === empresaId && s.servicio === servicio));
};

export const almacenServiciosMemoria: AlmacenServicios = {
  async listar(empresaId) {
    return db.servicios.filter((s) => !empresaId || s.empresaId === empresaId);
  },
  async guardar(empresaId, servicio, d) {
    const s = db.servicios.find((x) => x.empresaId === empresaId && x.servicio === servicio);
    if (s) Object.assign(s, d);
    else db.servicios.push({ empresaId, servicio, ...d });
    if (d.estado === "activo") quitarSolicitud(empresaId, servicio);
  },
  async solicitudes(empresaId) {
    return db.solicitudes.filter((s) => !empresaId || s.empresaId === empresaId);
  },
  async descartarSolicitud(id) {
    db.solicitudes = db.solicitudes.filter((s) => s.id !== id);
  },
  async personas(empresaId) {
    return db.personas.filter((p) => p.empresaId === empresaId);
  },
  async invitar({ empresaId, correo, rol, servicios }) {
    let p = db.personas.find((x) => x.empresaId === empresaId && x.correo === correo);
    if (!p) db.personas.push((p = { empresaId, userId: randomUUID(), correo, accesos: {} }));
    for (const s of servicios) p.accesos[s] = rol;
    return "Acceso dado (en modo demostración no se envían correos).";
  },
  async cambiarAcceso(empresaId, userId, servicio, rol) {
    const p = db.personas.find((x) => x.empresaId === empresaId && x.userId === userId);
    if (!p) throw new Error("Persona no encontrada");
    if (rol) p.accesos[servicio] = rol;
    else delete p.accesos[servicio];
    if (!Object.keys(p.accesos).length) db.personas = db.personas.filter((x) => x !== p);
  },
  async portada() {
    const ids = new Set(db.servicios.map((s) => s.empresaId));
    return demoDb()
      .empresas.filter((e) => ids.has(e.id))
      .map((e) => ({
        empresaId: e.id,
        nombre: e.nombre,
        servicios: db.servicios
          .filter((s) => s.empresaId === e.id && s.estado === "activo")
          .map((s) => ({ servicio: s.servicio, rol: "dueno" as const, enlace: s.enlace })),
        solicitados: db.solicitudes.filter((s) => s.empresaId === e.id).map((s) => s.servicio),
      }));
  },
  async solicitar(empresaId, servicio) {
    if (db.solicitudes.some((s) => s.empresaId === empresaId && s.servicio === servicio)) return false;
    const fecha = new Date().toISOString();
    db.solicitudes.push({ id: randomUUID(), empresaId, servicio, fecha });
    demoDb().actividad.push({ empresaId, tipo: "solicitud_servicio", detalle: { servicio }, fecha });
    await almacenErpMemoria.crearTarea({
      empresaId,
      titulo: `El cliente solicitó: ${servicioPorId(servicio)!.nombre}`,
      detalle: null,
      tipo: "llamada",
      vence: hoyChile(),
      asignadoId: demoDb().empresas.find((e) => e.id === empresaId)?.responsableId ?? null,
    });
    return true;
  },
  async rol(empresaId, servicio) {
    return db.servicios.some((s) => s.empresaId === empresaId && s.servicio === servicio && s.estado === "activo") ? "dueno" : null;
  },
};
