/**
 * Lo que se le puede activar a un cliente. Los identificadores y nombres deben coincidir con la tabla
 * srv_catalogo (una prueba lo verifica): para agregar un servicio, súmalo aquí y en una migración.
 */
export const CATALOGO = [
  {
    id: "mapa",
    nombre: "Mapa de dependencias",
    descripcion: "De qué personas, proveedores y clientes depende tu empresa, y cuáles no tienen reemplazo a tiempo.",
    /** Personas del cliente entran a este servicio dentro de la plataforma, cada una con su rol. */
    conAcceso: true,
    /** Sin cuota: su fin es que el cliente conozca y contrate los servicios de `invitaA`. */
    gratis: true,
    invitaA: ["valorizacion", "tablero"],
  },
  {
    id: "solvencia",
    nombre: "Índice de solvencia",
    descripcion: "Un puntaje de 0 a 100 con ocho cifras de tu balance, sus alertas y cómo cambia de un cierre a otro.",
    conAcceso: true,
    gratis: true,
    invitaA: ["tablero", "valorizacion"],
  },
  {
    id: "capital",
    nombre: "Negociación de capital",
    descripcion: "Cuánto te cuesta aceptar más tasa en un crédito, o entregar más participación a un inversionista.",
    conAcceso: true,
    gratis: true,
    invitaA: ["valorizacion", "sala"],
  },
  {
    id: "tablero",
    nombre: "Tablero de Margen y Caja",
    descripcion: "Margen por cliente y producto, cartera por cobrar y caja proyectada a 13 semanas.",
    conAcceso: true,
    gratis: false,
    invitaA: [],
  },
  {
    id: "sala",
    nombre: "Sala de inversionistas",
    descripcion: "La evidencia de tu ronda de capital, ordenada y compartida con inversionistas bajo confidencialidad.",
    conAcceso: true,
    gratis: false,
    invitaA: [],
  },
  {
    id: "valorizacion",
    nombre: "Valorización y Hoja de Ruta",
    descripcion: "Cuánto vale tu empresa, con respaldo, y qué hacer para que valga más.",
    conAcceso: false,
    gratis: false,
    invitaA: [],
  },
  {
    id: "ley_21719",
    nombre: "Ley 21.719 con DPOnet 360",
    descripcion: "Cumplimiento de la ley de protección de datos personales.",
    conAcceso: false,
    gratis: false,
    invitaA: [],
  },
] as const;

export type ServicioId = (typeof CATALOGO)[number]["id"];
export type Servicio = (typeof CATALOGO)[number];
export const IDS_SERVICIO = CATALOGO.map((s) => s.id) as [ServicioId, ...ServicioId[]];
/** Servicios pagados que se ofrecen junto a los resultados de una aplicación gratuita. */
export const serviciosInvitados = (id: ServicioId): Servicio[] =>
  (servicioPorId(id)!.invitaA as readonly string[]).map((x) => servicioPorId(x)!);
export const SERVICIOS_CON_ACCESO = CATALOGO.filter((s) => s.conAcceso);
export const IDS_CON_ACCESO = SERVICIOS_CON_ACCESO.map((s) => s.id) as [ServicioId, ...ServicioId[]];
export const servicioPorId = (id: string): Servicio | undefined => CATALOGO.find((s) => s.id === id);

export const ESTADOS_SERVICIO = ["activo", "pausado", "terminado"] as const;
export type EstadoServicio = (typeof ESTADOS_SERVICIO)[number];
export const NOMBRE_ESTADO_SERVICIO: Record<EstadoServicio, string> = { activo: "Activo", pausado: "Pausado", terminado: "Terminado" };

export const ROLES_ACCESO = ["dueno", "editor", "lector"] as const;
export type RolAcceso = (typeof ROLES_ACCESO)[number];
export const NOMBRE_ROL: Record<RolAcceso, string> = { dueno: "Dueño o gerente", editor: "Editor", lector: "Lector" };

/** Página del servicio para una empresa (null: vive fuera de la plataforma o no tiene página). */
export function rutaServicio(id: string, empresaId: string): string | null {
  if (id === "mapa") return `/cliente/mapa/${empresaId}`;
  if (id === "solvencia") return `/cliente/solvencia/${empresaId}`;
  if (id === "capital") return `/cliente/capital/${empresaId}`;
  if (id === "tablero") return `/tablero/${empresaId}`;
  if (id === "sala") return "/sala";
  return null;
}

/** "1 dic 2026", para la fecha AAAA-MM-DD de inicio. */
export const fechaInicio = (aaaammdd: string) =>
  new Date(`${aaaammdd}T12:00:00Z`).toLocaleDateString("es-CL", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });

/** "2,5 UF": las cuotas suelen tener decimales. */
export const formatoCuota = (uf: number) => `${uf.toLocaleString("es-CL", { maximumFractionDigits: 2 })} UF`;
