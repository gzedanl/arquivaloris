"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CamposClave } from "@/components/CamposClave";
import { guardarClaveCliente } from "../acciones";

export function FormClave() {
  const [estado, accion, pendiente] = useActionState(guardarClaveCliente, null);
  return (
    <form action={accion} className="mt-6 space-y-3">
      <CamposClave />
      <button disabled={pendiente} className="w-full rounded-md bg-tinta px-4 py-2.5 font-medium text-white disabled:opacity-50">
        {pendiente ? "Guardando…" : "Guardar clave"}
      </button>
      {estado && (
        <p role={estado.ok ? "status" : "alert"} className={`text-sm ${estado.ok ? "text-operable" : "text-alerta"}`}>
          {estado.mensaje}{" "}
          {estado.ok && (
            <Link href="/cliente" className="underline">
              Ir a mis servicios
            </Link>
          )}
        </p>
      )}
    </form>
  );
}
