import "server-only";
import { randomUUID } from "node:crypto";
import { demoDb, type EmpresaDemo } from "@/lib/datos/memoria";
import type { AlmacenErp, Cita, FichaErp, FilaPipeline, Persona, Tarea } from "../tipos";

/**
 * Modo demostración: el ERP usa las mismas empresas en memoria que el panel de prospectos.
 * Se pierde al reiniciar el servidor.
 */
type TareaDemo = Omit<Tarea, "empresa" | "asignado"> & { asignadoId: string | null };
type CitaDemo = Omit<Cita, "empresa">;

const g = globalThis as unknown as { __arqErp?: { tareas: TareaDemo[]; citas: CitaDemo[] } };
const erp = (g.__arqErp ??= { tareas: [], citas: [] });

const EQUIPO: Persona[] = [{ id: "demo", nombre: "Modo demostración" }];
const persona = (id: string | null | undefined) => (id ? (EQUIPO.find((p) => p.id === id) ?? { id, nombre: "—" }) : null);
const nombreEmpresa = (id: string | null) => (id ? (demoDb().empresas.find((e) => e.id === id)?.nombre ?? null) : null);

function contactosDe(empresaId: string) {
  const lista = demoDb().contactos.filter((c) => c.empresaId === empresaId);
  for (const c of lista) c.id ??= randomUUID();
  return lista;
}

function fila(e: EmpresaDemo): FilaPipeline {
  const d = demoDb().diags.filter((x) => x.empresaId === e.id).at(-1);
  return {
    empresaId: e.id,
    nombre: e.nombre,
    rubro: e.rubro || null,
    estado: e.estado,
    calificado: e.calificado,
    origen: e.origen ?? null,
    responsable: persona(e.responsableId),
    valorEstimadoUf: e.valorEstimadoUf ?? null,
    servicioInteres: e.servicioInteres ?? null,
    contacto: contactosDe(e.id)[0]?.nombre ?? null,
    puntajeMenor: d ? Math.min(d.resultado.puntajes.financiable, d.resultado.puntajes.operable) : null,
    creadaAt: e.createdAt,
  };
}

const aTarea = (t: TareaDemo): Tarea => ({ ...t, empresa: nombreEmpresa(t.empresaId), asignado: persona(t.asignadoId) });
const aCita = (c: CitaDemo): Cita => ({ ...c, empresa: nombreEmpresa(c.empresaId) });

function empresa(id: string) {
  const e = demoDb().empresas.find((x) => x.id === id);
  if (!e) throw new Error("Empresa no encontrada");
  return e;
}

export const almacenErpMemoria: AlmacenErp = {
  async equipo() {
    return EQUIPO;
  },
  async pipeline() {
    return demoDb().empresas.map(fila);
  },
  async ficha(empresaId) {
    const e = demoDb().empresas.find((x) => x.id === empresaId);
    if (!e) return null;
    const f: FichaErp = {
      ...fila(e),
      rut: e.rut,
      notas: e.notas,
      motivoDescarte: e.motivoDescarte ?? null,
      contactos: contactosDe(e.id).map((c) => ({ id: c.id!, nombre: c.nombre, correo: c.correo, telefono: c.telefono, cargo: c.cargo })),
      actividad: demoDb()
        .actividad.filter((a) => a.empresaId === e.id)
        .map((a) => ({ tipo: a.tipo, detalle: a.detalle, fecha: a.fecha, autor: "Modo demostración" }))
        .reverse(),
      tareas: erp.tareas.filter((t) => t.empresaId === e.id).map(aTarea).sort((a, b) => a.vence.localeCompare(b.vence)),
      citas: erp.citas.filter((c) => c.empresaId === e.id).map(aCita).sort((a, b) => b.inicio.localeCompare(a.inicio)),
      tieneDiagnostico: demoDb().diags.some((d) => d.empresaId === e.id),
      tieneTablero: false,
      salas: [],
    };
    return f;
  },
  async crearEmpresa(d) {
    const id = randomUUID();
    const ahora = new Date().toISOString();
    demoDb().empresas.push({
      id,
      nombre: d.nombre,
      rut: d.rut,
      rubro: d.rubro ?? "",
      tramoVentas: "",
      tramoClientes: "",
      sistema: "",
      estado: "nuevo",
      calificado: false,
      notas: null,
      createdAt: ahora,
      origen: d.origen,
      responsableId: d.responsableId,
      valorEstimadoUf: d.valorEstimadoUf,
      servicioInteres: d.servicioInteres,
    });
    if (d.contacto) demoDb().contactos.push({ id: randomUUID(), empresaId: id, ...d.contacto });
    demoDb().actividad.push({ empresaId: id, tipo: "creada", detalle: { origen: d.origen }, fecha: ahora });
    return id;
  },
  async actualizarEmpresa(empresaId, c) {
    const e = empresa(empresaId);
    if (c.nombre !== undefined) e.nombre = c.nombre;
    if (c.rut !== undefined) e.rut = c.rut;
    if (c.rubro !== undefined) e.rubro = c.rubro ?? "";
    if (c.origen !== undefined) e.origen = c.origen;
    if (c.responsableId !== undefined) e.responsableId = c.responsableId;
    if (c.valorEstimadoUf !== undefined) e.valorEstimadoUf = c.valorEstimadoUf;
    if (c.servicioInteres !== undefined) e.servicioInteres = c.servicioInteres;
    if (c.motivoDescarte !== undefined) e.motivoDescarte = c.motivoDescarte;
  },
  async guardarContacto(empresaId, c) {
    empresa(empresaId);
    if (c.id) {
      const x = contactosDe(empresaId).find((k) => k.id === c.id);
      if (!x) throw new Error("Contacto no encontrado");
      Object.assign(x, { nombre: c.nombre, correo: c.correo, telefono: c.telefono, cargo: c.cargo });
    } else {
      demoDb().contactos.push({ id: randomUUID(), empresaId, nombre: c.nombre, correo: c.correo, telefono: c.telefono, cargo: c.cargo });
    }
  },
  async borrarContacto(contactoId) {
    const db = demoDb();
    db.contactos = db.contactos.filter((c) => c.id !== contactoId);
  },
  async registrarInteraccion(empresaId, tipo, texto) {
    empresa(empresaId);
    demoDb().actividad.push({ empresaId, tipo, detalle: { texto }, fecha: new Date().toISOString() });
  },
  async tareas({ empresaId, pendientes }) {
    return erp.tareas
      .filter((t) => (!empresaId || t.empresaId === empresaId) && (!pendientes || !t.hechaAt))
      .map(aTarea)
      .sort((a, b) => a.vence.localeCompare(b.vence));
  },
  async crearTarea(t) {
    erp.tareas.push({ id: randomUUID(), hechaAt: null, ...t });
  },
  async marcarTarea(id, hecha) {
    const t = erp.tareas.find((x) => x.id === id);
    if (t) t.hechaAt = hecha ? new Date().toISOString() : null;
  },
  async borrarTarea(id) {
    erp.tareas = erp.tareas.filter((t) => t.id !== id);
  },
  async citas({ empresaId, desde, hasta }) {
    return erp.citas
      .filter((c) => (!empresaId || c.empresaId === empresaId) && (!desde || c.inicio >= desde) && (!hasta || c.inicio < hasta))
      .map(aCita)
      .sort((a, b) => a.inicio.localeCompare(b.inicio));
  },
  async crearCita(c) {
    erp.citas.push({ id: randomUUID(), estado: "agendada", resultado: null, ...c });
  },
  async cerrarCita(id, estado, resultado) {
    const c = erp.citas.find((x) => x.id === id);
    if (c) Object.assign(c, { estado, resultado });
  },
  async borrarCita(id) {
    erp.citas = erp.citas.filter((c) => c.id !== id);
  },
};
