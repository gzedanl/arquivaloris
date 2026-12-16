"use client";

import { useActionState, useState } from "react";
import type { Estado } from "../acciones";
import { claseCampo } from "./Formularios";

/**
 * Zona de peligro: eliminar la sala. Pide escribir el nombre exacto antes de habilitar el botón
 * (el servidor y la base de datos lo vuelven a comprobar).
 */
export function EliminarSala({
  nombre,
  accion,
  resumen,
}: {
  nombre: string;
  accion: (prev: Estado, form: FormData) => Promise<Estado>;
  resumen: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const [estado, despachar, pendiente] = useActionState(accion, null);
  const coincide = texto.trim() === nombre.trim();

  return (
    <section id="eliminar" className="rounded-lg border border-alerta/40 bg-white p-5">
      <h2 className="font-serif text-xl text-alerta">Eliminar sala</h2>
      <p className="mt-1 text-sm text-tinta-suave">
        Borra la sala y todo su contenido de forma permanente: {resumen}. Los inversionistas pierden el
        acceso de inmediato. La empresa y sus encargos en el ERP se mantienen. No se puede deshacer.
      </p>
      {!abierto ? (
        <button
          type="button"
          onClick={() => setAbierto(true)}
          className="mt-4 rounded-md border border-alerta px-4 py-2 text-sm font-medium text-alerta"
        >
          Eliminar sala…
        </button>
      ) : (
        <form action={despachar} className="mt-4 space-y-3">
          <label className="block text-sm">
            Para confirmar, escribe el nombre de la sala: <strong className="select-all">{nombre}</strong>
            <input
              name="confirmacion"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              autoComplete="off"
              autoFocus
              maxLength={200}
              className={claseCampo}
            />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button
              disabled={!coincide || pendiente}
              className="rounded-md bg-alerta px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
            >
              {pendiente ? "Eliminando…" : "Eliminar definitivamente"}
            </button>
            <button
              type="button"
              onClick={() => {
                setAbierto(false);
                setTexto("");
              }}
              className="rounded-md border border-borde px-4 py-2 text-sm"
            >
              Cancelar
            </button>
            {estado && !estado.ok && <span className="text-sm text-alerta">{estado.mensaje}</span>}
          </div>
        </form>
      )}
    </section>
  );
}
