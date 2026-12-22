import type { EstadoComercial } from "@/lib/datos/tipos";
import type { ConfigCalculadora } from "./calculadora";
import type { ConfigReparto } from "./reparto";
import type { ConfigCotizador, EstadoPropuesta, ItemPropuesta } from "./propuestas";
import type { Acuerdo, DatosItem, Item, LineaLiquidacion, Pago } from "./liquidaciones";
import type { CobroNuevo, EstadoCobro, Moneda, OrigenCobro } from "./cobranza";

export const TIPOS_TAREA = ["seguimiento", "llamada", "correo", "reunion", "otro"] as const;
export type TipoTarea = (typeof TIPOS_TAREA)[number];
export const NOMBRE_TIPO_TAREA: Record<TipoTarea, string> = {
  seguimiento: "Seguimiento",
  llamada: "Llamada",
  correo: "Correo",
  reunion: "Reunión",
  otro: "Otro",
};

/** Interacciones que el equipo registra a mano en la ficha (quedan en actividad_empresa). */
export const TIPOS_INTERACCION = ["nota", "llamada", "correo", "reunion"] as const;
export type TipoInteraccion = (typeof TIPOS_INTERACCION)[number];
export const NOMBRE_INTERACCION: Record<TipoInteraccion, string> = {
  nota: "Nota",
  llamada: "Llamada",
  correo: "Correo",
  reunion: "Reunión",
};

export const ESTADOS_CITA = ["agendada", "realizada", "cancelada"] as const;
export type EstadoCita = (typeof ESTADOS_CITA)[number];

/** Servicios de Arquivaloris que se pueden marcar como interés del prospecto. */
export const SERVICIOS = [
  { id: "margen_caja", nombre: "Tablero de Margen y Caja" },
  { id: "valorizacion", nombre: "Valorización Defendible y Hoja de Ruta" },
  { id: "sala", nombre: "Sala de inversionistas (levantamiento)" },
  { id: "ley_21719", nombre: "Ley 21.719 con DPOnet 360" },
  { id: "otro", nombre: "Otro" },
] as const;
export const nombreServicio = (id: string | null) => SERVICIOS.find((s) => s.id === id)?.nombre ?? null;

export interface Persona {
  id: string;
  nombre: string;
}

export interface Tarea {
  id: string;
  empresaId: string | null;
  empresa: string | null;
  titulo: string;
  detalle: string | null;
  tipo: TipoTarea;
  /** AAAA-MM-DD */
  vence: string;
  asignado: Persona | null;
  hechaAt: string | null;
}

export interface Cita {
  id: string;
  empresaId: string | null;
  empresa: string | null;
  titulo: string;
  inicio: string;
  duracionMin: number;
  lugar: string | null;
  notas: string | null;
  estado: EstadoCita;
  resultado: string | null;
}

export interface Contacto {
  id: string;
  nombre: string;
  correo: string;
  telefono: string | null;
  cargo: string | null;
}

export interface FilaPipeline {
  empresaId: string;
  nombre: string;
  rubro: string | null;
  estado: EstadoComercial;
  calificado: boolean;
  origen: string | null;
  responsable: Persona | null;
  valorEstimadoUf: number | null;
  servicioInteres: string | null;
  contacto: string | null;
  /** Menor puntaje del último diagnóstico (Financiable u Operable), si hizo uno. */
  puntajeMenor: number | null;
  creadaAt: string;
}

export interface Actividad {
  tipo: string;
  detalle: unknown;
  fecha: string;
  autor: string | null;
}

export interface FichaErp extends FilaPipeline {
  rut: string | null;
  notas: string | null;
  motivoDescarte: string | null;
  contactos: Contacto[];
  actividad: Actividad[];
  tareas: Tarea[];
  citas: Cita[];
  tieneDiagnostico: boolean;
  tieneTablero: boolean;
  salas: { id: string; nombre: string; estado: string }[];
}

export interface CambiosEmpresa {
  nombre?: string;
  rut?: string | null;
  rubro?: string | null;
  origen?: string | null;
  responsableId?: string | null;
  valorEstimadoUf?: number | null;
  servicioInteres?: string | null;
  motivoDescarte?: string | null;
}

export interface NuevaEmpresa {
  nombre: string;
  rut: string | null;
  rubro: string | null;
  origen: string | null;
  responsableId: string | null;
  valorEstimadoUf: number | null;
  servicioInteres: string | null;
  contacto: { nombre: string; correo: string; telefono: string | null; cargo: string | null } | null;
}

export interface NuevaTarea {
  empresaId: string | null;
  titulo: string;
  detalle: string | null;
  tipo: TipoTarea;
  vence: string;
  asignadoId: string | null;
}

export interface NuevaCita {
  empresaId: string | null;
  titulo: string;
  inicio: string;
  duracionMin: number;
  lugar: string | null;
  notas: string | null;
}

/** Operaciones del ERP. Corren con la sesión del usuario: las políticas de acceso aplican. */
export interface AlmacenErp {
  equipo(): Promise<Persona[]>;
  pipeline(): Promise<FilaPipeline[]>;
  ficha(empresaId: string): Promise<FichaErp | null>;
  crearEmpresa(d: NuevaEmpresa, autorId: string): Promise<string>;
  actualizarEmpresa(empresaId: string, cambios: CambiosEmpresa): Promise<void>;
  guardarContacto(empresaId: string, c: Omit<Contacto, "id"> & { id?: string }): Promise<void>;
  borrarContacto(contactoId: string): Promise<void>;
  registrarInteraccion(empresaId: string, tipo: TipoInteraccion, texto: string, autorId: string): Promise<void>;
  tareas(filtro: { empresaId?: string; pendientes?: boolean }): Promise<Tarea[]>;
  crearTarea(t: NuevaTarea): Promise<void>;
  marcarTarea(tareaId: string, hecha: boolean): Promise<void>;
  borrarTarea(tareaId: string): Promise<void>;
  citas(filtro: { empresaId?: string; desde?: string; hasta?: string }): Promise<Cita[]>;
  crearCita(c: NuevaCita): Promise<void>;
  cerrarCita(citaId: string, estado: EstadoCita, resultado: string | null): Promise<void>;
  borrarCita(citaId: string): Promise<void>;
}

// ---------------------------------------------------------------------------
// Propuestas (fase 2)
// ---------------------------------------------------------------------------

export interface Propuesta {
  id: string;
  numero: number;
  empresaId: string;
  empresa: string;
  contactoId: string | null;
  contacto: { nombre: string; correo: string } | null;
  titulo: string;
  servicio: string | null;
  estado: EstadoPropuesta;
  alcance: string | null;
  condiciones: string | null;
  validaHasta: string | null;
  cotizador: unknown;
  items: ItemPropuesta[];
  enviadaAt: string | null;
  vistaAt: string | null;
  respondidaAt: string | null;
  aceptada: { nombre: string; rut: string; cargo: string | null } | null;
  motivoRechazo: string | null;
  createdAt: string;
}

export interface DatosPropuesta {
  empresaId: string;
  contactoId: string | null;
  titulo: string;
  servicio: string | null;
  alcance: string | null;
  condiciones: string | null;
  validaHasta: string | null;
  cotizador: unknown;
  items: ItemPropuesta[];
}

/** Operaciones del equipo sobre propuestas (sesión del usuario, con políticas de acceso). */
export interface AlmacenPropuestas {
  config(): Promise<ConfigCotizador>;
  guardarConfig(c: ConfigCotizador, autorId: string): Promise<void>;
  /** Calculadora de precios por producto: tarifas del proveedor y márgenes. Se guarda junto a los parámetros del cotizador. */
  calculadora(): Promise<ConfigCalculadora>;
  guardarCalculadora(c: ConfigCalculadora, autorId: string): Promise<void>;
  /** Reparto de ingresos: modelo, participantes y asignación por encargo. Se guarda en el mismo JSON. */
  reparto(): Promise<ConfigReparto>;
  guardarReparto(c: ConfigReparto, autorId: string): Promise<void>;
  listar(filtro: { empresaId?: string }): Promise<Propuesta[]>;
  obtener(id: string): Promise<Propuesta | null>;
  crear(d: DatosPropuesta): Promise<string>;
  guardar(id: string, d: Omit<DatosPropuesta, "empresaId">): Promise<void>;
  marcarEnviada(id: string, tokenHash: string, validaHasta: string): Promise<void>;
  volverABorrador(id: string): Promise<void>;
  registrarRespuesta(id: string, acepta: boolean, motivo: string | null): Promise<void>;
  borrar(id: string): Promise<void>;
}

/** Enlace público de la propuesta: corre en el servidor con privilegios de servicio, tras verificar el token. */
export interface AlmacenPropuestaPublica {
  obtener(id: string, tokenHash: string): Promise<Propuesta | null>;
  responder(d: {
    id: string;
    tokenHash: string;
    acepta: boolean;
    nombre: string;
    rut: string;
    cargo: string | null;
    motivo: string | null;
    ip: string | null;
  }): Promise<string>;
}

// ---------------------------------------------------------------------------
// Encargos y cobranza (fase 3)
// ---------------------------------------------------------------------------

export type EstadoEncargo = "activo" | "pausado" | "terminado";

export interface Cobro {
  id: string;
  encargoId: string;
  encargo: string;
  empresaId: string;
  empresa: string;
  concepto: string;
  origen: OrigenCobro;
  moneda: Moneda;
  monto: number;
  vence: string;
  estado: EstadoCobro;
  folioSii: string | null;
  facturadoEl: string | null;
  pagadoEl: string | null;
  baseExito: number | null;
  pctExito: number | null;
  /** Ítem de cobro: su pago se registra en el encargo, con reparto. */
  itemId: string | null;
}

export interface Hito {
  id: string;
  nombre: string;
  fecha: string | null;
  hechoAt: string | null;
}

export interface RegistroHoras {
  id: string;
  persona: Persona;
  fecha: string;
  horas: number;
  descripcion: string | null;
}

export interface Encargo {
  id: string;
  empresaId: string;
  empresa: string;
  propuestaId: string | null;
  salaId: string | null;
  nombre: string;
  servicio: string | null;
  estado: EstadoEncargo;
  inicio: string;
  fin: string | null;
  responsable: Persona | null;
  horasPresupuestadas: number | null;
  feeExitoPct: number | null;
  notas: string | null;
  horasRegistradas: number;
}

export interface DetalleEncargo extends Encargo {
  hitos: Hito[];
  horas: RegistroHoras[];
  cobros: Cobro[];
  /** Ronda de la sala vinculada: lo cerrado (etapa "cierre") y su moneda. */
  ronda: { salaNombre: string; moneda: Moneda; cerrado: number; comprometido: number } | null;
}

export interface NuevoEncargo {
  empresaId: string;
  propuestaId: string | null;
  salaId: string | null;
  nombre: string;
  servicio: string | null;
  inicio: string;
  responsableId: string | null;
  horasPresupuestadas: number | null;
  feeExitoPct: number | null;
  /** Ítems de cobro, cada uno con los cobros que quedan agendados. */
  items: { datos: DatosItem; cobros: CobroNuevo[] }[];
  hitos: string[];
}

export interface AlmacenEncargos {
  listar(filtro: { empresaId?: string }): Promise<Encargo[]>;
  obtener(id: string): Promise<DetalleEncargo | null>;
  porPropuesta(propuestaId: string): Promise<string | null>;
  crear(e: NuevoEncargo): Promise<string>;
  actualizar(id: string, c: { estado?: EstadoEncargo; salaId?: string | null; responsableId?: string | null; horasPresupuestadas?: number | null; fin?: string | null; notas?: string | null }): Promise<void>;
  agregarHito(encargoId: string, nombre: string, fecha: string | null): Promise<void>;
  marcarHito(hitoId: string, hecho: boolean): Promise<void>;
  borrarHito(hitoId: string): Promise<void>;
  registrarHoras(encargoId: string, r: { fecha: string; horas: number; descripcion: string | null }): Promise<void>;
  borrarHoras(id: string): Promise<void>;
  cobros(filtro: { encargoId?: string; abiertos?: boolean }): Promise<Cobro[]>;
  crearCobro(encargoId: string, c: CobroNuevo & { baseExito?: number | null; pctExito?: number | null; itemId?: string | null }): Promise<void>;
  facturarCobro(id: string, folio: string, fecha: string): Promise<void>;
  pagarCobro(id: string, fecha: string): Promise<void>;
  anularCobro(id: string): Promise<void>;
  borrarCobro(id: string): Promise<void>;
  /** Salas de la empresa, para vincular la ronda del fee de éxito. */
  salasDeEmpresa(empresaId: string): Promise<{ id: string; nombre: string }[]>;
}

// ---------------------------------------------------------------------------
// Liquidaciones: equipo, ítems de cobro y pagos de cada encargo
// ---------------------------------------------------------------------------

export interface NuevoPago {
  itemId: string;
  /** Cobro agendado que se paga; null crea uno ya pagado en Cobranza. */
  cobroId: string | null;
  fecha: string;
  /** En éxito, lo levantado; en los demás, lo pagado en la moneda del ítem. */
  monto: number;
  ufValor: number | null;
  neto: number;
  descuento: number;
  nota: string | null;
  reparto: (LineaLiquidacion & { beneficiario: string | null })[];
}

/** Solo administradores (los ítems los ve todo el equipo). */
export interface AlmacenLiquidaciones {
  acuerdos(filtro: { encargoId?: string }): Promise<(Acuerdo & { encargoId: string })[]>;
  items(filtro: { encargoId?: string }): Promise<Item[]>;
  /** Con su reparto, del más reciente al más antiguo. */
  pagos(filtro: { encargoId?: string }): Promise<Pago[]>;
  guardarAcuerdo(encargoId: string, a: Acuerdo): Promise<void>;
  crearItem(encargoId: string, d: DatosItem): Promise<void>;
  actualizarItem(id: string, d: DatosItem): Promise<void>;
  activarItem(id: string, activo: boolean): Promise<void>;
  borrarItem(id: string): Promise<void>;
  registrarPago(p: NuevoPago): Promise<void>;
  eliminarPago(id: string): Promise<void>;
  pagarLiquidacion(id: string, fecha: string): Promise<void>;
  deshacerLiquidacion(id: string): Promise<void>;
}
