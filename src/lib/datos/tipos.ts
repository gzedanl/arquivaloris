import type { ConfigPuntaje, Respuestas, Resultado } from "@/lib/diagnostico/puntaje";

export const ESTADOS_COMERCIALES = ["nuevo", "contactado", "reunion", "propuesta", "cliente", "descartado"] as const;
export type EstadoComercial = (typeof ESTADOS_COMERCIALES)[number];

export const NOMBRE_ESTADO: Record<EstadoComercial, string> = {
  nuevo: "Nuevo",
  contactado: "Contactado",
  reunion: "Reunión",
  propuesta: "Propuesta",
  cliente: "Cliente",
  descartado: "Descartado",
};

export type TipoEvento = "visita" | "inicio" | "completado" | "informe_enviado";

export interface DatosProspecto {
  nombre: string;
  correo: string;
  telefono: string;
  cargo?: string;
  empresa: string;
  rut?: string;
}

export interface DiagnosticoGuardado {
  id: string;
  empresaId: string | null;
  respuestas: Respuestas;
  resultado: Resultado;
  createdAt: string;
  informeEnviadoAt: string | null;
}

export interface FilaProspecto {
  empresaId: string;
  empresa: string;
  rubro: string | null;
  tramoVentas: string | null;
  tramoClientes: string | null;
  sistema: string | null;
  estado: EstadoComercial;
  calificado: boolean;
  contacto: { nombre: string; correo: string; telefono: string | null; cargo: string | null } | null;
  puntajeFinanciable: number | null;
  puntajeOperable: number | null;
  diagnosticoId: string | null;
  fecha: string;
}

export interface DetalleProspecto extends FilaProspecto {
  notas: string | null;
  rut: string | null;
  diagnosticos: DiagnosticoGuardado[];
  actividad: { tipo: string; detalle: unknown; fecha: string; autor: string | null }[];
}

export interface Metricas {
  desde: string;
  visitas: number;
  inicios: number;
  completados: number;
  informes: number;
  reuniones: number;
}

/** Operaciones del sitio público. Corren en el servidor con privilegios de servicio. */
export interface AlmacenPublico {
  obtenerConfig(): Promise<ConfigPuntaje>;
  guardarDiagnostico(d: {
    respuestas: Respuestas;
    resultado: Resultado;
    config: ConfigPuntaje;
    versionPreguntas: string;
    tokenHash: string;
    origen: string | null;
  }): Promise<string>;
  /** Devuelve el diagnóstico solo si el hash del token coincide. */
  obtenerDiagnosticoConToken(id: string, tokenHash: string): Promise<DiagnosticoGuardado | null>;
  capturarProspecto(d: {
    diagnosticoId: string;
    prospecto: DatosProspecto;
    consentimientoVersion: string;
  }): Promise<{ empresaId: string }>;
  marcarInformeEnviado(diagnosticoId: string): Promise<void>;
  registrarEvento(tipo: TipoEvento, d?: { sesion?: string; diagnosticoId?: string; origen?: string | null }): Promise<void>;
  correosAviso(): Promise<string[]>;
}

/** Operaciones del panel. Corren con la sesión del usuario, así que las políticas de acceso aplican. */
export interface AlmacenPanel {
  listarProspectos(): Promise<FilaProspecto[]>;
  detalleProspecto(empresaId: string): Promise<DetalleProspecto | null>;
  actualizarProspecto(empresaId: string, cambios: { estado?: EstadoComercial; notas?: string }): Promise<void>;
  metricas(dias: number): Promise<Metricas>;
  obtenerConfig(): Promise<ConfigPuntaje>;
  guardarConfig(config: ConfigPuntaje): Promise<void>;
  esAdmin(): Promise<boolean>;
}
