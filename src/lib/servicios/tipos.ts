import type { EstadoServicio, RolAcceso, ServicioId } from "./catalogo";

export interface ServicioEmpresa {
  empresaId: string;
  servicio: ServicioId;
  estado: EstadoServicio;
  /** AAAA-MM-DD */
  inicio: string;
  cuotaUf: number | null;
  enlace: string | null;
}

export type DatosServicio = Pick<ServicioEmpresa, "estado" | "inicio" | "cuotaUf" | "enlace">;

export interface SolicitudServicio {
  id: string;
  empresaId: string;
  servicio: ServicioId;
  /** ISO */
  fecha: string;
}

export interface PersonaCliente {
  userId: string;
  correo: string;
  accesos: Partial<Record<ServicioId, RolAcceso>>;
}

export interface EmpresaPortada {
  empresaId: string;
  nombre: string;
  /** Servicios activos de la empresa; rol null si esta persona no tiene acceso. */
  servicios: { servicio: ServicioId; rol: RolAcceso | null; enlace: string | null }[];
  /** Servicios pedidos y aún sin atender. */
  solicitados: ServicioId[];
}

/** Corre con la sesión de quien navega: las políticas de acceso de la base aplican. */
export interface AlmacenServicios {
  // Equipo
  listar(empresaId?: string): Promise<ServicioEmpresa[]>;
  guardar(empresaId: string, servicio: ServicioId, d: DatosServicio): Promise<void>;
  solicitudes(empresaId?: string): Promise<SolicitudServicio[]>;
  descartarSolicitud(id: string): Promise<void>;
  personas(empresaId: string): Promise<PersonaCliente[]>;
  /** Crea la cuenta si no existe, da los accesos y envía el enlace de ingreso. Devuelve el mensaje para el equipo. */
  invitar(p: { empresaId: string; empresa: string; correo: string; nombre: string; rol: RolAcceso; servicios: ServicioId[] }): Promise<string>;
  /** rol null quita el acceso. */
  cambiarAcceso(empresaId: string, userId: string, servicio: ServicioId, rol: RolAcceso | null): Promise<void>;
  // Cliente
  portada(): Promise<EmpresaPortada[]>;
  /** false si ya estaba pedido. */
  solicitar(empresaId: string, servicio: ServicioId): Promise<boolean>;
  rol(empresaId: string, servicio: ServicioId): Promise<RolAcceso | null>;
}
