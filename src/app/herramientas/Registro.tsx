"use client";

import { useState, useTransition } from "react";
import { CONSENTIMIENTO_CUENTA, type Herramienta } from "@/lib/gratis/cuenta";
import { crearCuenta } from "./acciones";

const CAMPOS = [
  { name: "nombre", etiqueta: "Tu nombre", autoComplete: "name", maxLength: 120 },
  { name: "empresa", etiqueta: "Empresa", autoComplete: "organization", maxLength: 160 },
  { name: "correo", etiqueta: "Correo", autoComplete: "email", type: "email", maxLength: 200 },
  { name: "telefono", etiqueta: "Teléfono", autoComplete: "tel", type: "tel", maxLength: 40 },
];

/** Crea la cuenta gratis con lo que ya se respondió. */
export function Registro({ herramienta, datos = null, titulo, bajada }: { herramienta: Herramienta; datos?: unknown; titulo: string; bajada: string }) {
  const [enviado, setEnviado] = useState<{ correo: string; enlaceDemo?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  if (enviado)
    return (
      <section role="status" className="rounded-lg border border-tinta bg-white p-5">
        <h2 className="font-serif text-2xl">Revisa tu correo</h2>
        <p className="mt-2 max-w-2xl">
          Enviamos un enlace a <b className="break-all">{enviado.correo}</b>. Ábrelo para confirmar tu cuenta. Si no llega en unos minutos, revisa el spam.
        </p>
        {enviado.enlaceDemo && (
          <p className="mt-3 text-sm">
            En modo demostración no se envían correos.{" "}
            <a href={enviado.enlaceDemo} className="underline">
              Abrir el enlace
            </a>
          </p>
        )}
        <button type="button" onClick={() => setEnviado(null)} className="mt-4 text-sm underline">
          Corregir mis datos o enviarlo otra vez
        </button>
      </section>
    );

  return (
    <section className="rounded-lg border border-tinta bg-white p-5">
      <h2 className="font-serif text-2xl">{titulo}</h2>
      <p className="mt-1 max-w-2xl text-tinta-suave">{bajada}</p>
      <form
        onSubmit={(e) => {
          // Sin `action`: así React no vacía el formulario si hay algo que corregir
          e.preventDefault();
          const campos = Object.fromEntries(new FormData(e.currentTarget));
          iniciar(async () => {
            try {
              const r = await crearCuenta({ ...campos, herramienta }, datos);
              setError(r.ok ? null : r.mensaje);
              if (r.ok) setEnviado(r);
            } catch {
              setError("No se pudo enviar. Revisa tu conexión e inténtalo de nuevo.");
            }
          });
        }}
        className="mt-5 space-y-4 text-sm"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {CAMPOS.map(({ etiqueta, ...c }) => (
            <label key={c.name} className="block">
              <span className="font-medium">{etiqueta}</span>
              <input required {...c} className="mt-1 w-full rounded-md border border-borde bg-white px-3 py-2" />
            </label>
          ))}
        </div>
        <div hidden>
          <label>
            No llenar <input name="sitio_web" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <label className="flex items-start gap-3">
          <input type="checkbox" name="acepto" required className="mt-1" />
          <span>{CONSENTIMIENTO_CUENTA.texto}</span>
        </label>
        <button disabled={pendiente} className="rounded-md bg-tinta px-5 py-2.5 font-medium text-white disabled:opacity-50">
          {pendiente ? "Enviando…" : "Crear mi cuenta gratis"}
        </button>
        {error && (
          <p role="alert" className="text-alerta">
            {error}
          </p>
        )}
      </form>
    </section>
  );
}
