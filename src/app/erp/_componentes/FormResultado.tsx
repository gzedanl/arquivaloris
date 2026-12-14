"use client";

import { useActionState, useState, useTransition } from "react";

export interface Resultado {
  ok: boolean;
  mensaje: string;
  enlace?: string;
}

/** Formulario con resultado; si la acción devuelve un enlace, lo muestra con botón para copiarlo. */
export function FormResultado({
  accion,
  children,
  boton,
  className = "",
}: {
  accion: (prev: Resultado | null, form: FormData) => Promise<Resultado>;
  children: React.ReactNode;
  boton: string;
  className?: string;
}) {
  const [estado, despachar, pendiente] = useActionState(accion, null);
  const [copiado, setCopiado] = useState(false);
  return (
    <form action={despachar} className={className}>
      {children}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button disabled={pendiente} className="rounded-md bg-tinta px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50">
          {pendiente ? "Un momento…" : boton}
        </button>
        {estado && <span className={`text-sm ${estado.ok ? "text-operable" : "text-alerta"}`}>{estado.mensaje}</span>}
      </div>
      {estado?.enlace && (
        <div className="mt-3 flex gap-2">
          <input readOnly value={estado.enlace} aria-label="Enlace para el cliente" className="w-full rounded-md border border-borde bg-papel px-3 py-1.5 text-xs" />
          <button
            type="button"
            onClick={() => navigator.clipboard.writeText(estado.enlace!).then(() => setCopiado(true))}
            className="shrink-0 rounded-md border border-borde px-3 py-1.5 text-xs"
          >
            {copiado ? "Copiado" : "Copiar"}
          </button>
        </div>
      )}
    </form>
  );
}

/** Botón que ejecuta una acción sin campos, con confirmación en línea opcional. */
export function BotonResultado({
  accion,
  children,
  confirmar,
  peligro = false,
}: {
  accion: () => Promise<Resultado>;
  children: React.ReactNode;
  confirmar?: string;
  peligro?: boolean;
}) {
  const [pendiente, iniciar] = useTransition();
  const [estado, setEstado] = useState<Resultado | null>(null);
  const [preguntando, setPreguntando] = useState(false);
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
          <button type="button" onClick={ejecutar} className="rounded-md bg-alerta px-2.5 py-1 text-xs font-medium text-white">
            Sí
          </button>
          <button type="button" onClick={() => setPreguntando(false)} className="rounded-md border border-borde px-2.5 py-1 text-xs">
            No
          </button>
        </>
      ) : (
        <button
          type="button"
          disabled={pendiente}
          onClick={() => (confirmar ? setPreguntando(true) : ejecutar())}
          className={`rounded-md px-3 py-1.5 text-xs font-medium disabled:opacity-50 ${peligro ? "border border-alerta text-alerta" : "border border-borde bg-white"}`}
        >
          {pendiente ? "…" : children}
        </button>
      )}
      {estado && !estado.ok && <span className="text-xs text-alerta">{estado.mensaje}</span>}
      {estado?.ok && <span className="text-xs text-operable">{estado.mensaje}</span>}
    </span>
  );
}
