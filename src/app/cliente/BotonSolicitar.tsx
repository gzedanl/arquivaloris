"use client";

import { useActionState } from "react";
import { solicitarServicio } from "./acciones";

export function BotonSolicitar({ empresaId, servicio, nombre }: { empresaId: string; servicio: string; nombre: string }) {
  const [estado, accion, pendiente] = useActionState(solicitarServicio.bind(null, empresaId, servicio), null);
  return (
    <form action={accion}>
      <button disabled={pendiente} aria-label={`Solicitar ${nombre}`} className="rounded-md border border-tinta px-4 py-1.5 text-sm font-medium disabled:opacity-50">
        {pendiente ? "Enviando…" : "Solicitar"}
      </button>
      {estado && !estado.ok && <p className="mt-2 text-sm text-alerta">{estado.mensaje}</p>}
    </form>
  );
}
