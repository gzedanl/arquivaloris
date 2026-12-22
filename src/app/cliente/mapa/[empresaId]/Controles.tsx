"use client";

import { useActionState, useState } from "react";
import { CONSENTIMIENTO_MAPA } from "@/lib/mapa/consentimiento";
import { crearMapa, eliminarMapa } from "./acciones";

export function FormNuevoMapa({ empresaId }: { empresaId: string }) {
  const [estado, accion, pendiente] = useActionState(crearMapa.bind(null, empresaId), null);
  return (
    <form action={accion} className="space-y-4">
      <label className="block text-sm">
        <span className="font-medium">Nombre del mapa</span>
        <input name="nombre" required maxLength={200} placeholder="Por ejemplo: Operación 2027" className="mt-1 w-full rounded-md border border-borde bg-white px-3 py-2" />
      </label>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="acepto" required className="mt-1" />
        <span>{CONSENTIMIENTO_MAPA.texto}</span>
      </label>
      <button disabled={pendiente} className="rounded-md bg-tinta px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
        {pendiente ? "Creando…" : "Empezar"}
      </button>
      {estado && <p className="text-sm text-alerta">{estado.mensaje}</p>}
    </form>
  );
}

export function EliminarMapa({ empresaId, mapaId, nombre }: { empresaId: string; mapaId: string; nombre: string }) {
  const [abierto, setAbierto] = useState(false);
  const [estado, accion, pendiente] = useActionState(eliminarMapa.bind(null, empresaId, mapaId), null);
  if (!abierto)
    return (
      <button type="button" onClick={() => setAbierto(true)} aria-label={`Eliminar ${nombre}`} className="text-sm text-tinta-suave underline">
        Eliminar
      </button>
    );
  return (
    <form action={accion} className="flex flex-wrap items-center gap-3 text-sm">
      <span>Se borran todas sus respuestas.</span>
      <button disabled={pendiente} className="font-medium text-alerta underline disabled:opacity-50">
        Eliminar el mapa
      </button>
      <button type="button" onClick={() => setAbierto(false)} className="underline">
        Cancelar
      </button>
      {estado && !estado.ok && <span className="text-alerta">{estado.mensaje}</span>}
    </form>
  );
}
