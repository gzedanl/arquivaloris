"use client";

import { useActionState } from "react";
import { entregarDocumento } from "./acciones";

/** Pegar el enlace al documento (Drive, OneDrive, SharePoint o Dropbox). El archivo no se sube a la plataforma. */
export function Entregar({ id, codigo }: { id: string; codigo: string }) {
  const [estado, despachar, pendiente] = useActionState(entregarDocumento.bind(null, id), null);
  return (
    <form action={despachar} className="mt-2 flex flex-wrap items-center gap-2">
      <input
        name="enlace"
        type="url"
        required
        inputMode="url"
        placeholder="https://drive.google.com/…"
        aria-label={`Enlace al documento ${codigo}`}
        className="min-w-0 flex-1 basis-56 rounded-md border border-borde bg-white px-3 py-2 text-base sm:text-sm"
      />
      <button disabled={pendiente} className="rounded-md bg-tinta px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
        {pendiente ? "Un momento…" : "Entregar"}
      </button>
      {estado && <span className={`w-full text-sm ${estado.ok ? "text-operable" : "text-alerta"}`}>{estado.mensaje}</span>}
    </form>
  );
}
