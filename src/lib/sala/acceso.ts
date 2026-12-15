import "server-only";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";
import { supabaseConfigurado } from "@/lib/entorno";
import { clienteUsuario } from "@/lib/supabase/clientes";
import type { Instrumento, TipoSala } from "./plantilla";

/**
 * Quién mira la sala y con qué rol. Es la primera barrera (decide qué pantallas se muestran); la que
 * protege los datos son las políticas de acceso de la base de datos, que se aplican igual porque todas
 * las lecturas usan la sesión del usuario.
 */
export type RolSala = "equipo" | "dueno" | "editor" | "lector" | "inversionista";

export interface Usuario {
  id: string;
  correo: string;
}

export interface SalaInterna {
  id: string;
  empresaId: string;
  empresa: string;
  nombre: string;
  estado: "preparacion" | "abierta" | "cerrada";
  moneda: "CLP" | "UF" | "USD";
  metaMonto: number | null;
  feeExitoPct: number;
  feeMinimo: number | null;
  umbralApertura: number;
  ndaVersion: string;
  tipo: TipoSala;
  terminos: TerminosRonda;
}

/** Términos del instrumento de la ronda: los ve también el inversionista habilitado. */
export interface TerminosRonda {
  instrumento: Instrumento | null;
  valorizacionPre: number | null;
  tope: number | null;
  descuentoPct: number | null;
  ticketMinimo: number | null;
}

const numONulo = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export function terminosDeFila(f: Record<string, unknown>): TerminosRonda {
  return {
    instrumento: (f.instrumento as Instrumento | null) ?? null,
    valorizacionPre: numONulo(f.valorizacion_pre),
    tope: numONulo(f.tope_valorizacion),
    descuentoPct: numONulo(f.descuento_pct),
    ticketMinimo: numONulo(f.ticket_minimo),
  };
}

export interface AccesoInversionista {
  inversionistaId: string;
  nombre: string;
  puedeDescargar: boolean;
  ndaAceptado: boolean;
  ndaVersionVigente: string;
  sala: string;
  empresa: string;
}

export type ContextoSala =
  | { usuario: Usuario; rol: Exclude<RolSala, "inversionista">; sala: SalaInterna }
  | { usuario: Usuario; rol: "inversionista"; acceso: AccesoInversionista; salaId: string };

export const puedeEditar = (rol: RolSala) => rol === "equipo" || rol === "dueno" || rol === "editor";
export const veRonda = (rol: RolSala) => rol === "equipo" || rol === "dueno";

export class SinSupabase extends Error {}

/** Exige sesión. Sin sesión, lleva al ingreso de la sala. */
export async function exigirUsuario(): Promise<Usuario> {
  await connection();
  if (!supabaseConfigurado) throw new SinSupabase("La sala de inversionistas necesita Supabase configurado.");
  const sb = await clienteUsuario();
  const { data } = await sb.auth.getClaims();
  const id = data?.claims.sub;
  if (!id) redirect("/sala/ingresar");
  return { id, correo: String(data.claims.email ?? "") };
}

/** La tabla equipo solo la ve el propio equipo: si la fila aparece, es del equipo. */
export async function esEquipo(usuarioId: string): Promise<boolean> {
  const sb = await clienteUsuario();
  const { data } = await sb.from("equipo").select("user_id").eq("user_id", usuarioId).maybeSingle();
  return Boolean(data);
}

/** Resuelve el contexto de una sala o responde 404 si el usuario no tiene relación con ella. */
export async function contextoSala(salaIdCrudo: string): Promise<ContextoSala> {
  const usuario = await exigirUsuario();
  const salaId = z.uuid().safeParse(salaIdCrudo);
  if (!salaId.success) notFound();
  const sb = await clienteUsuario();

  const { data: s } = await sb
    .from("salas")
    .select(
      "id, empresa_id, nombre, estado, moneda, meta_monto, fee_exito_pct, fee_minimo, umbral_apertura, nda_version, tipo, instrumento, valorizacion_pre, tope_valorizacion, descuento_pct, ticket_minimo, empresas(nombre)",
    )
    .eq("id", salaId.data)
    .maybeSingle();

  if (s) {
    let rol: Exclude<RolSala, "inversionista"> | null = (await esEquipo(usuario.id)) ? "equipo" : null;
    if (!rol) {
      const { data: m } = await sb
        .from("miembros_empresa")
        .select("rol")
        .eq("empresa_id", s.empresa_id)
        .eq("user_id", usuario.id)
        .maybeSingle();
      rol = (m?.rol as "dueno" | "editor" | "lector" | undefined) ?? null;
    }
    if (rol) {
      return {
        usuario,
        rol,
        sala: {
          id: s.id,
          empresaId: s.empresa_id,
          empresa: (s.empresas as unknown as { nombre: string } | null)?.nombre ?? "",
          nombre: s.nombre,
          estado: s.estado,
          moneda: s.moneda,
          metaMonto: s.meta_monto === null ? null : Number(s.meta_monto),
          feeExitoPct: Number(s.fee_exito_pct),
          feeMinimo: numONulo(s.fee_minimo),
          umbralApertura: s.umbral_apertura,
          ndaVersion: s.nda_version,
          tipo: s.tipo as TipoSala,
          terminos: terminosDeFila(s),
        },
      };
    }
  }

  const { data: acc } = await sb.rpc("sala_mi_acceso", { p_sala: salaId.data });
  const a = (acc as Record<string, unknown>[] | null)?.[0];
  if (!a) notFound();
  return {
    usuario,
    rol: "inversionista",
    salaId: salaId.data,
    acceso: {
      inversionistaId: String(a.inversionista_id),
      nombre: String(a.nombre),
      puedeDescargar: Boolean(a.puede_descargar),
      ndaAceptado: Boolean(a.nda_aceptado),
      ndaVersionVigente: String(a.nda_version_vigente),
      sala: String(a.sala_nombre),
      empresa: String(a.empresa_nombre),
    },
  };
}

/** Para pantallas internas: corta a los inversionistas y, si se pide, a quien no tenga el rol. */
export async function contextoInterno(salaId: string, permitir?: (rol: RolSala) => boolean) {
  const ctx = await contextoSala(salaId);
  if (ctx.rol === "inversionista") redirect(`/sala/${ctx.salaId}/inversionista`);
  if (permitir && !permitir(ctx.rol)) notFound();
  return ctx;
}
