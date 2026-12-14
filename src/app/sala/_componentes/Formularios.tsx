"use client";

import { useActionState, useTransition, useState } from "react";
import type { Estado } from "../acciones";

/** Formulario que llama una acción del servidor y muestra su resultado. */
export function FormAccion({
  accion,
  children,
  boton,
  className = "",
}: {
  accion: (prev: Estado, form: FormData) => Promise<Estado>;
  children: React.ReactNode;
  boton: string;
  className?: string;
}) {
  const [estado, despachar, pendiente] = useActionState(accion, null);
  return (
    <form action={despachar} className={className}>
      {children}
      <div className="mt-3 flex items-center gap-3">
        <button disabled={pendiente} className="rounded-md bg-tinta px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
          {pendiente ? "Guardando…" : boton}
        </button>
        {estado && <span className={`text-sm ${estado.ok ? "text-operable" : "text-alerta"}`}>{estado.mensaje}</span>}
      </div>
    </form>
  );
}

/** Botón que ejecuta una acción sin formulario (publicar, archivar, invitar…). */
export function BotonAccion({
  accion,
  children,
  confirmar,
  variante = "secundario",
}: {
  accion: () => Promise<Estado>;
  children: React.ReactNode;
  /** Texto de confirmación en línea (no usa diálogos del navegador). */
  confirmar?: string;
  variante?: "primario" | "secundario" | "peligro";
}) {
  const [pendiente, iniciar] = useTransition();
  const [estado, setEstado] = useState<Estado>(null);
  const [preguntando, setPreguntando] = useState(false);
  const estilo =
    variante === "primario"
      ? "bg-tinta text-white"
      : variante === "peligro"
        ? "border border-alerta text-alerta"
        : "border border-borde bg-white text-tinta";
  const ejecutar = () =>
    iniciar(async () => {
      setPreguntando(false);
      setEstado(await accion());
    });
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {preguntando ? (
        <>
          <span className="text-xs text-tinta-suave">{confirmar}</span>
          <button onClick={ejecutar} className="rounded-md bg-alerta px-2.5 py-1 text-xs font-medium text-white">
            Sí
          </button>
          <button onClick={() => setPreguntando(false)} className="rounded-md border border-borde px-2.5 py-1 text-xs">
            No
          </button>
        </>
      ) : (
        <button
          disabled={pendiente}
          onClick={() => (confirmar ? setPreguntando(true) : ejecutar())}
          className={`rounded-md px-2.5 py-1 text-xs font-medium disabled:opacity-50 ${estilo}`}
        >
          {pendiente ? "…" : children}
        </button>
      )}
      {estado && <span className={`text-xs ${estado.ok ? "text-operable" : "text-alerta"}`}>{estado.mensaje}</span>}
    </span>
  );
}

export const claseCampo = "mt-1 w-full rounded-md border border-borde bg-white px-3 py-2 text-sm";
export const claseEtiqueta = "block text-sm";
