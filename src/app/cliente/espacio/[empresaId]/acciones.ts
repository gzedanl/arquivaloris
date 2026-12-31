"use server";

import { refresh } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { revisarEnlace } from "@/lib/erp/mesa";
import { almacenEspacio } from "@/lib/espacio";
import { exigirUsuarioCliente } from "@/lib/servicios/acceso";

export interface EstadoEntrega {
  ok: boolean;
  mensaje: string;
}

/** El cliente entrega el enlace a un documento que el equipo le pidió. La base revisa que pueda hacerlo. */
export async function entregarDocumento(requerimientoId: string, _prev: EstadoEntrega | null, form: FormData): Promise<EstadoEntrega> {
  await exigirUsuarioCliente();
  const id = z.uuid().safeParse(requerimientoId);
  if (!id.success) return { ok: false, mensaje: "No encontramos ese pedido." };
  const r = revisarEnlace(String(form.get("enlace") ?? ""));
  if (!r.ok) return { ok: false, mensaje: r.mensaje };
  try {
    await almacenEspacio().entregar(id.data, r.enlace);
  } catch (e) {
    unstable_rethrow(e);
    const m = e instanceof Error ? e.message.replace(/^[^:]+: /, "") : "";
    return { ok: false, mensaje: m ? m.charAt(0).toUpperCase() + m.slice(1) + "." : "No se pudo entregar. Inténtalo de nuevo." };
  }
  refresh();
  return { ok: true, mensaje: "Entregado. Tu consultor lo va a revisar." };
}
