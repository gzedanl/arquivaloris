import "server-only";
import { randomUUID } from "node:crypto";
import { clienteUsuario } from "@/lib/supabase/clientes";
import type { Persona } from "../tipos";
import type { Cambio, Condicion, DatosRequerimiento, Etapa, EstadoEtapa, Requerimiento } from "../mesa";

/** Mesa de trabajo de un encargo. Solo el equipo. */
export interface AlmacenMesa {
  etapas(encargoId: string): Promise<Etapa[]>;
  requerimientos(encargoId: string): Promise<Requerimiento[]>;
  cambios(encargoId: string, filaId?: string, limite?: number): Promise<Cambio[]>;
  /** Crea las etapas y sus condiciones de una vez. */
  iniciar(encargoId: string, etapas: { numero: number; nombre: string; objetivo: string; condiciones: string[] }[]): Promise<void>;
  cambiarEtapa(etapaId: string, d: { estado: EstadoEtapa; inicio: string | null; fin: string | null }): Promise<void>;
  agregarCondicion(encargoId: string, etapaId: string, texto: string): Promise<void>;
  marcarCondicion(condicionId: string, cumplida: boolean): Promise<void>;
  borrarCondicion(condicionId: string): Promise<void>;
  /** Códigos ya usados en el encargo, archivados incluidos. */
  codigos(encargoId: string): Promise<string[]>;
  crearRequerimientos(encargoId: string, lista: (DatosRequerimiento & { codigo: string })[]): Promise<void>;
  guardarRequerimiento(id: string, d: DatosRequerimiento): Promise<void>;
  archivarRequerimiento(id: string, archivado: boolean): Promise<void>;
}

type R = Record<string, unknown>;
type Err = { message: string; code?: string } | null;

function ok<T>(contexto: string, r: { data: T | null; error: Err }): T {
  if (r.error) throw new Error(`${contexto}: ${mensaje(r.error)}`);
  return r.data as T;
}
function tocada(contexto: string, r: { data: unknown[] | null; error: Err }) {
  if (r.error) throw new Error(`${contexto}: ${mensaje(r.error)}`);
  if (!r.data?.length) throw new Error(`${contexto}: no encontrado o sin permiso`);
}
/** Los mensajes de las reglas de la base van tal cual; los demás, con su texto técnico. */
const mensaje = (e: { message: string; code?: string }) => (e.code === "23505" ? "ese código ya existe, vuelve a intentarlo" : e.message);

async function nombresEquipo(): Promise<Map<string, string>> {
  const sb = await clienteUsuario();
  const { data } = await sb.from("equipo").select("user_id, nombre");
  return new Map((data ?? []).map((x) => [x.user_id as string, x.nombre as string]));
}
const persona = (id: unknown, nombres: Map<string, string>): Persona | null =>
  typeof id === "string" ? { id, nombre: nombres.get(id) ?? "—" } : null;

const COL_REQ =
  "id, codigo, categoria, descripcion, finalidad, prioridad, proveedor, analista_id, solicitado_el, comprometido_el, estado, enlace, observaciones, etapa_id, archivado";
const aReq = (f: R, nombres: Map<string, string>): Requerimiento => ({
  id: f.id as string,
  codigo: f.codigo as string,
  categoria: f.categoria as string,
  descripcion: f.descripcion as string,
  finalidad: (f.finalidad as string) ?? null,
  prioridad: f.prioridad as Requerimiento["prioridad"],
  proveedor: (f.proveedor as string) ?? null,
  analista: persona(f.analista_id, nombres),
  solicitadoEl: (f.solicitado_el as string) ?? null,
  comprometidoEl: (f.comprometido_el as string) ?? null,
  estado: f.estado as Requerimiento["estado"],
  enlace: (f.enlace as string) ?? null,
  observaciones: (f.observaciones as string) ?? null,
  etapaId: (f.etapa_id as string) ?? null,
  archivado: Boolean(f.archivado),
});
const aFilaReq = (d: DatosRequerimiento) => ({
  categoria: d.categoria,
  descripcion: d.descripcion,
  finalidad: d.finalidad,
  prioridad: d.prioridad,
  proveedor: d.proveedor,
  analista_id: d.analistaId,
  solicitado_el: d.solicitadoEl,
  comprometido_el: d.comprometidoEl,
  estado: d.estado,
  enlace: d.enlace,
  observaciones: d.observaciones,
  etapa_id: d.etapaId,
});

export const almacenMesaSupabase: AlmacenMesa = {
  async etapas(encargoId) {
    const sb = await clienteUsuario();
    const [nombres, filas] = await Promise.all([
      nombresEquipo(),
      sb
        .from("mesa_etapas")
        .select("id, numero, nombre, objetivo, estado, inicio, fin, cerrada_at, cerrada_por, mesa_condiciones(id, etapa_id, texto, orden, cumplida_at, cumplida_por, created_at)")
        .eq("encargo_id", encargoId)
        .order("numero"),
    ]);
    return ok("leer las etapas", filas).map((e: R) => ({
      id: e.id as string,
      numero: Number(e.numero),
      nombre: e.nombre as string,
      objetivo: (e.objetivo as string) ?? null,
      estado: e.estado as EstadoEtapa,
      inicio: (e.inicio as string) ?? null,
      fin: (e.fin as string) ?? null,
      cerradaAt: (e.cerrada_at as string) ?? null,
      cerradaPor: persona(e.cerrada_por, nombres),
      condiciones: ((e.mesa_condiciones as R[]) ?? [])
        .sort((a, b) => Number(a.orden) - Number(b.orden) || String(a.created_at).localeCompare(String(b.created_at)))
        .map(
          (c): Condicion => ({
            id: c.id as string,
            etapaId: c.etapa_id as string,
            texto: c.texto as string,
            orden: Number(c.orden),
            cumplidaAt: (c.cumplida_at as string) ?? null,
            cumplidaPor: persona(c.cumplida_por, nombres),
          }),
        ),
    }));
  },
  async requerimientos(encargoId) {
    const sb = await clienteUsuario();
    const [nombres, filas] = await Promise.all([nombresEquipo(), sb.from("mesa_requerimientos").select(COL_REQ).eq("encargo_id", encargoId).order("codigo")]);
    return ok("leer los requerimientos", filas).map((f: R) => aReq(f, nombres));
  },
  async cambios(encargoId, filaId, limite = 200) {
    const sb = await clienteUsuario();
    let q = sb.from("mesa_cambios").select("id, tabla, fila_id, campo, antes, despues, user_id, at").eq("encargo_id", encargoId);
    if (filaId) q = q.eq("fila_id", filaId);
    const [nombres, filas] = await Promise.all([nombresEquipo(), q.order("at", { ascending: false }).order("id", { ascending: false }).limit(limite)]);
    return ok("leer el historial", filas).map((c: R) => ({
      id: Number(c.id),
      tabla: c.tabla as string,
      filaId: c.fila_id as string,
      campo: c.campo as string,
      antes: (c.antes as string) ?? null,
      despues: (c.despues as string) ?? null,
      persona: persona(c.user_id, nombres),
      at: c.at as string,
    }));
  },
  async iniciar(encargoId, etapas) {
    const sb = await clienteUsuario();
    const creadas = ok(
      "crear las etapas",
      await sb
        .from("mesa_etapas")
        .insert(etapas.map((e) => ({ encargo_id: encargoId, numero: e.numero, nombre: e.nombre, objetivo: e.objetivo, estado: e.numero === 0 ? "en_curso" : "pendiente" })))
        .select("id, numero"),
    ) as { id: string; numero: number }[];
    const condiciones = etapas.flatMap((e) => {
      const etapaId = creadas.find((c) => Number(c.numero) === e.numero)!.id;
      return e.condiciones.map((texto, orden) => ({ etapa_id: etapaId, encargo_id: encargoId, texto, orden }));
    });
    if (condiciones.length) ok("crear las condiciones", await sb.from("mesa_condiciones").insert(condiciones));
  },
  async cambiarEtapa(etapaId, d) {
    const sb = await clienteUsuario();
    tocada("cambiar la etapa", await sb.from("mesa_etapas").update({ estado: d.estado, inicio: d.inicio, fin: d.fin }).eq("id", etapaId).select("id"));
  },
  async agregarCondicion(encargoId, etapaId, texto) {
    const sb = await clienteUsuario();
    ok("agregar la condición", await sb.from("mesa_condiciones").insert({ encargo_id: encargoId, etapa_id: etapaId, texto, orden: 100 }));
  },
  async marcarCondicion(id, cumplida) {
    const sb = await clienteUsuario();
    tocada("marcar la condición", await sb.from("mesa_condiciones").update({ cumplida_at: cumplida ? new Date().toISOString() : null }).eq("id", id).select("id"));
  },
  async borrarCondicion(id) {
    const sb = await clienteUsuario();
    tocada("borrar la condición", await sb.from("mesa_condiciones").delete().eq("id", id).select("id"));
  },
  async codigos(encargoId) {
    const sb = await clienteUsuario();
    return ok("leer los códigos", await sb.from("mesa_requerimientos").select("codigo").eq("encargo_id", encargoId)).map((f: R) => f.codigo as string);
  },
  async crearRequerimientos(encargoId, lista) {
    const sb = await clienteUsuario();
    ok("crear el requerimiento", await sb.from("mesa_requerimientos").insert(lista.map((d) => ({ ...aFilaReq(d), encargo_id: encargoId, codigo: d.codigo }))));
  },
  async guardarRequerimiento(id, d) {
    const sb = await clienteUsuario();
    tocada("guardar el requerimiento", await sb.from("mesa_requerimientos").update(aFilaReq(d)).eq("id", id).select("id"));
  },
  async archivarRequerimiento(id, archivado) {
    const sb = await clienteUsuario();
    tocada("archivar el requerimiento", await sb.from("mesa_requerimientos").update({ archivado }).eq("id", id).select("id"));
  },
};

// ---------------------------------------------------------------------------
// Modo demostración: en memoria, con las mismas reglas que la base
// ---------------------------------------------------------------------------
interface MemoriaMesa {
  etapas: (Omit<Etapa, "condiciones"> & { encargoId: string })[];
  condiciones: (Condicion & { encargoId: string })[];
  requerimientos: (Requerimiento & { encargoId: string })[];
  cambios: (Cambio & { encargoId: string })[];
}
const g = globalThis as unknown as { __arqMesa?: MemoriaMesa };
const m = (g.__arqMesa ??= { etapas: [], condiciones: [], requerimientos: [], cambios: [] });
const demo: Persona = { id: "demo", nombre: "Modo demostración" };
let siguienteCambio = 1;
function registrar(encargoId: string, tabla: string, filaId: string, campo: string, antes: unknown, despues: unknown) {
  const txt = (v: unknown) => (v === null || v === undefined ? null : String(v));
  m.cambios.push({ id: siguienteCambio++, encargoId, tabla, filaId, campo, antes: txt(antes), despues: txt(despues), persona: demo, at: new Date().toISOString() });
}
function diferencias(encargoId: string, tabla: string, id: string, antes: R, despues: R) {
  for (const k of Object.keys(despues)) if (antes[k] !== despues[k]) registrar(encargoId, tabla, id, k, antes[k], despues[k]);
}

export const almacenMesaMemoria: AlmacenMesa = {
  async etapas(encargoId) {
    return structuredClone(
      m.etapas
        .filter((e) => e.encargoId === encargoId)
        .sort((a, b) => a.numero - b.numero)
        .map((e) => ({ ...e, encargoId: undefined, condiciones: m.condiciones.filter((c) => c.etapaId === e.id).sort((a, b) => a.orden - b.orden) })),
    );
  },
  async requerimientos(encargoId) {
    return structuredClone(m.requerimientos.filter((r) => r.encargoId === encargoId).sort((a, b) => a.codigo.localeCompare(b.codigo)));
  },
  async cambios(encargoId, filaId, limite = 200) {
    return structuredClone(
      m.cambios.filter((c) => c.encargoId === encargoId && (!filaId || c.filaId === filaId)).sort((a, b) => b.id - a.id).slice(0, limite),
    );
  },
  async iniciar(encargoId, etapas) {
    if (m.etapas.some((e) => e.encargoId === encargoId)) throw new Error("La mesa ya tiene etapas.");
    for (const e of etapas) {
      const id = randomUUID();
      m.etapas.push({ id, encargoId, numero: e.numero, nombre: e.nombre, objetivo: e.objetivo, estado: e.numero === 0 ? "en_curso" : "pendiente", inicio: null, fin: null, cerradaAt: null, cerradaPor: null });
      registrar(encargoId, "mesa_etapas", id, "creado", null, null);
      e.condiciones.forEach((texto, orden) => m.condiciones.push({ id: randomUUID(), etapaId: id, encargoId, texto, orden, cumplidaAt: null, cumplidaPor: null }));
    }
  },
  async cambiarEtapa(etapaId, d) {
    const e = m.etapas.find((x) => x.id === etapaId);
    if (!e) throw new Error("cambiar la etapa: no encontrado o sin permiso");
    if (d.estado === "cerrada" && e.estado !== "cerrada" && m.condiciones.some((c) => c.etapaId === etapaId && !c.cumplidaAt)) {
      throw new Error("La etapa tiene condiciones pendientes");
    }
    const antes = { estado: e.estado, inicio: e.inicio, fin: e.fin };
    Object.assign(e, d);
    if (d.estado === "cerrada" && antes.estado !== "cerrada") Object.assign(e, { cerradaAt: new Date().toISOString(), cerradaPor: demo });
    if (d.estado !== "cerrada") Object.assign(e, { cerradaAt: null, cerradaPor: null });
    diferencias(e.encargoId, "mesa_etapas", e.id, antes, d);
  },
  async agregarCondicion(encargoId, etapaId, texto) {
    if (m.etapas.find((e) => e.id === etapaId)?.estado === "cerrada") throw new Error("La etapa está cerrada: reábrela para cambiar sus condiciones");
    const id = randomUUID();
    m.condiciones.push({ id, etapaId, encargoId, texto, orden: 100, cumplidaAt: null, cumplidaPor: null });
    registrar(encargoId, "mesa_condiciones", id, "creado", null, null);
  },
  async marcarCondicion(id, cumplida) {
    const c = m.condiciones.find((x) => x.id === id);
    if (!c) throw new Error("marcar la condición: no encontrado o sin permiso");
    if (m.etapas.find((e) => e.id === c.etapaId)?.estado === "cerrada") throw new Error("La etapa está cerrada: reábrela para cambiar sus condiciones");
    const antes = c.cumplidaAt;
    c.cumplidaAt = cumplida ? (c.cumplidaAt ?? new Date().toISOString()) : null;
    c.cumplidaPor = cumplida ? demo : null;
    if (antes !== c.cumplidaAt) registrar(c.encargoId, "mesa_condiciones", id, "cumplida_at", antes, c.cumplidaAt);
  },
  async borrarCondicion(id) {
    const c = m.condiciones.find((x) => x.id === id);
    if (!c) return;
    if (m.etapas.find((e) => e.id === c.etapaId)?.estado === "cerrada") throw new Error("La etapa está cerrada: reábrela para cambiar sus condiciones");
    m.condiciones = m.condiciones.filter((x) => x.id !== id);
    registrar(c.encargoId, "mesa_condiciones", id, "borrado", null, null);
  },
  async codigos(encargoId) {
    return m.requerimientos.filter((r) => r.encargoId === encargoId).map((r) => r.codigo);
  },
  async crearRequerimientos(encargoId, lista) {
    for (const d of lista) {
      if (m.requerimientos.some((r) => r.encargoId === encargoId && r.codigo === d.codigo)) throw new Error("crear el requerimiento: ese código ya existe, vuelve a intentarlo");
    }
    for (const { analistaId, ...d } of lista) {
      const id = randomUUID();
      m.requerimientos.push({ ...d, id, encargoId, archivado: false, analista: analistaId ? { id: analistaId, nombre: "Equipo" } : null });
      registrar(encargoId, "mesa_requerimientos", id, "creado", null, null);
    }
  },
  async guardarRequerimiento(id, d) {
    const r = m.requerimientos.find((x) => x.id === id);
    if (!r) throw new Error("guardar el requerimiento: no encontrado o sin permiso");
    if (d.estado === "validado" && (!d.enlace || !d.analistaId)) throw new Error("Para validarlo necesita enlace y analista.");
    const { analistaId, ...resto } = d;
    const antes: R = { ...r, analista: r.analista?.id ?? null };
    Object.assign(r, resto, { analista: analistaId ? { id: analistaId, nombre: "Equipo" } : null });
    diferencias(r.encargoId, "mesa_requerimientos", id, antes, { ...resto, analista: analistaId });
  },
  async archivarRequerimiento(id, archivado) {
    const r = m.requerimientos.find((x) => x.id === id);
    if (!r) throw new Error("archivar el requerimiento: no encontrado o sin permiso");
    if (r.archivado !== archivado) registrar(r.encargoId, "mesa_requerimientos", id, "archivado", r.archivado, archivado);
    r.archivado = archivado;
  },
};
