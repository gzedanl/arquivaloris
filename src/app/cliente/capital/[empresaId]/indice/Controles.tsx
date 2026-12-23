"use client";

import { useActionState, useState } from "react";
import { CONSENTIMIENTO_NEGOCIABILIDAD } from "@/lib/negociabilidad/consentimiento";
import { RUTAS } from "@/lib/negociabilidad/motor";
import { crearDiagnostico, eliminarDiagnostico } from "./acciones";

export function FormNuevo({ empresaId }: { empresaId: string }) {
  const [estado, accion, pendiente] = useActionState(crearDiagnostico.bind(null, empresaId), null);
  return (
    <form action={accion} className="space-y-4 text-sm">
      <label className="block">
        <span className="font-medium">Nombre</span>
        <input name="nombre" required maxLength={200} placeholder="Por ejemplo: Crédito para bodega nueva" className="mt-1 w-full rounded-md border border-borde bg-white px-3 py-2" />
      </label>
      <fieldset>
        <legend className="font-medium">¿Qué van a negociar?</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {Object.entries(RUTAS).map(([id, texto]) => (
            <label key={id} className="flex cursor-pointer items-center gap-2 rounded-md border border-borde bg-white px-3 py-2 has-checked:border-tinta">
              <input type="radio" name="ruta" value={id} required />
              {texto}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex items-start gap-3">
        <input type="checkbox" name="acepto" required className="mt-1" />
        <span>{CONSENTIMIENTO_NEGOCIABILIDAD.texto}</span>
      </label>
      <button disabled={pendiente} className="rounded-md bg-tinta px-4 py-2 font-medium text-white disabled:opacity-50">
        {pendiente ? "Creando…" : "Empezar"}
      </button>
      {estado && (
        <p role="alert" className="text-alerta">
          {estado.mensaje}
        </p>
      )}
    </form>
  );
}

export function Eliminar({ empresaId, id, nombre }: { empresaId: string; id: string; nombre: string }) {
  const [abierto, setAbierto] = useState(false);
  const [estado, accion, pendiente] = useActionState(eliminarDiagnostico.bind(null, empresaId, id), null);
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
        Eliminar el diagnóstico
      </button>
      <button type="button" onClick={() => setAbierto(false)} className="underline">
        Cancelar
      </button>
      {estado && !estado.ok && <span className="text-alerta">{estado.mensaje}</span>}
    </form>
  );
}
