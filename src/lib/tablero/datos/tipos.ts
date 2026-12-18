import type { Perfil } from "../perfiles";
import type { Supuestos } from "../supuestos";
import type { Carga, Compromiso, DatosTablero, Indicadores, LineaBase, Metas, TipoCarga } from "../tipos";

export interface FichaTablero {
  empresaId: string;
  nombre: string;
  rubro: string | null;
  esEjemplo: boolean;
  /** Distribuidora (por defecto) o medio de comunicación. */
  perfil: Perfil;
  supuestos: Supuestos;
  /** Mapeo de columnas por tipo de carga: campo → nombre del encabezado. */
  mapeos: Partial<Record<TipoCarga, Record<string, string>>>;
  correosAlerta: string[];
}

export interface Miembro {
  userId: string;
  correo: string;
  rol: "dueno" | "editor" | "lector";
}

export interface EntradaRegistro {
  accion: string;
  detalle: Record<string, unknown> | null;
  fecha: string;
  autor: string | null;
}

/**
 * Acceso a los datos del tablero. En Supabase corre con la sesión del usuario, así que las
 * políticas de acceso de la base de datos filtran por empresa aunque el código fallara.
 */
export interface AlmacenTablero {
  listarTableros(): Promise<{ empresaId: string; nombre: string; rubro: string | null; esEjemplo: boolean; perfil: Perfil }[]>;
  ficha(empresaId: string): Promise<FichaTablero | null>;
  datos(empresaId: string): Promise<DatosTablero>;
  lineaBase(empresaId: string): Promise<{ lineaBase: LineaBase | null; metas: Metas }>;
  cargas(empresaId: string): Promise<Carga[]>;
  registro(empresaId: string): Promise<EntradaRegistro[]>;

  guardarSupuestos(empresaId: string, s: Supuestos): Promise<void>;
  guardarCorreosAlerta(empresaId: string, correos: string[]): Promise<void>;
  guardarMapeo(empresaId: string, tipo: TipoCarga, mapeo: Record<string, string>): Promise<void>;
  crearCarga(empresaId: string, tipo: TipoCarga, archivo: string): Promise<string>;
  agregarFilas(empresaId: string, cargaId: string, tipo: TipoCarga, filas: unknown[]): Promise<void>;
  confirmarCarga(empresaId: string, cargaId: string): Promise<number>;
  borrarCarga(empresaId: string, cargaId: string): Promise<void>;

  fijarLineaBase(empresaId: string, periodo: string, indicadores: Indicadores): Promise<void>;
  guardarMetas(empresaId: string, metas: Metas): Promise<void>;

  agregarCompromiso(empresaId: string, c: Pick<Compromiso, "clienteCodigo" | "clienteNombre" | "monto" | "fecha" | "nota">): Promise<void>;
  marcarCompromiso(empresaId: string, id: string, cumplido: boolean | null): Promise<void>;

  // Solo el equipo de la consultora
  empresasSinTablero(): Promise<{ id: string; nombre: string; estado: string }[]>;
  activarTablero(empresaId: string, perfil?: Perfil): Promise<void>;
  cambiarPerfil(empresaId: string, perfil: Perfil): Promise<void>;
  crearEjemplo(perfil?: Perfil): Promise<string>;
  miembros(empresaId: string): Promise<Miembro[]>;
  darAcceso(empresaId: string, correo: string, rol: Miembro["rol"]): Promise<"invitado" | "agregado">;
  quitarAcceso(empresaId: string, userId: string): Promise<void>;
}
