import "server-only";
import { randomUUID } from "node:crypto";
import { CONFIG_POR_DEFECTO, type ConfigPuntaje, type Respuestas, type Resultado } from "@/lib/diagnostico/puntaje";
import type {
  AlmacenPanel,
  AlmacenPublico,
  DetalleProspecto,
  DiagnosticoGuardado,
  EstadoComercial,
  FilaProspecto,
  TipoEvento,
} from "./tipos";

/**
 * Almacén en memoria para el modo demostración (desarrollo local sin Supabase).
 * Se pierde al reiniciar el servidor.
 */
interface Empresa {
  id: string;
  nombre: string;
  rut: string | null;
  rubro: string;
  tramoVentas: string;
  tramoClientes: string;
  sistema: string;
  estado: EstadoComercial;
  calificado: boolean;
  notas: string | null;
  createdAt: string;
  // Campos del ERP (fase CRM)
  origen?: string | null;
  responsableId?: string | null;
  valorEstimadoUf?: number | null;
  servicioInteres?: string | null;
  motivoDescarte?: string | null;
}
interface Contacto { id?: string; empresaId: string; nombre: string; correo: string; telefono: string | null; cargo: string | null }
interface Diag {
  id: string;
  empresaId: string | null;
  tokenHash: string;
  respuestas: Respuestas;
  resultado: Resultado;
  createdAt: string;
  informeEnviadoAt: string | null;
}

const g = globalThis as unknown as {
  __arqDemo?: {
    config: ConfigPuntaje;
    empresas: Empresa[];
    contactos: Contacto[];
    diags: Diag[];
    eventos: { tipo: TipoEvento; fecha: string }[];
    actividad: { empresaId: string; tipo: string; detalle: unknown; fecha: string }[];
  };
};
const db = (g.__arqDemo ??= { config: CONFIG_POR_DEFECTO, empresas: [], contactos: [], diags: [], eventos: [], actividad: [] });

/** Estado en memoria compartido con el ERP en modo demostración. */
export const demoDb = () => db;
export type EmpresaDemo = Empresa;

const aGuardado = (d: Diag): DiagnosticoGuardado => ({
  id: d.id,
  empresaId: d.empresaId,
  respuestas: d.respuestas,
  resultado: d.resultado,
  createdAt: d.createdAt,
  informeEnviadoAt: d.informeEnviadoAt,
});

function fila(e: Empresa): FilaProspecto {
  const c = db.contactos.find((x) => x.empresaId === e.id) ?? null;
  const d = db.diags.filter((x) => x.empresaId === e.id).at(-1);
  return {
    empresaId: e.id,
    empresa: e.nombre,
    rubro: e.rubro,
    tramoVentas: e.tramoVentas,
    tramoClientes: e.tramoClientes,
    sistema: e.sistema,
    estado: e.estado,
    calificado: e.calificado,
    contacto: c && { nombre: c.nombre, correo: c.correo, telefono: c.telefono, cargo: c.cargo },
    puntajeFinanciable: d?.resultado.puntajes.financiable ?? null,
    puntajeOperable: d?.resultado.puntajes.operable ?? null,
    diagnosticoId: d?.id ?? null,
    fecha: e.createdAt,
  };
}

export const almacenPublicoMemoria: AlmacenPublico = {
  async obtenerConfig() {
    return db.config;
  },
  async guardarDiagnostico(d) {
    const id = randomUUID();
    db.diags.push({ id, empresaId: null, tokenHash: d.tokenHash, respuestas: d.respuestas, resultado: d.resultado, createdAt: new Date().toISOString(), informeEnviadoAt: null });
    return id;
  },
  async obtenerDiagnosticoConToken(id, tokenHash) {
    const d = db.diags.find((x) => x.id === id && x.tokenHash === tokenHash);
    return d ? aGuardado(d) : null;
  },
  async capturarProspecto({ diagnosticoId, prospecto }) {
    const d = db.diags.find((x) => x.id === diagnosticoId)!;
    if (d.empresaId) return { empresaId: d.empresaId };
    // Igual que en Supabase: si el correo ya existe, el diagnóstico se suma a esa ficha.
    const existente = db.contactos.find((c) => c.correo.toLowerCase() === prospecto.correo.toLowerCase());
    if (existente) {
      d.empresaId = existente.empresaId;
      return { empresaId: existente.empresaId };
    }
    const empresa: Empresa = {
      id: randomUUID(),
      nombre: prospecto.empresa,
      rut: prospecto.rut || null,
      rubro: d.respuestas.rubro,
      tramoVentas: d.respuestas.ventas,
      tramoClientes: d.respuestas.clientes,
      sistema: d.respuestas.sistema ?? "",
      estado: "nuevo",
      calificado: d.resultado.calificado,
      notas: null,
      createdAt: new Date().toISOString(),
    };
    db.empresas.push(empresa);
    db.contactos.push({ empresaId: empresa.id, nombre: prospecto.nombre, correo: prospecto.correo.toLowerCase(), telefono: prospecto.telefono, cargo: prospecto.cargo || null });
    d.empresaId = empresa.id;
    return { empresaId: empresa.id };
  },
  async marcarInformeEnviado(id) {
    const d = db.diags.find((x) => x.id === id);
    if (d) d.informeEnviadoAt = new Date().toISOString();
  },
  async registrarEvento(tipo) {
    db.eventos.push({ tipo, fecha: new Date().toISOString() });
  },
  async correosAviso() {
    return [];
  },
};

export const almacenPanelMemoria: AlmacenPanel = {
  async listarProspectos() {
    return db.empresas.map(fila);
  },
  async detalleProspecto(empresaId) {
    const e = db.empresas.find((x) => x.id === empresaId);
    if (!e) return null;
    const detalle: DetalleProspecto = {
      ...fila(e),
      notas: e.notas,
      rut: e.rut,
      diagnosticos: db.diags.filter((d) => d.empresaId === e.id).map(aGuardado).reverse(),
      actividad: db.actividad
        .filter((a) => a.empresaId === e.id)
        .map((a) => ({ tipo: a.tipo, detalle: a.detalle, fecha: a.fecha, autor: "Demo" }))
        .reverse(),
    };
    return detalle;
  },
  async actualizarProspecto(empresaId, cambios) {
    const e = db.empresas.find((x) => x.id === empresaId);
    if (!e) return;
    if (cambios.estado && cambios.estado !== e.estado) {
      db.actividad.push({ empresaId, tipo: "estado", detalle: { de: e.estado, a: cambios.estado }, fecha: new Date().toISOString() });
      e.estado = cambios.estado;
    }
    if (cambios.notas !== undefined) e.notas = cambios.notas;
  },
  async metricas(dias) {
    const desde = new Date(Date.now() - dias * 864e5).toISOString();
    const ev = db.eventos.filter((x) => x.fecha >= desde);
    const n = (t: TipoEvento) => ev.filter((x) => x.tipo === t).length;
    return {
      desde,
      visitas: n("visita"),
      inicios: n("inicio"),
      completados: n("completado"),
      informes: n("informe_enviado"),
      reuniones: db.empresas.filter((e) => ["reunion", "propuesta", "cliente"].includes(e.estado) && e.createdAt >= desde).length,
    };
  },
  async obtenerConfig() {
    return db.config;
  },
  async guardarConfig(config) {
    db.config = config;
  },
  async esAdmin() {
    return true;
  },
};
