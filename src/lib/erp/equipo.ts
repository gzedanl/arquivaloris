/** Equipo de la consultora (pantalla /erp/equipo). Sin "server-only": lo usan también los componentes del navegador. */
export const ROLES_EQUIPO = ["admin", "consultor"] as const;
export type RolEquipo = (typeof ROLES_EQUIPO)[number];
export const NOMBRE_ROL: Record<RolEquipo, string> = { admin: "Administrador", consultor: "Consultor" };

export interface IntegranteEquipo {
  userId: string;
  nombre: string;
  correo: string;
  rol: RolEquipo;
  recibeAvisos: boolean;
  activo: boolean;
}

export interface CambiosIntegrante {
  rol?: RolEquipo;
  recibeAvisos?: boolean;
  activo?: boolean;
}

