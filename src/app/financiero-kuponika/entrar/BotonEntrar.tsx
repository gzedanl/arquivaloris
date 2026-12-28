"use client";

import Link from "next/link";
import { useActionState } from "react";
import { entrarConEnlace } from "../acciones";

export function BotonEntrar({ codigo }: { codigo: string }) {
  const [estado, accion, pendiente] = useActionState(entrarConEnlace, null);
  return (
    <form action={accion} className="mt-6 space-y-3">
      <input type="hidden" name="codigo" value={codigo} />
      <button disabled={pendiente} className="w-full rounded-md bg-tinta px-4 py-2.5 font-medium text-white disabled:opacity-50">
        {pendiente ? "Entrando…" : "Entrar"}
      </button>
      {estado?.mensaje && (
        <p role="alert" className="text-sm text-alerta">
          {estado.mensaje}{" "}
          <Link href="/financiero-kuponika" className="underline">
            Entrar con mi correo
          </Link>
        </p>
      )}
    </form>
  );
}
