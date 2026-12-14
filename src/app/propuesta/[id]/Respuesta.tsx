"use client";

import { useActionState, useState } from "react";
import { responderPropuesta, type EstadoRespuesta } from "../acciones";

const input = "w-full rounded-md border border-borde bg-white px-3 py-2 text-sm";

export function Respuesta({ id, token, empresa }: { id: string; token: string; empresa: string }) {
  const [modo, setModo] = useState<"aceptar" | "rechazar">("aceptar");
  const [estado, despachar, pendiente] = useActionState(
    (prev: EstadoRespuesta | null, form: FormData) => responderPropuesta(id, token, prev, form),
    null,
  );
  if (estado?.ok) return <p className="rounded-lg border border-operable/40 bg-white p-5 text-sm text-operable">{estado.mensaje}</p>;
  return (
    <section className="rounded-lg border border-borde bg-white p-6">
      <div className="flex gap-2 text-sm">
        <button type="button" onClick={() => setModo("aceptar")} className={`rounded-full px-3 py-1 ${modo === "aceptar" ? "bg-tinta text-white" : "border border-borde"}`}>
          Aceptar
        </button>
        <button type="button" onClick={() => setModo("rechazar")} className={`rounded-full px-3 py-1 ${modo === "rechazar" ? "bg-tinta text-white" : "border border-borde"}`}>
          No por ahora
        </button>
      </div>
      <form action={despachar} className="mt-4 space-y-3">
        <input type="hidden" name="respuesta" value={modo} />
        {modo === "aceptar" ? (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <input name="nombre" required maxLength={200} placeholder="Tu nombre" aria-label="Tu nombre" className={input} />
              <input name="rut" required maxLength={20} placeholder={`RUT de ${empresa}`} aria-label="RUT de la empresa" className={input} />
              <input name="cargo" maxLength={100} placeholder="Cargo" aria-label="Cargo" className={input} />
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="conforme" value="si" required className="mt-1" />
              Acepto esta propuesta en nombre de {empresa} y declaro tener facultades para hacerlo.
            </label>
          </>
        ) : (
          <textarea name="motivo" rows={3} maxLength={1000} placeholder="Si quieres, cuéntanos por qué (nos ayuda a mejorar)" aria-label="Motivo" className={input} />
        )}
        <div className="flex items-center gap-3">
          <button disabled={pendiente} className="rounded-md bg-acento px-5 py-2 text-sm font-medium text-white disabled:opacity-50">
            {pendiente ? "Enviando…" : modo === "aceptar" ? "Aceptar la propuesta" : "Enviar respuesta"}
          </button>
          {estado && !estado.ok && <span className="text-sm text-alerta">{estado.mensaje}</span>}
        </div>
      </form>
    </section>
  );
}
