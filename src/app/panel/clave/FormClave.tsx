"use client";

import { useActionState } from "react";
import { CamposClave } from "@/components/CamposClave";
import { crearClaveConEnlace } from "../acciones";

export function FormClave({ codigo }: { codigo: string }) {
  const [estado, accion, pendiente] = useActionState(crearClaveConEnlace, null);
  return (
    <form action={accion} className="mt-6 space-y-3">
      <input type="hidden" name="codigo" value={codigo} />
      <CamposClave />
      <button disabled={pendiente} className="w-full rounded-md bg-tinta px-4 py-2.5 font-medium text-white disabled:opacity-50">
        {pendiente ? "Guardando…" : "Guardar y entrar"}
      </button>
      {estado?.mensaje && <p role="alert" className="text-sm text-alerta">{estado.mensaje}</p>}
    </form>
  );
}
