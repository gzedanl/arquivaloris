import "server-only";
import { randomUUID } from "node:crypto";
import { saldoPorDescontar, type Acuerdo, type Item, type Pago } from "../liquidaciones";
import type { AlmacenLiquidaciones } from "../tipos";
import { est as estEncargos } from "./encargos-memoria";

/** Modo demostración: equipo, ítems y pagos en memoria. En producción estas reglas las aplica la base. */
const g = globalThis as unknown as {
  __arqLiquidaciones?: { acuerdos: (Acuerdo & { encargoId: string })[]; items: Item[]; pagos: (Pago & { automatico: boolean })[] };
};
export const estLiquidaciones = (g.__arqLiquidaciones ??= { acuerdos: [], items: [], pagos: [] });
const est = estLiquidaciones;

const buscarItem = (id: string) => {
  const i = est.items.find((x) => x.id === id);
  if (!i) throw new Error("El ítem no existe");
  return i;
};
const buscarLiquidacion = (id: string) => {
  const l = est.pagos.flatMap((p) => p.liquidaciones).find((x) => x.id === id);
  if (!l) throw new Error("Esta parte no existe");
  return l;
};

export const almacenLiquidacionesMemoria: AlmacenLiquidaciones = {
  async acuerdos({ encargoId }) {
    return est.acuerdos.filter((a) => !encargoId || a.encargoId === encargoId);
  },
  async items({ encargoId }) {
    return est.items.filter((i) => !encargoId || i.encargoId === encargoId);
  },
  async pagos({ encargoId }) {
    return est.pagos.filter((p) => !encargoId || p.encargoId === encargoId).sort((a, b) => b.fecha.localeCompare(a.fecha));
  },
  async guardarAcuerdo(encargoId, a) {
    est.acuerdos = [...est.acuerdos.filter((x) => x.encargoId !== encargoId), { encargoId, ...a }];
  },
  async crearItem(encargoId, d) {
    est.items.push({ ...d, id: randomUUID(), encargoId, activo: true });
  },
  async actualizarItem(id, d) {
    Object.assign(buscarItem(id), d);
  },
  async activarItem(id, activo) {
    buscarItem(id).activo = activo;
  },
  async borrarItem(id) {
    if (est.pagos.some((p) => p.itemId === id) || estEncargos.cobros.some((c) => c.itemId === id)) {
      throw new Error("Este ítem tiene cobros o pagos. Bórralos primero, o cierra el ítem.");
    }
    est.items = est.items.filter((i) => i.id !== id);
  },
  async registrarPago(p) {
    const i = buscarItem(p.itemId);
    const exito = i.forma === "exito";
    let cobroId = p.cobroId;
    if (cobroId) {
      const c = estEncargos.cobros.find((x) => x.id === cobroId);
      if (!c || c.itemId !== i.id || (c.estado !== "pendiente" && c.estado !== "facturado")) throw new Error("El cobro no está abierto o es de otro ítem");
      const pagado = est.pagos.filter((x) => x.cobroId === cobroId).reduce((s, x) => s + (x.montoOrigen ?? 0), 0) + p.monto;
      if (exito || pagado >= c.monto - 0.005) Object.assign(c, { estado: "pagado", pagadoEl: p.fecha });
    } else if (p.neto > 0) {
      cobroId = randomUUID();
      estEncargos.cobros.push({
        id: cobroId,
        encargoId: i.encargoId,
        itemId: i.id,
        concepto: i.nombre,
        origen: i.forma === "cuotas" ? "unico" : i.forma,
        moneda: i.moneda,
        monto: exito ? p.neto : p.monto,
        vence: p.fecha,
        estado: "pagado",
        folioSii: null,
        facturadoEl: null,
        pagadoEl: p.fecha,
        baseExito: exito ? p.monto : null,
        pctExito: i.feePct,
      });
    }
    est.pagos.push({
      id: randomUUID(),
      encargoId: i.encargoId,
      itemId: i.id,
      cobroId,
      automatico: !p.cobroId,
      fecha: p.fecha,
      montoBase: exito ? p.monto : null,
      montoOrigen: exito ? null : p.monto,
      ufValor: p.ufValor,
      montoNeto: p.neto,
      descuento: p.descuento,
      nota: p.nota,
      liquidaciones: p.reparto.map((l) => ({ ...l, id: randomUUID(), estado: "pendiente" as const, fechaPago: null })),
    });
  },
  async eliminarPago(id) {
    const p = est.pagos.find((x) => x.id === id);
    if (!p) throw new Error("El pago no existe");
    if (p.liquidaciones.some((l) => l.estado === "pagado")) throw new Error("Ya se pagó la parte de alguien: deshaz primero ese pago");
    const pagos = est.pagos.filter((x) => x.encargoId === p.encargoId);
    if (buscarItem(p.itemId).descuentaExito && saldoPorDescontar(est.items, pagos) < p.montoNeto) {
      throw new Error("Este pago ya se descontó de una comisión de éxito: elimina primero ese pago de éxito");
    }
    est.pagos = est.pagos.filter((x) => x.id !== id);
    if (p.automatico) estEncargos.cobros = estEncargos.cobros.filter((c) => c.id !== p.cobroId);
    const c = estEncargos.cobros.find((x) => x.id === p.cobroId);
    if (c?.estado === "pagado") Object.assign(c, { estado: c.folioSii ? "facturado" : "pendiente", pagadoEl: null });
  },
  async pagarLiquidacion(id, fecha) {
    const l = buscarLiquidacion(id);
    if (l.estado === "pagado" || l.rol === "empresa") throw new Error("Esta parte ya estaba pagada o no existe");
    Object.assign(l, { estado: "pagado", fechaPago: fecha });
  },
  async deshacerLiquidacion(id) {
    Object.assign(buscarLiquidacion(id), { estado: "pendiente", fechaPago: null });
  },
};
