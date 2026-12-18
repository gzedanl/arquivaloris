import "server-only";
import { randomUUID } from "node:crypto";
import { demoDb } from "@/lib/datos/memoria";
import { CONFIG_CALCULADORA_DEFECTO, type ConfigCalculadora } from "../calculadora";
import { CONFIG_COTIZADOR_DEFECTO, type ConfigCotizador } from "../propuestas";
import { CONFIG_REPARTO_DEFECTO, type ConfigReparto } from "../reparto";
import { hoyChile } from "../pipeline";
import type { AlmacenPropuestaPublica, AlmacenPropuestas, Propuesta } from "../tipos";

/** Modo demostración: propuestas en memoria, sobre las empresas del panel. */
type PropuestaDemo = Omit<Propuesta, "empresa" | "contacto"> & { tokenHash: string | null };

/** Productos ficticios para el modo demostración (las tarifas reales se cargan en /erp/calculadora). */
const CALCULADORA_DEMO: ConfigCalculadora = {
  ...CONFIG_CALCULADORA_DEFECTO,
  productos: [
    { id: "ejemplo-a", nombre: "Producto de ejemplo A", descripcion: "Datos ficticios", tarifaUfHora: 1, horas: 100, otrosUf: 0, mensualUf: 2, margenPct: 50 },
    { id: "ejemplo-b", nombre: "Producto de ejemplo B", descripcion: "Datos ficticios", tarifaUfHora: 1, horas: 40, otrosUf: 5, mensualUf: 0, margenPct: 40 },
  ],
};

/** Participantes ficticios para el modo demostración (los reales se cargan en /erp/reparto). */
const REPARTO_DEMO: ConfigReparto = {
  ...CONFIG_REPARTO_DEFECTO,
  participantes: [
    { id: "socio-a", nombre: "Socio A", tipo: "socio", propiedadPct: 50 },
    { id: "socio-b", nombre: "Socio B", tipo: "socio", propiedadPct: 50 },
    { id: "inversionista-x", nombre: "Inversionista de ejemplo", tipo: "inversionista", propiedadPct: 0 },
  ],
};

const g = globalThis as unknown as {
  __arqPropuestas?: { config: ConfigCotizador; calculadora?: ConfigCalculadora; reparto?: ConfigReparto; lista: PropuestaDemo[]; numero: number };
};
const est = (g.__arqPropuestas ??= { config: CONFIG_COTIZADOR_DEFECTO, lista: [], numero: 0 });
est.calculadora ??= CALCULADORA_DEMO;
est.reparto ??= REPARTO_DEMO;

function completar(p: PropuestaDemo): Propuesta {
  const db = demoDb();
  const c = p.contactoId ? db.contactos.find((x) => x.id === p.contactoId) : null;
  const { tokenHash: _t, ...resto } = p;
  void _t;
  return { ...resto, empresa: db.empresas.find((e) => e.id === p.empresaId)?.nombre ?? "—", contacto: c ? { nombre: c.nombre, correo: c.correo } : null };
}

function buscar(id: string) {
  const p = est.lista.find((x) => x.id === id);
  if (!p) throw new Error("Propuesta no encontrada");
  return p;
}

function actividad(empresaId: string, tipo: string, detalle: unknown) {
  demoDb().actividad.push({ empresaId, tipo, detalle, fecha: new Date().toISOString() });
}

function pasarACliente(empresaId: string) {
  const e = demoDb().empresas.find((x) => x.id === empresaId);
  if (e && e.estado !== "cliente") {
    actividad(empresaId, "estado", { de: e.estado, a: "cliente" });
    e.estado = "cliente";
  }
}

export const almacenPropuestasMemoria: AlmacenPropuestas = {
  async config() {
    return est.config;
  },
  async guardarConfig(c) {
    est.config = c;
  },
  async calculadora() {
    return est.calculadora ?? CALCULADORA_DEMO;
  },
  async guardarCalculadora(c) {
    est.calculadora = c;
  },
  async reparto() {
    return est.reparto ?? REPARTO_DEMO;
  },
  async guardarReparto(c) {
    est.reparto = c;
  },
  async listar({ empresaId }) {
    return est.lista
      .filter((p) => !empresaId || p.empresaId === empresaId)
      .map(completar)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async obtener(id) {
    const p = est.lista.find((x) => x.id === id);
    return p ? completar(p) : null;
  },
  async crear(d) {
    const id = randomUUID();
    est.lista.push({
      ...d,
      id,
      numero: ++est.numero,
      estado: "borrador",
      enviadaAt: null,
      vistaAt: null,
      respondidaAt: null,
      aceptada: null,
      motivoRechazo: null,
      createdAt: new Date().toISOString(),
      tokenHash: null,
    });
    return id;
  },
  async guardar(id, d) {
    const p = buscar(id);
    if (p.estado !== "borrador") throw new Error("La propuesta ya fue enviada: crea una nueva versión para cambiarla");
    Object.assign(p, d);
  },
  async marcarEnviada(id, tokenHash, validaHasta) {
    const p = buscar(id);
    if (p.estado !== "borrador" && p.estado !== "enviada") throw new Error("La propuesta ya fue respondida");
    Object.assign(p, { estado: "enviada", tokenHash, validaHasta, enviadaAt: new Date().toISOString() });
  },
  async volverABorrador(id) {
    const p = buscar(id);
    if (p.estado !== "enviada") throw new Error("Solo una propuesta enviada vuelve a borrador");
    Object.assign(p, { estado: "borrador", tokenHash: null, enviadaAt: null });
  },
  async registrarRespuesta(id, acepta, motivo) {
    const p = buscar(id);
    if (p.estado === "aceptada" || p.estado === "rechazada") throw new Error("La propuesta ya fue respondida");
    Object.assign(p, { estado: acepta ? "aceptada" : "rechazada", respondidaAt: new Date().toISOString(), motivoRechazo: acepta ? null : motivo });
  },
  async borrar(id) {
    if (buscar(id).estado !== "borrador") throw new Error("Solo se borran borradores");
    est.lista = est.lista.filter((p) => p.id !== id);
  },
};

export const almacenPropuestaPublicaMemoria: AlmacenPropuestaPublica = {
  async obtener(id, tokenHash) {
    const p = est.lista.find((x) => x.id === id);
    if (!p || !p.tokenHash || p.tokenHash !== tokenHash) return null;
    if (!p.vistaAt && p.estado === "enviada") p.vistaAt = new Date().toISOString();
    return completar(p);
  },
  async responder(d) {
    const p = est.lista.find((x) => x.id === d.id);
    if (!p || p.tokenHash !== d.tokenHash) throw new Error("propuesta no encontrada");
    if (p.estado !== "enviada") return p.estado;
    if (p.validaHasta && p.validaHasta < hoyChile()) throw new Error("propuesta vencida");
    if (d.acepta && (!d.nombre.trim() || !d.rut.trim())) throw new Error("faltan nombre y RUT");
    Object.assign(p, {
      estado: d.acepta ? "aceptada" : "rechazada",
      respondidaAt: new Date().toISOString(),
      aceptada: d.acepta ? { nombre: d.nombre, rut: d.rut, cargo: d.cargo } : null,
      motivoRechazo: d.acepta ? null : d.motivo,
    });
    actividad(p.empresaId, d.acepta ? "propuesta_aceptada" : "propuesta_rechazada", { numero: p.numero, nombre: d.nombre, motivo: d.motivo });
    if (d.acepta) pasarACliente(p.empresaId);
    return p.estado;
  },
};
