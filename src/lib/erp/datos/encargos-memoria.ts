import "server-only";
import { randomUUID } from "node:crypto";
import { demoDb } from "@/lib/datos/memoria";
import { estLiquidaciones } from "./liquidaciones-memoria";
import type { AlmacenEncargos, Cobro, Encargo, Hito, RegistroHoras } from "../tipos";

/** Modo demostración: encargos y cobros en memoria. Sin salas (la Sala no tiene modo demostración). */
type EncargoDemo = Omit<Encargo, "empresa" | "responsable" | "horasRegistradas"> & { responsableId: string | null };
export type CobroDemo = Omit<Cobro, "encargo" | "empresaId" | "empresa">;

const g = globalThis as unknown as {
  __arqEncargos?: { encargos: EncargoDemo[]; hitos: (Hito & { encargoId: string })[]; horas: (RegistroHoras & { encargoId: string })[]; cobros: CobroDemo[] };
};
export const est = (g.__arqEncargos ??= { encargos: [], hitos: [], horas: [], cobros: [] });

const YO = { id: "demo", nombre: "Modo demostración" };
const empresa = (id: string) => demoDb().empresas.find((e) => e.id === id)?.nombre ?? "—";

function completar(e: EncargoDemo): Encargo {
  const { responsableId, ...resto } = e;
  return {
    ...resto,
    empresa: empresa(e.empresaId),
    responsable: responsableId ? { id: responsableId, nombre: responsableId === YO.id ? YO.nombre : "—" } : null,
    horasRegistradas: est.horas.filter((h) => h.encargoId === e.id).reduce((s, h) => s + h.horas, 0),
  };
}

function cobro(c: CobroDemo): Cobro {
  const e = est.encargos.find((x) => x.id === c.encargoId);
  return { ...c, encargo: e?.nombre ?? "—", empresaId: e?.empresaId ?? "", empresa: e ? empresa(e.empresaId) : "—" };
}

function buscarCobro(id: string) {
  const c = est.cobros.find((x) => x.id === id);
  if (!c) throw new Error("Cobro no encontrado");
  return c;
}

export const almacenEncargosMemoria: AlmacenEncargos = {
  async listar({ empresaId }) {
    return est.encargos
      .filter((e) => !empresaId || e.empresaId === empresaId)
      .map(completar)
      .sort((a, b) => b.inicio.localeCompare(a.inicio));
  },
  async obtener(id) {
    const e = est.encargos.find((x) => x.id === id);
    if (!e) return null;
    return {
      ...completar(e),
      hitos: est.hitos.filter((h) => h.encargoId === id),
      horas: est.horas.filter((h) => h.encargoId === id).sort((a, b) => b.fecha.localeCompare(a.fecha)),
      cobros: est.cobros.filter((c) => c.encargoId === id).map(cobro).sort((a, b) => a.vence.localeCompare(b.vence)),
      ronda: null,
    };
  },
  async porPropuesta(propuestaId) {
    return est.encargos.find((e) => e.propuestaId === propuestaId)?.id ?? null;
  },
  async crear(n) {
    if (n.propuestaId && est.encargos.some((e) => e.propuestaId === n.propuestaId)) throw new Error("La propuesta ya tiene un encargo");
    const id = randomUUID();
    est.encargos.push({
      id,
      empresaId: n.empresaId,
      propuestaId: n.propuestaId,
      salaId: n.salaId,
      nombre: n.nombre,
      servicio: n.servicio,
      estado: "activo",
      inicio: n.inicio,
      fin: null,
      responsableId: n.responsableId,
      horasPresupuestadas: n.horasPresupuestadas,
      feeExitoPct: n.feeExitoPct,
      notas: null,
    });
    for (const { datos, cobros } of n.items) {
      const itemId = randomUUID();
      estLiquidaciones.items.push({ ...datos, id: itemId, encargoId: id, activo: true });
      for (const c of cobros) {
        est.cobros.push({ id: randomUUID(), encargoId: id, ...c, estado: "pendiente", folioSii: null, facturadoEl: null, pagadoEl: null, baseExito: null, pctExito: null, itemId });
      }
    }
    for (const nombre of n.hitos) est.hitos.push({ id: randomUUID(), encargoId: id, nombre, fecha: null, hechoAt: null });
    return id;
  },
  async actualizar(id, c) {
    const e = est.encargos.find((x) => x.id === id);
    if (!e) throw new Error("Encargo no encontrado");
    if (c.estado !== undefined) e.estado = c.estado;
    if (c.salaId !== undefined) e.salaId = c.salaId;
    if (c.responsableId !== undefined) e.responsableId = c.responsableId;
    if (c.horasPresupuestadas !== undefined) e.horasPresupuestadas = c.horasPresupuestadas;
    if (c.fin !== undefined) e.fin = c.fin;
    if (c.notas !== undefined) e.notas = c.notas;
  },
  async agregarHito(encargoId, nombre, fecha) {
    est.hitos.push({ id: randomUUID(), encargoId, nombre, fecha, hechoAt: null });
  },
  async marcarHito(id, hecho) {
    const h = est.hitos.find((x) => x.id === id);
    if (h) h.hechoAt = hecho ? new Date().toISOString() : null;
  },
  async borrarHito(id) {
    est.hitos = est.hitos.filter((h) => h.id !== id);
  },
  async registrarHoras(encargoId, r) {
    est.horas.push({ id: randomUUID(), encargoId, persona: YO, ...r });
  },
  async borrarHoras(id) {
    est.horas = est.horas.filter((h) => h.id !== id);
  },
  async cobros({ encargoId, abiertos }) {
    return est.cobros
      .filter((c) => (!encargoId || c.encargoId === encargoId) && (!abiertos || c.estado === "pendiente" || c.estado === "facturado"))
      .map(cobro)
      .sort((a, b) => a.vence.localeCompare(b.vence));
  },
  async crearCobro(encargoId, c) {
    est.cobros.push({
      id: randomUUID(),
      encargoId,
      concepto: c.concepto,
      origen: c.origen,
      moneda: c.moneda,
      monto: c.monto,
      vence: c.vence,
      estado: "pendiente",
      folioSii: null,
      facturadoEl: null,
      pagadoEl: null,
      baseExito: c.baseExito ?? null,
      pctExito: c.pctExito ?? null,
      itemId: c.itemId ?? null,
    });
  },
  async facturarCobro(id, folio, fecha) {
    const c = buscarCobro(id);
    if (c.estado !== "pendiente") throw new Error("Solo se factura un cobro pendiente");
    Object.assign(c, { estado: "facturado", folioSii: folio, facturadoEl: fecha });
  },
  async pagarCobro(id, fecha) {
    const c = buscarCobro(id);
    if (c.estado !== "pendiente" && c.estado !== "facturado") throw new Error("El cobro no está abierto");
    if (c.itemId) throw new Error("Este cobro se reparte: registra el pago en el encargo");
    Object.assign(c, { estado: "pagado", pagadoEl: fecha });
  },
  async anularCobro(id) {
    const c = buscarCobro(id);
    if (c.estado === "pagado") throw new Error("Un cobro pagado no se anula");
    if (estLiquidaciones.pagos.some((p) => p.cobroId === id)) throw new Error("El cobro tiene pagos registrados: elimínalos primero en el encargo");
    c.estado = "anulado";
  },
  async borrarCobro(id) {
    if (buscarCobro(id).estado !== "pendiente") throw new Error("Solo se borran cobros pendientes");
    if (estLiquidaciones.pagos.some((p) => p.cobroId === id)) throw new Error("El cobro tiene pagos registrados: elimínalos primero en el encargo");
    est.cobros = est.cobros.filter((c) => c.id !== id);
  },
  async salasDeEmpresa() {
    return [];
  },
};
