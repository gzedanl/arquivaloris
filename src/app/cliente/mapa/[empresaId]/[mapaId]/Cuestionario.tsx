"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import type { Cuestionario as Contenido, Dependencia, Respuestas } from "@/lib/mapa/motor";
import { guardarRespuestas } from "../acciones";

const claseCampo = "mt-1 w-full rounded-md border border-borde bg-white px-3 py-2";

interface Props extends Pick<Contenido, "bloques" | "preguntas" | "opciones"> {
  empresaId: string;
  mapaId: string;
  version: number;
  iniciales: Respuestas;
}

export function Cuestionario({ empresaId, mapaId, version: versionInicial, iniciales, bloques, preguntas, opciones }: Props) {
  const [respuestas, setRespuestas] = useState(iniciales);
  const [version, setVersion] = useState(versionInicial);
  // Al volver, abre el primer bloque sin responder
  const [indice, setIndice] = useState(() => Math.max(0, bloques.findIndex((b) => !iniciales[b.id])));
  const [editando, setEditando] = useState<Dependencia | "nueva" | null>(null);
  const [aviso, setAviso] = useState<{ mensaje: string; conflicto: boolean } | null>(null);
  const [pendiente, iniciar] = useTransition();

  const bloque = bloques[indice];
  const lista = respuestas[bloque.id];
  const respondidos = bloques.filter((b) => respuestas[b.id]).length;

  /** La pantalla cambia solo cuando el servidor confirma: lo que se ve es lo que quedó guardado. */
  function guardar(deBloque: Dependencia[] | undefined, despues?: () => void) {
    const nuevas = { ...respuestas };
    if (deBloque) nuevas[bloque.id] = deBloque;
    else delete nuevas[bloque.id];
    iniciar(async () => {
      try {
        const r = await guardarRespuestas(empresaId, mapaId, version, nuevas);
        if (!r.ok) return setAviso(r);
        setAviso(null);
        setRespuestas(nuevas);
        setVersion(r.version);
        despues?.();
      } catch {
        setAviso({ mensaje: "No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.", conflicto: false });
      }
    });
  }

  function irA(i: number) {
    setIndice(i);
    setEditando(null);
    setAviso(null);
  }

  return (
    <div className="grid items-start gap-6 md:grid-cols-[14rem_1fr]">
      <nav aria-label="Bloques" className="rounded-lg border border-borde bg-white p-3">
        <p className="px-2 pb-2 text-xs text-tinta-suave" aria-live="polite">
          {respondidos} de {bloques.length} respondidos
        </p>
        <ol className="flex flex-wrap gap-1 md:block md:space-y-1">
          {bloques.map((b, i) => (
            <li key={b.id}>
              <button
                type="button"
                onClick={() => irA(i)}
                disabled={pendiente}
                aria-current={i === indice ? "step" : undefined}
                className={`flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-sm ${i === indice ? "bg-tinta text-white" : "hover:bg-papel"}`}
              >
                <span>{b.nombre}</span>
                {respuestas[b.id] && <span className="text-xs">{respuestas[b.id].length || "ninguna"}</span>}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <section className="space-y-5 rounded-lg border border-borde bg-white p-5">
        <div>
          <h2 className="font-serif text-2xl">{bloque.nombre}</h2>
          <p className="mt-1">{bloque.pregunta}</p>
        </div>

        {lista && lista.length > 0 && (
          <ul className="divide-y divide-borde border-y border-borde text-sm">
            {lista.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="min-w-0 flex-1 basis-48">
                  <b>{d.elemento}</b>
                  <span className="block text-tinta-suave">{d.funcion}</span>
                </span>
                <span className="flex gap-4">
                  <button type="button" disabled={pendiente} onClick={() => setEditando(d)} aria-label={`Editar ${d.elemento}`} className="underline">
                    Editar
                  </button>
                  <button
                    type="button"
                    disabled={pendiente}
                    // Al quitar la última, el bloque vuelve a quedar sin responder: "ninguna" hay que decirlo
                    onClick={() => guardar(lista.length > 1 ? lista.filter((x) => x.id !== d.id) : undefined, () => setEditando(null))}
                    aria-label={`Quitar ${d.elemento}`}
                    className="text-alerta underline"
                  >
                    Quitar
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
        {lista?.length === 0 && !editando && <p className="text-sm text-tinta-suave">Respondiste que no hay dependencias en este bloque.</p>}

        {editando ? (
          <FormDependencia
            key={editando === "nueva" ? "nueva" : editando.id}
            inicial={editando === "nueva" ? null : editando}
            ejemplo={bloque.ejemplo}
            preguntas={preguntas}
            opciones={opciones}
            pendiente={pendiente}
            alCancelar={() => setEditando(null)}
            alGuardar={(d) => {
              const previas = lista ?? [];
              guardar(previas.some((x) => x.id === d.id) ? previas.map((x) => (x.id === d.id ? d : x)) : [...previas, d], () => setEditando(null));
            }}
          />
        ) : (
          <div className="flex flex-wrap gap-3">
            <button type="button" disabled={pendiente} onClick={() => setEditando("nueva")} className="rounded-md bg-tinta px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
              {lista?.length ? "Agregar otra" : "Agregar una dependencia"}
            </button>
            {!lista && (
              <button type="button" disabled={pendiente} onClick={() => guardar([])} className="rounded-md border border-tinta px-4 py-2 text-sm font-medium disabled:opacity-50">
                No hay ninguna
              </button>
            )}
          </div>
        )}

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

        {!editando && (
          <div className="flex items-center justify-between gap-3 border-t border-borde pt-4 text-sm">
            <button type="button" disabled={indice === 0 || pendiente} onClick={() => irA(indice - 1)} className="underline disabled:invisible">
              Anterior
            </button>
            {indice < bloques.length - 1 ? (
              <button type="button" disabled={pendiente} onClick={() => irA(indice + 1)} className="font-medium underline">
                Siguiente
              </button>
            ) : (
              <Link href={`/cliente/mapa/${empresaId}/${mapaId}/resultado`} className="font-medium underline">
                Ver resultado
              </Link>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function FormDependencia({
  inicial,
  ejemplo,
  preguntas,
  opciones,
  pendiente,
  alGuardar,
  alCancelar,
}: Pick<Contenido, "preguntas" | "opciones"> & {
  inicial: Dependencia | null;
  ejemplo: string;
  pendiente: boolean;
  alGuardar: (d: Dependencia) => void;
  alCancelar: () => void;
}) {
  const [id] = useState(() => inicial?.id ?? crypto.randomUUID());
  const [alternativa, setAlternativa] = useState<string>(inicial?.alternativa ?? "");
  const tiempos = [...opciones.tiempos.map((t) => [t.id, t.texto] as const), ["no_se", "No sé"] as const];

  return (
    <form
      onSubmit={(e) => {
        // Sin `action`: así React no vacía el formulario si el guardado falla
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const v = (k: string) => String(f.get(k) ?? "").trim();
        alGuardar({
          id,
          elemento: v("elemento"),
          funcion: v("funcion"),
          importancia: v("importancia"),
          alternativa: v("alternativa"),
          capacidad: v("capacidad") || null,
          preparacion: v("preparacion") || null,
          recuperacion: v("recuperacion"),
          tolerancia: v("tolerancia"),
        } as Dependencia);
      }}
      className="space-y-5 rounded-md bg-papel p-4 text-sm"
    >
      <label className="block">
        <span className="font-medium">{preguntas.elemento}</span>
        <input name="elemento" required maxLength={200} pattern=".*\S.*" defaultValue={inicial?.elemento} placeholder={ejemplo} className={claseCampo} />
      </label>
      <label className="block">
        <span className="font-medium">{preguntas.funcion}</span>
        <input name="funcion" required maxLength={300} pattern=".*\S.*" defaultValue={inicial?.funcion} className={claseCampo} />
      </label>
      <Opciones nombre="importancia" pregunta={preguntas.importancia} opciones={Object.entries(opciones.importancia)} valor={inicial?.importancia} />
      <Opciones nombre="alternativa" pregunta={preguntas.alternativa} opciones={Object.entries(opciones.alternativa)} valor={inicial?.alternativa} alCambiar={setAlternativa} />
      {alternativa === "si" && (
        <>
          <Opciones nombre="capacidad" pregunta={preguntas.capacidad} opciones={Object.entries(opciones.capacidad)} valor={inicial?.capacidad} />
          <Opciones nombre="preparacion" pregunta={preguntas.preparacion} opciones={Object.entries(opciones.preparacion)} valor={inicial?.preparacion} />
        </>
      )}
      <Opciones nombre="recuperacion" pregunta={preguntas.recuperacion} opciones={tiempos} valor={inicial?.recuperacion} />
      <Opciones nombre="tolerancia" pregunta={preguntas.tolerancia} opciones={tiempos} valor={inicial?.tolerancia} />
      <div className="flex items-center gap-4">
        <button disabled={pendiente} className="rounded-md bg-tinta px-4 py-2 font-medium text-white disabled:opacity-50">
          {pendiente ? "Guardando…" : "Guardar"}
        </button>
        <button type="button" disabled={pendiente} onClick={alCancelar} className="underline">
          Cancelar
        </button>
      </div>
    </form>
  );
}

function Opciones({
  nombre,
  pregunta,
  opciones,
  valor,
  alCambiar,
}: {
  nombre: string;
  pregunta: string;
  opciones: (readonly [string, string])[];
  valor?: string | null;
  alCambiar?: (v: string) => void;
}) {
  return (
    <fieldset>
      <legend className="font-medium">{pregunta}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {opciones.map(([id, texto]) => (
          <label key={id} className="flex cursor-pointer items-center gap-2 rounded-md border border-borde bg-white px-3 py-2 has-checked:border-tinta">
            <input type="radio" name={nombre} value={id} required defaultChecked={valor === id} onChange={() => alCambiar?.(id)} />
            {texto}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
