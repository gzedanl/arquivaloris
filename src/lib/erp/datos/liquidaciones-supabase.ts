import "server-only";
import { clienteUsuario } from "@/lib/supabase/clientes";
import type { DatosItem, FormaItem, Item, RolLiquidacion } from "../liquidaciones";
import type { AlmacenLiquidaciones } from "../tipos";

type R = Record<string, unknown>;
type Err = { message: string; code?: string } | null;

function ok<T>(contexto: string, r: { data: T | null; error: Err }): T {
  if (r.error) throw new Error(`${contexto}: ${r.error.message}`);
  return r.data as T;
}
function tocada(contexto: string, r: { data: unknown[] | null; error: Err }) {
  if (r.error) throw new Error(`${contexto}: ${r.error.message}`);
  if (!r.data?.length) throw new Error(`${contexto}: no encontrado o sin permiso`);
}
/** Las funciones de la base ya devuelven mensajes para el usuario. */
function llamada(r: { error: Err }) {
  if (r.error) throw new Error(r.error.message);
}
const num = (x: unknown) => (x === null || x === undefined ? null : Number(x));
const txt = (x: unknown) => (x as string) ?? null;

export const filaItem = (d: DatosItem) => ({
  nombre: d.nombre,
  forma: d.forma,
  moneda: d.moneda,
  valor: d.valor,
  cuotas: d.cuotas,
  inicio: d.inicio,
  meses: d.meses,
  fee_pct: d.feePct,
  descuenta_exito: d.descuentaExito,
  pct_consultores: d.pctConsultores,
  pct_referidor: d.pctReferidor,
  consultor_a: d.consultorA,
  consultor_b: d.consultorB,
  pct_consultor_a: d.pctConsultorA,
});

const aItem = (i: R): Item => ({
  id: i.id as string,
  encargoId: i.encargo_id as string,
  nombre: i.nombre as string,
  forma: i.forma as FormaItem,
  moneda: i.moneda as "UF" | "CLP",
  valor: num(i.valor),
  cuotas: num(i.cuotas),
  inicio: txt(i.inicio),
  meses: num(i.meses),
  feePct: num(i.fee_pct),
  activo: Boolean(i.activo),
  descuentaExito: Boolean(i.descuenta_exito),
  pctConsultores: Number(i.pct_consultores),
  pctReferidor: Number(i.pct_referidor),
  consultorA: txt(i.consultor_a),
  consultorB: txt(i.consultor_b),
  pctConsultorA: num(i.pct_consultor_a),
});

export const almacenLiquidacionesSupabase: AlmacenLiquidaciones = {
  async acuerdos({ encargoId }) {
    const sb = await clienteUsuario();
    let q = sb.from("erp_acuerdos").select("encargo_id, consultor_a, consultor_b, referidor");
    if (encargoId) q = q.eq("encargo_id", encargoId);
    return ok("leer equipos", await q).map((a) => ({
      encargoId: a.encargo_id as string,
      consultorA: a.consultor_a as string,
      consultorB: txt(a.consultor_b),
      referidor: txt(a.referidor),
    }));
  },

  async items({ encargoId }) {
    const sb = await clienteUsuario();
    let q = sb.from("erp_items").select("*").order("created_at");
    if (encargoId) q = q.eq("encargo_id", encargoId);
    return ok("leer ítems", await q).map((i) => aItem(i as R));
  },

  async pagos({ encargoId }) {
    const sb = await clienteUsuario();
    // Por páginas: la API entrega hasta 1.000 filas por consulta y los totales deben sumar todos los pagos.
    const filas: R[] = [];
    for (let desde = 0; ; desde += 500) {
      let q = sb
        .from("erp_pagos")
        .select("id, encargo_id, item_id, cobro_id, fecha, monto_base, monto_origen, uf_valor, monto_neto, descuento, nota, erp_liquidaciones(id, rol, participante_id, beneficiario, pct, monto, estado, fecha_pago)")
        .order("fecha", { ascending: false })
        .order("id")
        .range(desde, desde + 499);
      if (encargoId) q = q.eq("encargo_id", encargoId);
      const pagina = ok("leer pagos", await q) as R[];
      filas.push(...pagina);
      if (pagina.length < 500) break;
    }
    return filas.map((p) => ({
      id: p.id as string,
      encargoId: p.encargo_id as string,
      itemId: p.item_id as string,
      cobroId: txt(p.cobro_id),
      fecha: p.fecha as string,
      montoBase: num(p.monto_base),
      montoOrigen: num(p.monto_origen),
      ufValor: num(p.uf_valor),
      montoNeto: Number(p.monto_neto),
      descuento: Number(p.descuento),
      nota: txt(p.nota),
      liquidaciones: ((p.erp_liquidaciones as R[]) ?? []).map((l) => ({
        id: l.id as string,
        rol: l.rol as RolLiquidacion,
        participanteId: txt(l.participante_id),
        beneficiario: txt(l.beneficiario),
        pct: Number(l.pct),
        monto: Number(l.monto),
        estado: l.estado as "pendiente" | "pagado",
        fechaPago: txt(l.fecha_pago),
      })),
    }));
  },

  async guardarAcuerdo(encargoId, a) {
    const sb = await clienteUsuario();
    ok(
      "guardar el equipo",
      await sb.from("erp_acuerdos").upsert({ encargo_id: encargoId, consultor_a: a.consultorA, consultor_b: a.consultorB, referidor: a.referidor }),
    );
  },
  async crearItem(encargoId, d) {
    const sb = await clienteUsuario();
    ok("crear ítem", await sb.from("erp_items").insert({ encargo_id: encargoId, ...filaItem(d) }));
  },
  async actualizarItem(id, d) {
    const sb = await clienteUsuario();
    tocada("guardar ítem", await sb.from("erp_items").update(filaItem(d)).eq("id", id).select("id"));
  },
  async activarItem(id, activo) {
    const sb = await clienteUsuario();
    tocada("cambiar ítem", await sb.from("erp_items").update({ activo }).eq("id", id).select("id"));
  },
  async borrarItem(id) {
    const sb = await clienteUsuario();
    const r = await sb.from("erp_items").delete().eq("id", id).select("id");
    if (r.error?.code === "23503") throw new Error("Este ítem tiene cobros o pagos. Bórralos primero, o cierra el ítem.");
    tocada("borrar ítem", r);
  },

  async registrarPago(p) {
    const sb = await clienteUsuario();
    llamada(
      await sb.rpc("erp_registrar_pago", {
        p_item: p.itemId,
        p_cobro: p.cobroId,
        p_fecha: p.fecha,
        p_monto: p.monto,
        p_uf: p.ufValor,
        p_neto: p.neto,
        p_descuento: p.descuento,
        p_nota: p.nota,
        p_reparto: p.reparto.map((l) => ({ rol: l.rol, participante_id: l.participanteId, beneficiario: l.beneficiario, pct: l.pct, monto: l.monto })),
      }),
    );
  },
  async eliminarPago(id) {
    const sb = await clienteUsuario();
    llamada(await sb.rpc("erp_eliminar_pago", { p_id: id }));
  },
  async pagarLiquidacion(id, fecha) {
    const sb = await clienteUsuario();
    llamada(await sb.rpc("erp_pagar_liquidacion", { p_id: id, p_fecha: fecha }));
  },
  async deshacerLiquidacion(id) {
    const sb = await clienteUsuario();
    llamada(await sb.rpc("erp_deshacer_liquidacion", { p_id: id }));
  },
};
