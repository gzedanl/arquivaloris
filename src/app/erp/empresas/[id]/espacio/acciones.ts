"use server";

import { refresh } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { exigirEquipo } from "@/lib/auth";
import { EJES } from "@/lib/espacio/ejes";
import { almacenEspacio } from "@/lib/espacio";
import type { Resultado } from "../../../_componentes/FormResultado";

const uuid = z.uuid();
const no = (mensaje: string): Resultado => ({ ok: false, mensaje });
const listo = (mensaje: string): Resultado => {
  refresh();
  return { ok: true, mensaje };
};

async function comoEquipo(hacer: () => Promise<Resultado>): Promise<Resultado> {
  await exigirEquipo();
  try {
    return await hacer();
  } catch (e) {
    unstable_rethrow(e);
    return no(e instanceof Error ? e.message.replace(/^[^:]+: /, "") : "No se pudo guardar.");
  }
}

export async function guardarEje(empresaId: string, eje: string, _prev: Resultado | null, form: FormData): Promise<Resultado> {
  return comoEquipo(async () => {
    const r = z
      .object({
        eje: z.enum(EJES),
        puntaje: z.union([z.literal(""), z.coerce.number().int().min(1).max(5)]).transform((x) => (x === "" ? null : x)),
        hallazgo: z.string().max(1000).transform((s) => s.trim() || null),
        publicado: z.boolean(),
      })
      .safeParse({ eje, puntaje: form.get("puntaje") ?? "", hallazgo: String(form.get("hallazgo") ?? ""), publicado: form.get("publicado") === "on" });
    if (!r.success) return no("Revisa el puntaje (1 a 5) y el hallazgo (hasta 1.000 caracteres).");
    if (r.data.publicado && r.data.puntaje === null) return no("Para mostrarlo al cliente necesita un puntaje.");
    await almacenEspacio().guardarEje(uuid.parse(empresaId), r.data);
    return listo(r.data.publicado ? "Guardado y visible para el cliente." : "Guardado. El cliente aún no lo ve.");
  });
}

export async function agregarAcuerdo(empresaId: string, _prev: Resultado | null, form: FormData): Promise<Resultado> {
  return comoEquipo(async () => {
    const r = z
      .object({ fecha: z.iso.date(), texto: z.string().trim().min(1).max(1000), visibleCliente: z.boolean() })
      .safeParse({ fecha: form.get("fecha"), texto: String(form.get("texto") ?? ""), visibleCliente: form.get("visible") === "on" });
    if (!r.success) return no("Escribe el acuerdo (hasta 1.000 caracteres) y su fecha.");
    await almacenEspacio().agregarAcuerdo(uuid.parse(empresaId), r.data);
    return listo("Acuerdo agregado.");
  });
}

export async function cambiarAcuerdo(id: string, visible: boolean): Promise<Resultado> {
  return comoEquipo(async () => {
    await almacenEspacio().cambiarAcuerdo(uuid.parse(id), visible);
    return listo(visible ? "Ahora lo ve el cliente." : "Oculto para el cliente.");
  });
}

export async function borrarAcuerdo(id: string): Promise<Resultado> {
  return comoEquipo(async () => {
    await almacenEspacio().borrarAcuerdo(uuid.parse(id));
    return listo("Borrado.");
  });
}

export async function mostrarRequerimiento(id: string, visible: boolean): Promise<Resultado> {
  return comoEquipo(async () => {
    await almacenEspacio().mostrarRequerimiento(uuid.parse(id), visible);
    return listo(visible ? "Ahora lo ve el cliente." : "Oculto para el cliente.");
  });
}
