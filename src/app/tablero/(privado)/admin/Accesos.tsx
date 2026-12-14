"use client";

import { useActionState, useTransition } from "react";
import { darAcceso, quitarAcceso } from "@/app/tablero/acciones";

export function FormAcceso({ empresaId }: { empresaId: string }) {
  const [estado, accion, pendiente] = useActionState(darAcceso.bind(null, empresaId), null);
  return (
    <form action={accion} className="flex flex-wrap items-end gap-2 text-sm">
      <input name="correo" type="email" required placeholder="correo@cliente.cl" className="min-w-56 flex-1 rounded-md border border-borde px-2 py-1.5" />
      <select name="rol" defaultValue="editor" className="rounded-md border border-borde px-2 py-1.5">
        <option value="dueno">Dueño o gerente (todo)</option>
        <option value="editor">Editor (carga datos y compromisos)</option>
        <option value="lector">Lector (solo mira)</option>
      </select>
      <button disabled={pendiente} className="rounded-md bg-tinta px-3 py-1.5 text-white disabled:opacity-50">
        {pendiente ? "…" : "Dar acceso"}
      </button>
      {estado && <p className={`w-full text-xs ${estado.ok ? "text-operable" : "text-alerta"}`}>{estado.mensaje}</p>}
    </form>
  );
}

export function QuitarAcceso({ empresaId, userId }: { empresaId: string; userId: string }) {
  const [pendiente, iniciar] = useTransition();
  return (
    <button disabled={pendiente} onClick={() => iniciar(() => quitarAcceso(empresaId, userId))} className="text-xs text-alerta underline disabled:opacity-50">
      Quitar
    </button>
  );
}
