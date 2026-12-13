"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DATOS_BASICOS, PILARES, PREGUNTAS, type Pregunta } from "@/lib/diagnostico/preguntas";
import type { Resultado } from "@/lib/diagnostico/puntaje";
import { Resultados } from "./Resultados";

type ResultadoPublico = Omit<Resultado, "calificado">;

interface Estado {
  rubro: string;
  ventas: string;
  clientes: string;
  sistema: string;
  puntos: Record<string, number>;
}

const PASOS = [{ id: "basicos", titulo: "Tu empresa" }, ...PILARES.map((p) => ({ id: p.id, titulo: p.nombre }))];

function sesionId() {
  let s = sessionStorage.getItem("arq_sesion");
  if (!s) {
    s = crypto.randomUUID();
    sessionStorage.setItem("arq_sesion", s);
  }
  return s;
}

function origenUrl() {
  const q = new URLSearchParams(window.location.search);
  return q.get("origen") ?? q.get("utm_source") ?? (document.referrer ? new URL(document.referrer).hostname : null);
}

const enviarEvento = (tipo: "visita" | "inicio") =>
  fetch("/api/eventos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tipo, sesion: sesionId(), origen: origenUrl() }),
    keepalive: true,
  }).catch(() => {});

export function Cuestionario() {
  const [paso, setPaso] = useState(0);
  const [estado, setEstado] = useState<Estado>({ rubro: "", ventas: "", clientes: "", sistema: "", puntos: {} });
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<{ id: string; token: string; resultado: ResultadoPublico } | null>(null);
  const inicioMarcado = useRef(false);
  const trampa = useRef<HTMLInputElement>(null);
  const arriba = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!sessionStorage.getItem("arq_visita")) {
      sessionStorage.setItem("arq_visita", "1");
      enviarEvento("visita");
    }
  }, []);

  const marcarInicio = () => {
    if (inicioMarcado.current) return;
    inicioMarcado.current = true;
    enviarEvento("inicio");
  };

  const pasoActual = PASOS[paso];
  const preguntasPaso = useMemo(() => PREGUNTAS.filter((p) => p.pilar === pasoActual.id), [pasoActual.id]);
  const completo =
    paso === 0 ? Boolean(estado.rubro && estado.ventas && estado.clientes) : preguntasPaso.every((p) => estado.puntos[p.id]);
  const respondidas = Object.keys(estado.puntos).length;

  const irA = (n: number) => {
    setPaso(n);
    arriba.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  async function enviar() {
    setEnviando(true);
    setError(null);
    try {
      const res = await fetch("/api/diagnostico", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          respuestas: estado,
          sesion: sesionId(),
          origen: origenUrl(),
          sitio_web: trampa.current?.value ?? "",
        }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "No se pudo calcular el resultado.");
      setResultado(await res.json());
      arriba.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo calcular el resultado.");
    } finally {
      setEnviando(false);
    }
  }

  if (resultado) return <div ref={arriba}><Resultados {...resultado} /></div>;

  return (
    <div ref={arriba} className="scroll-mt-6">
      <div className="mb-8">
        <div className="flex items-baseline justify-between text-sm text-tinta-suave">
          <span>
            Paso {paso + 1} de {PASOS.length} · <b className="text-tinta">{pasoActual.titulo}</b>
          </span>
          <span>
            {respondidas} de {PREGUNTAS.length} preguntas
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-borde">
          <div className="h-full bg-acento transition-all" style={{ width: `${((paso + (completo ? 1 : 0)) / PASOS.length) * 100}%` }} />
        </div>
      </div>

      {/* Campo trampa para bots: invisible para personas */}
      <input ref={trampa} name="sitio_web" tabIndex={-1} autoComplete="off" aria-hidden className="absolute left-[-9999px] h-0 w-0 opacity-0" />

      {paso === 0 ? (
        <section className="space-y-8">
          <h1 className="font-serif text-3xl">Cuéntanos de tu empresa</h1>
          <Grupo titulo={DATOS_BASICOS.rubro.texto}>
            <div className="grid gap-2 sm:grid-cols-2">
              {DATOS_BASICOS.rubro.opciones.map((o) => (
                <Opcion key={o} activa={estado.rubro === o} onClick={() => (marcarInicio(), setEstado({ ...estado, rubro: o }))}>
                  {o}
                </Opcion>
              ))}
            </div>
          </Grupo>
          <Grupo titulo={DATOS_BASICOS.ventas.texto} ayuda={DATOS_BASICOS.ventas.ayuda}>
            <div className="grid gap-2">
              {DATOS_BASICOS.ventas.opciones.map((o) => (
                <Opcion key={o.id} activa={estado.ventas === o.id} onClick={() => (marcarInicio(), setEstado({ ...estado, ventas: o.id }))}>
                  {o.texto}
                </Opcion>
              ))}
            </div>
          </Grupo>
          <Grupo titulo={DATOS_BASICOS.clientes.texto}>
            <div className="grid gap-2 sm:grid-cols-4">
              {DATOS_BASICOS.clientes.opciones.map((o) => (
                <Opcion key={o.id} activa={estado.clientes === o.id} onClick={() => (marcarInicio(), setEstado({ ...estado, clientes: o.id }))}>
                  {o.texto}
                </Opcion>
              ))}
            </div>
          </Grupo>
        </section>
      ) : (
        <section className="space-y-10">
          <div>
            <p className={`text-xs font-semibold uppercase tracking-widest ${PILARES[paso - 1].triada === "financiable" ? "text-financiable" : "text-operable"}`}>
              {PILARES[paso - 1].triada === "financiable" ? "Arquitectura Financiable" : "Arquitectura Operable"}
            </p>
            <h1 className="mt-1 font-serif text-3xl">{pasoActual.titulo}</h1>
            <p className="mt-1 text-tinta-suave">{PILARES[paso - 1].descripcion}</p>
          </div>
          {preguntasPaso.map((p) => (
            <PreguntaUI
              key={p.id}
              p={p}
              valor={estado.puntos[p.id]}
              alElegir={(v) => (marcarInicio(), setEstado((e) => ({ ...e, puntos: { ...e.puntos, [p.id]: v } })))}
              sistema={estado.sistema}
              alCambiarSistema={(s) => setEstado((e) => ({ ...e, sistema: s }))}
            />
          ))}
        </section>
      )}

      {error && <p className="mt-6 rounded bg-alerta/10 p-3 text-sm text-alerta">{error}</p>}

      <div className="mt-10 flex items-center justify-between">
        <button
          type="button"
          onClick={() => irA(paso - 1)}
          disabled={paso === 0}
          className="rounded-md px-4 py-2 text-tinta-suave hover:text-tinta disabled:invisible"
        >
          ← Atrás
        </button>
        {paso < PASOS.length - 1 ? (
          <button
            type="button"
            onClick={() => irA(paso + 1)}
            disabled={!completo}
            className="rounded-md bg-tinta px-6 py-3 font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            Siguiente →
          </button>
        ) : (
          <button
            type="button"
            onClick={enviar}
            disabled={!completo || enviando}
            className="rounded-md bg-acento px-6 py-3 font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            {enviando ? "Calculando…" : "Ver mi resultado"}
          </button>
        )}
      </div>
    </div>
  );
}

function Grupo({ titulo, ayuda, children }: { titulo: string; ayuda?: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="text-lg font-medium">{titulo}</legend>
      {ayuda && <p className="text-sm text-tinta-suave">{ayuda}</p>}
      <div className="mt-3">{children}</div>
    </fieldset>
  );
}

function Opcion({ activa, onClick, children }: { activa: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={activa}
      onClick={onClick}
      className={`w-full rounded-md border px-4 py-3 text-left text-sm transition ${
        activa ? "border-tinta bg-tinta text-white" : "border-borde bg-white hover:border-tinta/40"
      }`}
    >
      {children}
    </button>
  );
}

function PreguntaUI({
  p,
  valor,
  alElegir,
  sistema,
  alCambiarSistema,
}: {
  p: Pregunta;
  valor?: number;
  alElegir: (v: number) => void;
  sistema: string;
  alCambiarSistema: (s: string) => void;
}) {
  return (
    <Grupo titulo={p.texto} ayuda={p.ayuda}>
      <div role="radiogroup" className="grid gap-2">
        {p.opciones.map((o) => (
          <Opcion key={o.puntos} activa={valor === o.puntos} onClick={() => alElegir(o.puntos)}>
            {o.texto}
          </Opcion>
        ))}
      </div>
      {p.abierta && (
        <label className="mt-4 block text-sm">
          <span className="font-medium">{p.abierta.texto}</span> <span className="text-tinta-suave">(opcional)</span>
          <input
            value={sistema}
            onChange={(e) => alCambiarSistema(e.target.value.slice(0, 120))}
            placeholder={p.abierta.placeholder}
            className="mt-1 w-full rounded-md border border-borde bg-white px-3 py-2"
          />
        </label>
      )}
    </Grupo>
  );
}
