"use client";

import { useActionState, useState } from "react";
import type { Estado } from "../acciones";

/**
 * "Eliminar" en la lista de salas: abre la confirmación en la misma fila. Pide escribir el nombre
 * exacto de la sala (el servidor y la base de datos lo vuelven a comprobar).
 */
export function EliminarEnFila({
  nombre,
  accion,
}: {
  nombre: string;
  accion: (prev: Estado, form: FormData) => Promise<Estado>;
}) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const [estado, despachar, pendiente] = useActionState(accion, null);
  const coincide = texto.trim() === nombre.trim();

  if (!abierto)
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="text-xs text-alerta underline-offset-2 hover:underline"
      >
        Eliminar
      </button>
    );

  return (
    <form action={despachar} className="ml-auto flex max-w-xs flex-col items-end gap-2 text-left">
      <span className="text-xs text-tinta-suave">
        Se borra todo su contenido y no se puede deshacer. Escribe <strong className="select-all">{nombre}</strong> para
        confirmar:
      </span>
      <input
        name="confirmacion"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        autoComplete="off"
        autoFocus
        maxLength={200}
        aria-label="Nombre de la sala"
        className="w-full rounded-md border border-borde bg-white px-2 py-1 text-xs"
      />
      <span className="flex gap-2">
        <button
          disabled={!coincide || pendiente}
          className="rounded-md bg-alerta px-2.5 py-1 text-xs font-medium text-white disabled:opacity-40"
        >
          {pendiente ? "Eliminando…" : "Eliminar definitivamente"}
        </button>
        <button
          type="button"
          onClick={() => {
            setAbierto(false);
            setTexto("");
          }}
          className="rounded-md border border-borde px-2.5 py-1 text-xs"
        >
          Cancelar
        </button>
      </span>
      {estado && !estado.ok && <span className="text-xs text-alerta">{estado.mensaje}</span>}
    </form>
  );
}
