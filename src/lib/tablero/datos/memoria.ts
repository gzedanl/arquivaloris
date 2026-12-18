import "server-only";
import { randomUUID } from "node:crypto";
import { almacenPanelMemoria } from "@/lib/datos/memoria";
import { corteEjemplo, EMPRESA_EJEMPLO, generarEjemplo } from "../ejemplo";
import { EMPRESA_MEDIO_EJEMPLO, generarEjemploMedio } from "../ejemplo-medio";
import type { Perfil } from "../perfiles";
import { normalizarSupuestos } from "../supuestos";
import type { Carga, DatosTablero, DocumentoSii, LineaBase, MedicionAudiencia, Metas } from "../tipos";
import { rangoFechas } from "../importar/mapeo";
import type { AlmacenTablero, EntradaRegistro, FichaTablero, Miembro } from "./tipos";

/**
 * Modo demostración: todo en memoria, con la distribuidora de ejemplo ya cargada.
 * Se pierde al reiniciar el servidor.
 */
interface Estado {
  ficha: FichaTablero;
  datos: DatosTablero;
  /** Filas de cargas pendientes, aún no visibles. */
  pendientes: Map<string, unknown[]>;
  cargas: Carga[];
  lineaBase: LineaBase | null;
  metas: Metas;
  registro: EntradaRegistro[];
  miembros: Miembro[];
}

const g = globalThis as unknown as { __tableros?: Map<string, Estado> };

function nuevoEjemplo(id: string, perfil: Perfil = "distribuidora"): Estado {
  const corte = corteEjemplo();
  const { datos, supuestos } = perfil === "medio" ? generarEjemploMedio(corte) : generarEjemplo(corte);
  const empresa = perfil === "medio" ? EMPRESA_MEDIO_EJEMPLO : EMPRESA_EJEMPLO;
  const ahora = new Date().toISOString();
  const carga = (tipo: Carga["tipo"], filas: number): Carga => ({
    id: randomUUID(), tipo, archivo: "Datos de ejemplo", filas, desde: null, hasta: null, estado: "confirmada", autor: "Datos de ejemplo", createdAt: ahora,
  });
  return {
    ficha: { empresaId: id, nombre: empresa.nombre, rubro: empresa.rubro, esEjemplo: true, perfil, supuestos, mapeos: {}, correosAlerta: [] },
    datos,
    pendientes: new Map(),
    cargas: [
      carga("ventas", datos.ventas.length),
      carga("cobros", datos.cobros.length),
      carga("pagos", datos.pagos.length),
      carga("banco", datos.banco.length),
      carga("sii_ventas", datos.sii.filter((d) => d.libro === "ventas").length),
      carga("sii_compras", datos.sii.filter((d) => d.libro === "compras").length),
      ...(perfil === "medio" ? [carga("costos", datos.costos.length), carga("audiencia", datos.audiencia.length)] : []),
    ],
    lineaBase: null,
    metas: {},
    registro: [{ accion: "ejemplo", detalle: null, fecha: ahora, autor: "Modo demostración" }],
    miembros: [],
  };
}

function estados() {
  if (!g.__tableros) {
    g.__tableros = new Map();
    const id = "00000000-0000-4000-8000-00000000e1e0";
    g.__tableros.set(id, nuevoEjemplo(id));
    // El medio de ejemplo, para mostrar el perfil medio en una demostración.
    const medio = "00000000-0000-4000-8000-00000000e1e1";
    g.__tableros.set(medio, nuevoEjemplo(medio, "medio"));
  }
  return g.__tableros;
}

function estado(empresaId: string): Estado {
  const e = estados().get(empresaId);
  if (!e) throw new Error("tablero no encontrado");
  return e;
}

const anotar = (e: Estado, accion: string, detalle: Record<string, unknown> | null = null) =>
  e.registro.unshift({ accion, detalle, fecha: new Date().toISOString(), autor: "Modo demostración" });

export const almacenTableroMemoria: AlmacenTablero = {
  async listarTableros() {
    return [...estados().values()].map((e) => ({ empresaId: e.ficha.empresaId, nombre: e.ficha.nombre, rubro: e.ficha.rubro, esEjemplo: e.ficha.esEjemplo, perfil: e.ficha.perfil }));
  },
  async ficha(id) {
    return estados().get(id)?.ficha ?? null;
  },
  async datos(id) {
    return estado(id).datos;
  },
  async lineaBase(id) {
    const e = estado(id);
    return { lineaBase: e.lineaBase, metas: e.metas };
  },
  async cargas(id) {
    return [...estado(id).cargas].reverse();
  },
  async registro(id) {
    return estado(id).registro.slice(0, 50);
  },
  async guardarSupuestos(id, s) {
    const e = estado(id);
    e.ficha.supuestos = normalizarSupuestos(s);
    anotar(e, "supuestos");
  },
  async guardarCorreosAlerta(id, correos) {
    estado(id).ficha.correosAlerta = correos;
  },
  async guardarMapeo(id, tipo, mapeo) {
    estado(id).ficha.mapeos[tipo] = mapeo;
  },
  async crearCarga(id, tipo, archivo) {
    const e = estado(id);
    const c: Carga = { id: randomUUID(), tipo, archivo, filas: 0, desde: null, hasta: null, estado: "pendiente", autor: "Modo demostración", createdAt: new Date().toISOString() };
    e.cargas.push(c);
    e.pendientes.set(c.id, []);
    return c.id;
  },
  async agregarFilas(id, cargaId, _tipo, filas) {
    const p = estado(id).pendientes.get(cargaId);
    if (!p) throw new Error("carga no encontrada o ya confirmada");
    p.push(...filas);
  },
  async confirmarCarga(id, cargaId) {
    const e = estado(id);
    const c = e.cargas.find((x) => x.id === cargaId);
    const filas = e.pendientes.get(cargaId);
    if (!c || !filas) throw new Error("carga no encontrada o ya confirmada");
    if (filas.length === 0) throw new Error("la carga no tiene filas");
    // Las mismas reglas de reemplazo que tmc_confirmar_carga en la base de datos.
    const { desde, hasta } = rangoFechas(c.tipo, filas as never);
    const enRango = (f: string) => f >= desde! && f <= hasta!;
    const d = e.datos;
    switch (c.tipo) {
      case "ventas":
        d.ventas = [...d.ventas.filter((l) => !enRango(l.fecha)), ...(filas as DatosTablero["ventas"])];
        break;
      case "banco": {
        const cuentas = new Set((filas as DatosTablero["banco"]).map((m) => m.cuenta ?? ""));
        d.banco = [...d.banco.filter((m) => !(enRango(m.fecha) && cuentas.has(m.cuenta ?? ""))), ...(filas as DatosTablero["banco"])];
        break;
      }
      case "sii_ventas":
      case "sii_compras": {
        const libro = c.tipo === "sii_ventas" ? "ventas" : "compras";
        d.sii = [...d.sii.filter((s) => !(s.libro === libro && enRango(s.fecha))), ...(filas as DocumentoSii[])];
        break;
      }
      case "cobros": {
        const docs = new Set((filas as DatosTablero["cobros"]).map((x) => x.documento));
        d.cobros = [...d.cobros.filter((x) => !docs.has(x.documento)), ...(filas as DatosTablero["cobros"])];
        break;
      }
      case "pagos":
        d.pagos = filas as DatosTablero["pagos"];
        break;
      case "costos": {
        const meses = new Set((filas as DatosTablero["costos"]).map((k) => k.fecha));
        d.costos = [...d.costos.filter((k) => !meses.has(k.fecha)), ...(filas as DatosTablero["costos"])];
        break;
      }
      case "audiencia": {
        const series = new Set((filas as MedicionAudiencia[]).map((a) => `${a.soporte}|${a.metrica}`));
        d.audiencia = [...d.audiencia.filter((a) => !(enRango(a.fecha) && series.has(`${a.soporte}|${a.metrica}`))), ...(filas as MedicionAudiencia[])];
        break;
      }
    }
    Object.assign(c, { estado: "confirmada", filas: filas.length, desde, hasta });
    e.pendientes.delete(cargaId);
    anotar(e, "carga", { tipo: c.tipo, archivo: c.archivo, filas: filas.length });
    return filas.length;
  },
  async borrarCarga(id, cargaId) {
    const e = estado(id);
    e.cargas = e.cargas.filter((c) => c.id !== cargaId);
    e.pendientes.delete(cargaId);
  },
  async fijarLineaBase(id, periodo, indicadores) {
    const e = estado(id);
    e.lineaBase = { periodo, indicadores, fijadaAt: new Date().toISOString(), fijadaPor: "Modo demostración" };
    anotar(e, "linea_base", { periodo });
  },
  async guardarMetas(id, metas) {
    const e = estado(id);
    e.metas = metas;
    anotar(e, "metas");
  },
  async agregarCompromiso(id, c) {
    const e = estado(id);
    e.datos.compromisos.push({ ...c, id: randomUUID(), cumplido: null, autor: "Modo demostración", createdAt: new Date().toISOString() });
    anotar(e, "compromiso", { cliente: c.clienteNombre, monto: c.monto });
  },
  async marcarCompromiso(id, compromisoId, cumplido) {
    const k = estado(id).datos.compromisos.find((x) => x.id === compromisoId);
    if (k) k.cumplido = cumplido;
  },
  async empresasSinTablero() {
    const prospectos = await almacenPanelMemoria.listarProspectos();
    return prospectos.filter((p) => !estados().has(p.empresaId)).map((p) => ({ id: p.empresaId, nombre: p.empresa, estado: p.estado }));
  },
  async activarTablero(empresaId, perfil = "distribuidora") {
    const p = (await almacenPanelMemoria.listarProspectos()).find((x) => x.empresaId === empresaId);
    if (!p) throw new Error("empresa no encontrada");
    estados().set(empresaId, {
      ficha: { empresaId, nombre: p.empresa, rubro: p.rubro, esEjemplo: false, perfil, supuestos: normalizarSupuestos({}), mapeos: {}, correosAlerta: [] },
      datos: { ventas: [], cobros: [], pagos: [], banco: [], sii: [], compromisos: [], costos: [], audiencia: [] },
      pendientes: new Map(),
      cargas: [],
      lineaBase: null,
      metas: {},
      registro: [],
      miembros: [],
    });
  },
  async cambiarPerfil(id, perfil) {
    const e = estado(id);
    e.ficha.perfil = perfil;
    anotar(e, "perfil", { perfil });
  },
  async crearEjemplo(perfil = "distribuidora") {
    const id = randomUUID();
    estados().set(id, nuevoEjemplo(id, perfil));
    return id;
  },
  async miembros(id) {
    return estado(id).miembros;
  },
  async darAcceso(id, correo, rol) {
    const e = estado(id);
    const previo = e.miembros.find((m) => m.correo === correo);
    if (previo) previo.rol = rol;
    else e.miembros.push({ userId: randomUUID(), correo, rol });
    return previo ? "agregado" : "invitado";
  },
  async quitarAcceso(id, userId) {
    const e = estado(id);
    e.miembros = e.miembros.filter((m) => m.userId !== userId);
  },
};
