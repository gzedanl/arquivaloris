"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { leerMonto } from "@/lib/montos";
import type { ParaResponder, Respuestas } from "@/lib/negociabilidad/motor";
import { guardarRespuestas } from "../acciones";

interface Balance {
  puntaje: number;
  periodos: 1 | 2;
  fecha: string;
}
interface Props extends ParaResponder {
  empresaId: string;
  id: string;
  version: number;
  iniciales: Respuestas;
  balance: Balance | null;
}

const NO_SE = "No sé o no tengo esa información";

export function Cuestionario({ empresaId, id, version: versionInicial, iniciales, balance, verificaciones, bloques }: Props) {
  const [respuestas, setRespuestas] = useState(iniciales);
  const [version, setVersion] = useState(versionInicial);
  const [aviso, setAviso] = useState<{ mensaje: string; conflicto: boolean } | null>(null);
  const [pendiente, iniciar] = useTransition();

  const pasos = [
    ...(verificaciones.length
      ? [{ id: "verificaciones", nombre: "Antes de empezar", total: verificaciones.length, listas: verificaciones.filter((v) => respuestas.verificaciones[v.id]).length }]
      : []),
    ...bloques.map((b) => ({ id: `bloque-${b.id}`, nombre: b.nombre, total: b.preguntas.length, listas: b.preguntas.filter((p) => respuestas.preguntas[p.id] !== undefined).length })),
    { id: "solvencia", nombre: "Solidez financiera", total: 1, listas: respuestas.solvencia === undefined ? 0 : 1 },
  ];
  // Al volver, abre el primer paso con algo sin responder
  const [indice, setIndice] = useState(() => Math.max(0, pasos.findIndex((p) => p.listas < p.total)));
  const paso = pasos[indice];
  const bloque = bloques.find((b) => `bloque-${b.id}` === paso.id);
  const faltan = pasos.reduce((s, p) => s + p.total - p.listas, 0);

  /** La pantalla cambia solo cuando el servidor confirma: lo que se ve es lo que quedó guardado. */
  function guardar(nuevas: Respuestas) {
    iniciar(async () => {
      try {
        const r = await guardarRespuestas(empresaId, id, version, nuevas);
        if (!r.ok) return setAviso(r);
        setAviso(null);
        setRespuestas(nuevas);
        setVersion(r.version);
      } catch {
        setAviso({ mensaje: "No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.", conflicto: false });
      }
    });
  }
  function irA(i: number) {
    setIndice(i);
    setAviso(null);
  }

  return (
    <div className="grid items-start gap-6 md:grid-cols-[15rem_1fr]">
      <nav aria-label="Pasos" className="rounded-lg border border-borde bg-white p-3">
        <p className="px-2 pb-2 text-xs text-tinta-suave" aria-live="polite">
          {faltan === 0 ? "Todo respondido" : faltan === 1 ? "Falta 1 respuesta" : `Faltan ${faltan} respuestas`}
        </p>
        <ol className="space-y-1">
          {pasos.map((p, i) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => irA(i)}
                disabled={pendiente}
                aria-current={i === indice ? "step" : undefined}
                className={`flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-sm ${i === indice ? "bg-tinta text-white" : "hover:bg-papel"}`}
              >
                <span>{p.nombre}</span>
                <span className="text-xs tabular-nums">
                  {p.listas}/{p.total}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <section className="min-w-0 space-y-6 rounded-lg border border-borde bg-white p-5" aria-busy={pendiente}>
        <h2 className="font-serif text-2xl">{paso.nombre}</h2>

        {paso.id === "verificaciones" && (
          <>
            <p className="text-sm text-tinta-suave">Estas respuestas no cambian el puntaje. Si hay algo que resolver antes de negociar, lo mostramos aparte.</p>
            {verificaciones.map((v) => (
              <Opciones
                key={v.id}
                nombre={v.id}
                pregunta={v.texto}
                opciones={[
                  ["si", "Sí"],
                  ["no", "No"],
                  ["no_se", NO_SE],
                ]}
                valor={respuestas.verificaciones[v.id]}
                bloqueado={pendiente}
                alElegir={(x) => guardar({ ...respuestas, verificaciones: { ...respuestas.verificaciones, [v.id]: x as "si" | "no" | "no_se" } })}
              />
            ))}
          </>
        )}

        {bloque?.preguntas.map((p) => (
          <Opciones
            key={p.id}
            enColumna
            nombre={p.id}
            pregunta={p.texto}
            opciones={[...p.opciones.map((t, i) => [String(i), t] as const), ["no_se", NO_SE] as const]}
            valor={respuestas.preguntas[p.id]?.toString()}
            bloqueado={pendiente}
            alElegir={(x) => guardar({ ...respuestas, preguntas: { ...respuestas.preguntas, [p.id]: x === "no_se" ? x : Number(x) } })}
          />
        ))}

        {paso.id === "solvencia" && <Solvencia valor={respuestas.solvencia} balance={balance} pendiente={pendiente} alGuardar={(solvencia) => guardar({ ...respuestas, solvencia })} />}

        {aviso && (
          <p role="alert" className="text-sm text-alerta">
            {aviso.mensaje}{" "}
            {aviso.conflicto && (
              <button type="button" onClick={() => window.location.reload()} className="underline">
                Recargar
              </button>
            )}
          </p>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-borde pt-4 text-sm">
          <button type="button" disabled={indice === 0 || pendiente} onClick={() => irA(indice - 1)} className="underline disabled:invisible">
            Anterior
          </button>
          <span className="text-xs text-tinta-suave">{pendiente ? "Guardando…" : "Se guarda al responder"}</span>
          {indice < pasos.length - 1 ? (
            <button type="button" disabled={pendiente} onClick={() => irA(indice + 1)} className="font-medium underline">
              Siguiente
            </button>
          ) : (
            <Link href={`/cliente/capital/${empresaId}/indice/${id}/resultado`} className="font-medium underline">
              Ver resultado
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}

function Opciones({
  nombre,
  pregunta,
  opciones,
  valor,
  bloqueado,
  enColumna = false,
  alElegir,
}: {
  nombre: string;
  pregunta: string;
  opciones: (readonly [string, string])[];
  valor?: string;
  bloqueado: boolean;
  enColumna?: boolean;
  alElegir: (v: string) => void;
}) {
  return (
    <fieldset disabled={bloqueado} className="text-sm">
      <legend className="text-base font-medium">{pregunta}</legend>
      <div className={`mt-2 flex gap-2 ${enColumna ? "flex-col" : "flex-wrap"}`}>
        {opciones.map(([id, texto]) => (
          <label key={id} className="flex cursor-pointer items-start gap-2 rounded-md border border-borde bg-white px-3 py-2 has-checked:border-tinta has-checked:bg-papel">
            <input type="radio" name={nombre} value={id} checked={valor === id} onChange={() => alElegir(id)} className="mt-0.5" />
            {texto}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Solvencia({ valor, balance, pendiente, alGuardar }: { valor: Respuestas["solvencia"]; balance: Balance | null; pendiente: boolean; alGuardar: (v: NonNullable<Respuestas["solvencia"]>) => void }) {
  const guardada = typeof valor === "object" ? valor : null;
  const [texto, setTexto] = useState(guardada ? guardada.puntaje.toLocaleString("es-CL") : "");
  const [periodos, setPeriodos] = useState<1 | 2>(guardada?.periodos ?? 2);
  const puntaje = leerMonto(texto);
  const valido = puntaje !== null && puntaje >= 0 && puntaje <= 100;
  return (
    <div className="space-y-5 text-sm">
      <p>
        {guardada
          ? `Guardado: ${guardada.puntaje.toLocaleString("es-CL")} de 100.`
          : valor === "sin_dato"
            ? "Elegiste seguir sin este dato: el resultado será parcial."
            : "Falta el puntaje de solidez financiera, de 0 a 100. Si no lo tienes, puedes seguir sin este dato."}
      </p>
      {balance && (
        <div className="rounded-md bg-papel p-4">
          <p>
            Tu Índice de solvencia al {balance.fecha} es <b>{balance.puntaje.toLocaleString("es-CL")}</b>.
          </p>
          <button
            type="button"
            disabled={pendiente}
            onClick={() => {
              setTexto(balance.puntaje.toLocaleString("es-CL"));
              setPeriodos(balance.periodos);
              alGuardar({ puntaje: balance.puntaje, periodos: balance.periodos });
            }}
            className="mt-3 rounded-md bg-tinta px-4 py-2 font-medium text-white disabled:opacity-50"
          >
            Usar este puntaje
          </button>
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (valido) alGuardar({ puntaje, periodos });
        }}
        className="flex flex-wrap items-end gap-3"
      >
        <label>
          <span className="font-medium">{balance ? "O escribe otro puntaje" : "Puntaje"}</span>
          <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={10} autoComplete="off" aria-invalid={texto !== "" && !valido} className="mt-1 block w-32 rounded-md border border-borde px-3 py-2 text-right" />
        </label>
        <label>
          <span className="font-medium">Años comparados</span>
          <select value={periodos} onChange={(e) => setPeriodos(Number(e.target.value) as 1 | 2)} className="mt-1 block rounded-md border border-borde bg-white px-3 py-2">
            <option value={2}>Dos</option>
            <option value={1}>Solo uno</option>
          </select>
        </label>
        <button disabled={pendiente || !valido} className="rounded-md border border-tinta px-4 py-2 font-medium disabled:opacity-50">
          Guardar
        </button>
      </form>
      {texto !== "" && !valido && <p className="text-alerta">Escribe un número de 0 a 100, con coma para los decimales.</p>}
      {valor !== "sin_dato" && (
        <button type="button" disabled={pendiente} onClick={() => alGuardar("sin_dato")} className="underline">
          Seguir sin este dato
        </button>
      )}
    </div>
  );
}
