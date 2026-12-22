"use client";

import { useActionState } from "react";
import { pedirEnlaceCliente } from "../acciones";

export function FormIngreso() {
  const [estado, accion, pendiente] = useActionState(pedirEnlaceCliente, null);
  return (
    <form action={accion} className="mt-6 space-y-3">
      <label className="block text-sm">
        <span className="font-medium">Correo</span>
        <input name="correo" type="email" required autoComplete="email" className="mt-1 w-full rounded-md border border-borde bg-white px-3 py-2" />
      </label>
      <button disabled={pendiente} className="w-full rounded-md bg-tinta px-4 py-2.5 font-medium text-white disabled:opacity-50">
        {pendiente ? "Enviando…" : "Enviarme un enlace de ingreso"}
      </button>
      {estado?.mensaje && <p className="text-sm text-tinta-suave">{estado.mensaje}</p>}
    </form>
  );
}
