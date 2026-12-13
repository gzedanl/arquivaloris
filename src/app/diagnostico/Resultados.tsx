"use client";

import Link from "next/link";
import { useState } from "react";
import { Radar } from "@/components/Radar";
import { CONSENTIMIENTO } from "@/lib/diagnostico/consentimiento";
import { PILARES, TRIADAS } from "@/lib/diagnostico/preguntas";
import type { Resultado } from "@/lib/diagnostico/puntaje";

interface Props {
  id: string;
  token: string;
  resultado: Omit<Resultado, "calificado">;
}

const nombrePilar = (id: string) => PILARES.find((p) => p.id === id)?.nombre ?? id;

export function Resultados({ id, token, resultado: r }: Props) {
  return (
    <div className="space-y-10">
      <div>
        <p className="text-sm font-medium uppercase tracking-widest text-acento">Tu resultado</p>
        <h1 className="mt-1 font-serif text-3xl">Así se ve tu empresa desde afuera</h1>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {(["financiable", "operable"] as const).map((t) => (
          <div key={t} className="rounded-lg border border-borde bg-white p-5">
            <p className="text-sm text-tinta-suave">Puntaje {TRIADAS[t].nombre}</p>
            <p className={`font-serif text-5xl ${t === "financiable" ? "text-financiable" : "text-operable"}`}>
              {r.puntajes[t]}
              <span className="text-lg text-tinta-suave"> / 100</span>
            </p>
            <p className="mt-1 text-xs text-tinta-suave">{TRIADAS[t].pilares.map(nombrePilar).join(" · ")}</p>
          </div>
        ))}
      </div>

      <div className="grid items-center gap-6 rounded-lg border border-borde bg-white p-5 sm:grid-cols-[1fr_1fr]">
        <div className="flex justify-center">
          <Radar indices={r.indices} />
        </div>
        <div>
          <h2 className="font-serif text-xl">Tus tres brechas más grandes</h2>
          {r.brechas.length === 0 ? (
            <p className="mt-2 text-sm text-tinta-suave">Ninguna pregunta quedó en 1 o 2 puntos. Buena base.</p>
          ) : (
            <ol className="mt-3 space-y-3">
              {r.brechas.slice(0, 3).map((b) => (
                <li key={b.preguntaId} className="flex gap-3 text-sm">
                  <span className="mt-0.5 rounded bg-alerta/10 px-1.5 text-xs font-semibold text-alerta">{b.puntos}/5</span>
                  <span>
                    <b>{nombrePilar(b.pilar)}.</b> {b.texto}
                  </span>
                </li>
              ))}
            </ol>
          )}
          {r.brechas.length > 3 && <p className="mt-3 text-xs text-tinta-suave">El informe trae las {r.brechas.length} brechas.</p>}
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="font-serif text-xl">Siguiente paso recomendado</h2>
        {r.recomendaciones.map((rec) => (
          <div key={rec.id} className="border-l-4 border-acento bg-white p-4">
            <p className="font-medium">{rec.titulo}</p>
            <p className="mt-1 text-sm text-tinta-suave">{rec.detalle}</p>
          </div>
        ))}
      </div>

      <FormularioInforme id={id} token={token} />

      <p className="text-xs text-tinta-suave">
        Este resultado es una primera lectura basada en tus respuestas; no es una valorización ni una auditoría.
      </p>
    </div>
  );
}

function FormularioInforme({ id, token }: { id: string; token: string }) {
  const [datos, setDatos] = useState({ nombre: "", correo: "", telefono: "", cargo: "", empresa: "" });
  const [acepta, setAcepta] = useState(false);
  const [estado, setEstado] = useState<"editando" | "enviando" | "listo">("editando");
  const [enviadoPorCorreo, setEnviadoPorCorreo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setEstado("enviando");
    setError(null);
    const res = await fetch(`/api/diagnostico/${id}/informe`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, consentimiento: acepta, prospecto: datos }),
    });
    if (!res.ok) {
      setError((await res.json().catch(() => ({}))).error ?? "No se pudo enviar el informe.");
      setEstado("editando");
      return;
    }
    setEnviadoPorCorreo((await res.json()).enviado);
    setEstado("listo");
  }

  async function descargar() {
    const res = await fetch(`/api/diagnostico/${id}/pdf`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, empresa: datos.empresa, nombre: datos.nombre }),
    });
    if (!res.ok) return setError("No se pudo descargar el informe.");
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = "Diagnostico-Arquivaloris.pdf";
    a.click();
    URL.revokeObjectURL(url);
  }

  if (estado === "listo") {
    return (
      <div className="rounded-lg border border-operable/30 bg-operable/5 p-6">
        <h2 className="font-serif text-xl">Listo, {datos.nombre.split(" ")[0]}</h2>
        <p className="mt-2 text-sm">
          {enviadoPorCorreo
            ? `Te enviamos el informe a ${datos.correo}. Revisa también la carpeta de spam.`
            : "Tu informe está listo para descargar."}{" "}
          Si quieres revisarlo con nosotros, te contactaremos en los próximos días.
        </p>
        <button type="button" onClick={descargar} className="mt-4 rounded-md bg-tinta px-5 py-2.5 text-sm font-medium text-white">
          Descargar informe PDF
        </button>
        {error && <p className="mt-3 text-sm text-alerta">{error}</p>}
      </div>
    );
  }

  const campo = (k: keyof typeof datos, label: string, tipo = "text", requerido = true) => (
    <label className="block text-sm">
      <span className="font-medium">{label}</span>
      {!requerido && <span className="text-tinta-suave"> (opcional)</span>}
      <input
        type={tipo}
        required={requerido}
        value={datos[k]}
        onChange={(e) => setDatos({ ...datos, [k]: e.target.value })}
        className="mt-1 w-full rounded-md border border-borde bg-white px-3 py-2"
      />
    </label>
  );

  return (
    <form onSubmit={enviar} className="rounded-lg border border-tinta/20 bg-white p-6">
      <h2 className="font-serif text-xl">Recibe el informe completo en PDF</h2>
      <p className="mt-1 text-sm text-tinta-suave">Con todas las brechas, tus respuestas y cómo leer cada pilar.</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {campo("nombre", "Nombre")}
        {campo("empresa", "Empresa")}
        {campo("correo", "Correo", "email")}
        {campo("telefono", "Teléfono", "tel")}
        {campo("cargo", "Cargo", "text", false)}
      </div>
      <label className="mt-5 flex items-start gap-3 text-sm">
        <input type="checkbox" required checked={acepta} onChange={(e) => setAcepta(e.target.checked)} className="mt-1" />
        <span>
          {CONSENTIMIENTO.texto}{" "}
          <Link href="/privacidad" target="_blank" className="underline">
            Política de privacidad
          </Link>
        </span>
      </label>
      {error && <p className="mt-4 rounded bg-alerta/10 p-3 text-sm text-alerta">{error}</p>}
      <button
        type="submit"
        disabled={!acepta || estado === "enviando"}
        className="mt-5 rounded-md bg-acento px-6 py-3 font-medium text-white disabled:opacity-40"
      >
        {estado === "enviando" ? "Preparando informe…" : "Enviarme el informe"}
      </button>
    </form>
  );
}
