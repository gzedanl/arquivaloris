"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { exigirEquipo } from "@/lib/auth";
import { almacenEquipo } from "@/lib/erp/datos";
import { ROLES_EQUIPO, type CambiosIntegrante } from "@/lib/erp/equipo";
import type { Resultado } from "../_componentes/FormResultado";

const invitacion = z.object({
  nombre: z.string().trim().min(2, "Escribe el nombre.").max(120),
  correo: z.email("Correo inválido.").max(200).transform((s) => s.toLowerCase()),
  rol: z.enum(ROLES_EQUIPO),
});

async function exigirAdmin() {
  const yo = await exigirEquipo();
  if (yo.rol !== "admin") throw new Error("Solo un administrador puede cambiar el equipo.");
  return yo;
}

export async function invitarIntegrante(_prev: Resultado | null, form: FormData): Promise<Resultado> {
  try {
    await exigirAdmin();
    const d = invitacion.safeParse({ nombre: form.get("nombre"), correo: form.get("correo"), rol: form.get("rol") });
    if (!d.success) return { ok: false, mensaje: d.error.issues[0]?.message ?? "Revisa los datos." };
    const r = await almacenEquipo().invitar(d.data);
    refresh();
    return { ok: true, mensaje: r.mensaje };
  } catch (e) {
    return { ok: false, mensaje: e instanceof Error ? e.message : "No se pudo invitar." };
  }
}

const cambios = z
  .object({ rol: z.enum(ROLES_EQUIPO), recibeAvisos: z.boolean(), activo: z.boolean() })
  .partial()
  .strict();

export async function cambiarIntegrante(userId: string, c: CambiosIntegrante): Promise<Resultado> {
  try {
    await exigirAdmin();
    const id = z.union([z.uuid(), z.string().min(1).max(64)]).parse(userId);
    await almacenEquipo().actualizar(id, cambios.parse(c));
    refresh();
    return { ok: true, mensaje: "Guardado." };
  } catch (e) {
    return { ok: false, mensaje: e instanceof Error ? e.message : "No se pudo guardar." };
  }
}
