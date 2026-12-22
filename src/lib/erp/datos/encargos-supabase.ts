import "server-only";
import { clienteUsuario } from "@/lib/supabase/clientes";
import type { EstadoCobro, Moneda, OrigenCobro } from "../cobranza";
import { filaItem } from "./liquidaciones-supabase";
import type { AlmacenEncargos, Cobro, Encargo, EstadoEncargo } from "../tipos";

type R = Record<string, unknown>;
type Err = { message: string } | null;

function ok<T>(contexto: string, r: { data: T | null; error: Err }): T {
  if (r.error) throw new Error(`${contexto}: ${r.error.message}`);
  return r.data as T;
}
function tocada(contexto: string, r: { data: unknown[] | null; error: Err }) {
  if (r.error) throw new Error(`${contexto}: ${r.error.message}`);
  if (!r.data?.length) throw new Error(`${contexto}: no encontrado o sin permiso`);
}
const num = (x: unknown) => (x === null || x === undefined ? null : Number(x));

async function nombresEquipo() {
  const sb = await clienteUsuario();
  const { data } = await sb.from("equipo").select("user_id, nombre");
  return new Map((data ?? []).map((x) => [x.user_id as string, x.nombre as string]));
}

const COL_ENCARGO =
  "id, empresa_id, propuesta_id, sala_id, nombre, servicio, estado, inicio, fin, responsable_id, horas_presupuestadas, fee_exito_pct, notas, empresas(nombre), erp_horas(horas)";

function aEncargo(e: R, nombres: Map<string, string>): Encargo {
  const rid = (e.responsable_id as string) ?? null;
  return {
    id: e.id as string,
    empresaId: e.empresa_id as string,
    empresa: (e.empresas as { nombre: string } | null)?.nombre ?? "—",
    propuestaId: (e.propuesta_id as string) ?? null,
    salaId: (e.sala_id as string) ?? null,
    nombre: e.nombre as string,
    servicio: (e.servicio as string) ?? null,
    estado: e.estado as EstadoEncargo,
    inicio: e.inicio as string,
    fin: (e.fin as string) ?? null,
    responsable: rid ? { id: rid, nombre: nombres.get(rid) ?? "—" } : null,
    horasPresupuestadas: num(e.horas_presupuestadas),
    feeExitoPct: num(e.fee_exito_pct),
    notas: (e.notas as string) ?? null,
    horasRegistradas: ((e.erp_horas as { horas: unknown }[]) ?? []).reduce((s, h) => s + Number(h.horas), 0),
  };
}

const COL_COBRO =
  "id, encargo_id, concepto, origen, moneda, monto, vence, estado, folio_sii, facturado_el, pagado_el, base_exito, pct_exito, item_id, erp_encargos(nombre, empresa_id, empresas(nombre))";

function aCobro(c: R): Cobro {
  const enc = c.erp_encargos as { nombre: string; empresa_id: string; empresas: { nombre: string } | null } | null;
  return {
    id: c.id as string,
    encargoId: c.encargo_id as string,
    encargo: enc?.nombre ?? "—",
    empresaId: enc?.empresa_id ?? "",
    empresa: enc?.empresas?.nombre ?? "—",
    concepto: c.concepto as string,
    origen: c.origen as OrigenCobro,
    moneda: c.moneda as Moneda,
    monto: Number(c.monto),
    vence: c.vence as string,
    estado: c.estado as EstadoCobro,
    folioSii: (c.folio_sii as string) ?? null,
    facturadoEl: (c.facturado_el as string) ?? null,
    pagadoEl: (c.pagado_el as string) ?? null,
    baseExito: num(c.base_exito),
    pctExito: num(c.pct_exito),
    itemId: (c.item_id as string) ?? null,
  };
}

export const almacenEncargosSupabase: AlmacenEncargos = {
  async listar({ empresaId }) {
    const sb = await clienteUsuario();
    let q = sb.from("erp_encargos").select(COL_ENCARGO).order("inicio", { ascending: false }).limit(500);
    if (empresaId) q = q.eq("empresa_id", empresaId);
    const [r, nombres] = await Promise.all([q, nombresEquipo()]);
    return ok("leer encargos", r).map((e) => aEncargo(e as R, nombres));
  },

  async obtener(id) {
    const sb = await clienteUsuario();
    const { data: e } = await sb.from("erp_encargos").select(COL_ENCARGO).eq("id", id).maybeSingle();
    if (!e) return null;
    const [nombres, hitos, horas, cobros] = await Promise.all([
      nombresEquipo(),
      sb.from("erp_hitos").select("id, nombre, fecha, hecho_at").eq("encargo_id", id).order("fecha", { nullsFirst: false }),
      sb.from("erp_horas").select("id, user_id, fecha, horas, descripcion").eq("encargo_id", id).order("fecha", { ascending: false }),
      sb.from("erp_cobros").select(COL_COBRO).eq("encargo_id", id).order("vence"),
    ]);
    let ronda = null;
    if (e.sala_id) {
      const [sala, invs] = await Promise.all([
        sb.from("salas").select("nombre, moneda").eq("id", e.sala_id).maybeSingle(),
        sb.from("sala_inversionistas").select("etapa, monto_comprometido, monto_cerrado").eq("sala_id", e.sala_id),
      ]);
      if (sala.data) {
        const lista = (invs.data ?? []) as { etapa: string; monto_comprometido: unknown; monto_cerrado: unknown }[];
        ronda = {
          salaNombre: sala.data.nombre as string,
          moneda: sala.data.moneda as Moneda,
          cerrado: lista.filter((i) => i.etapa === "cierre").reduce((s, i) => s + Number(i.monto_cerrado ?? 0), 0),
          comprometido: lista.filter((i) => i.etapa !== "descartado").reduce((s, i) => s + Number(i.monto_comprometido ?? 0), 0),
        };
      }
    }
    return {
      ...aEncargo(e as R, nombres),
      hitos: ok("leer hitos", hitos).map((h) => ({ id: h.id as string, nombre: h.nombre as string, fecha: (h.fecha as string) ?? null, hechoAt: (h.hecho_at as string) ?? null })),
      horas: ok("leer horas", horas).map((h) => ({
        id: h.id as string,
        persona: { id: h.user_id as string, nombre: nombres.get(h.user_id as string) ?? "—" },
        fecha: h.fecha as string,
        horas: Number(h.horas),
        descripcion: (h.descripcion as string) ?? null,
      })),
      cobros: ok("leer cobros", cobros).map((c) => aCobro(c as R)),
      ronda,
    };
  },

  async porPropuesta(propuestaId) {
    const sb = await clienteUsuario();
    const { data } = await sb.from("erp_encargos").select("id").eq("propuesta_id", propuestaId).maybeSingle();
    return (data?.id as string) ?? null;
  },

  async crear(e) {
    const sb = await clienteUsuario();
    const fila = ok<{ id: string }>(
      "crear encargo",
      await sb
        .from("erp_encargos")
        .insert({
          empresa_id: e.empresaId,
          propuesta_id: e.propuestaId,
          sala_id: e.salaId,
          nombre: e.nombre,
          servicio: e.servicio,
          inicio: e.inicio,
          responsable_id: e.responsableId,
          horas_presupuestadas: e.horasPresupuestadas,
          fee_exito_pct: e.feeExitoPct,
        })
        .select("id")
        .single(),
    );
    for (const { datos, cobros } of e.items) {
      const item = ok<{ id: string }>("crear ítem", await sb.from("erp_items").insert({ encargo_id: fila.id, ...filaItem(datos) }).select("id").single());
      if (cobros.length) ok("crear cobros", await sb.from("erp_cobros").insert(cobros.map((c) => ({ encargo_id: fila.id, item_id: item.id, ...c }))));
    }
    if (e.hitos.length) {
      ok("crear hitos", await sb.from("erp_hitos").insert(e.hitos.map((nombre) => ({ encargo_id: fila.id, nombre }))));
    }
    return fila.id;
  },

  async actualizar(id, c) {
    const sb = await clienteUsuario();
    const upd: R = {};
    if (c.estado !== undefined) upd.estado = c.estado;
    if (c.salaId !== undefined) upd.sala_id = c.salaId;
    if (c.responsableId !== undefined) upd.responsable_id = c.responsableId;
    if (c.horasPresupuestadas !== undefined) upd.horas_presupuestadas = c.horasPresupuestadas;
    if (c.fin !== undefined) upd.fin = c.fin;
    if (c.notas !== undefined) upd.notas = c.notas;
    tocada("actualizar encargo", await sb.from("erp_encargos").update(upd).eq("id", id).select("id"));
  },

  async agregarHito(encargoId, nombre, fecha) {
    const sb = await clienteUsuario();
    ok("crear hito", await sb.from("erp_hitos").insert({ encargo_id: encargoId, nombre, fecha }));
  },
  async marcarHito(id, hecho) {
    const sb = await clienteUsuario();
    tocada("marcar hito", await sb.from("erp_hitos").update({ hecho_at: hecho ? new Date().toISOString() : null }).eq("id", id).select("id"));
  },
  async borrarHito(id) {
    const sb = await clienteUsuario();
    tocada("borrar hito", await sb.from("erp_hitos").delete().eq("id", id).select("id"));
  },

  async registrarHoras(encargoId, r) {
    const sb = await clienteUsuario();
    ok("registrar horas", await sb.from("erp_horas").insert({ encargo_id: encargoId, fecha: r.fecha, horas: r.horas, descripcion: r.descripcion }));
  },
  async borrarHoras(id) {
    const sb = await clienteUsuario();
    tocada("borrar horas", await sb.from("erp_horas").delete().eq("id", id).select("id"));
  },

  async cobros({ encargoId, abiertos }) {
    const sb = await clienteUsuario();
    let q = sb.from("erp_cobros").select(COL_COBRO).order("vence").limit(2000);
    if (encargoId) q = q.eq("encargo_id", encargoId);
    if (abiertos) q = q.in("estado", ["pendiente", "facturado"]);
    return ok("leer cobros", await q).map((c) => aCobro(c as R));
  },
  async crearCobro(encargoId, c) {
    const sb = await clienteUsuario();
    ok(
      "crear cobro",
      await sb.from("erp_cobros").insert({
        encargo_id: encargoId,
        concepto: c.concepto,
        origen: c.origen,
        moneda: c.moneda,
        monto: c.monto,
        vence: c.vence,
        base_exito: c.baseExito ?? null,
        pct_exito: c.pctExito ?? null,
        item_id: c.itemId ?? null,
      }),
    );
  },
  async facturarCobro(id, folio, fecha) {
    const sb = await clienteUsuario();
    tocada(
      "facturar",
      await sb.from("erp_cobros").update({ estado: "facturado", folio_sii: folio, facturado_el: fecha }).eq("id", id).eq("estado", "pendiente").select("id"),
    );
  },
  async pagarCobro(id, fecha) {
    const sb = await clienteUsuario();
    tocada("marcar pagado", await sb.from("erp_cobros").update({ estado: "pagado", pagado_el: fecha }).eq("id", id).in("estado", ["pendiente", "facturado"]).select("id"));
  },
  async anularCobro(id) {
    const sb = await clienteUsuario();
    tocada("anular", await sb.from("erp_cobros").update({ estado: "anulado" }).eq("id", id).neq("estado", "pagado").select("id"));
  },
  async borrarCobro(id) {
    const sb = await clienteUsuario();
    tocada("borrar cobro", await sb.from("erp_cobros").delete().eq("id", id).select("id"));
  },

  async salasDeEmpresa(empresaId) {
    const sb = await clienteUsuario();
    const { data } = await sb.from("salas").select("id, nombre").eq("empresa_id", empresaId);
    return (data ?? []) as { id: string; nombre: string }[];
  },
};
