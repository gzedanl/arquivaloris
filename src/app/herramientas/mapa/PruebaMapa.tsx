"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { Cuestionario } from "@/app/cliente/mapa/[empresaId]/[mapaId]/Cuestionario";
import { COLOR_NIVEL } from "@/app/cliente/mapa/[empresaId]/estilos";
import { Cargando } from "@/components/Cargando";
import type { ResumenMapa } from "@/lib/gratis/resumen";
import { NIVELES, NOMBRE_NIVEL, type Cuestionario as Contenido, type Respuestas } from "@/lib/mapa/motor";
import { verResumenMapa } from "../acciones";
import { Registro } from "../Registro";

type Props = Pick<Contenido, "bloques" | "preguntas" | "opciones"> & { modelo: number };

const sinCambios = () => () => {};
function leer(clave: string): string {
  try {
    return sessionStorage.getItem(clave) ?? "{}";
  } catch {
    return "{}";
  }
}

/** Lo respondido vive en sessionStorage: sobrevive a recargar la página y se borra al cerrar la pestaña. */
export function PruebaMapa(props: Props) {
  // Con otra versión del cuestionario se empieza de nuevo: los bloques pueden ser otros
  const clave = `arq-mapa-v${props.modelo}`;
  const guardado = useSyncExternalStore(sinCambios, () => leer(clave), () => null);
  return guardado === null ? <Cargando /> : <Prueba {...props} clave={clave} iniciales={JSON.parse(guardado) as Respuestas} />;
}

function Prueba({ clave, iniciales, bloques, preguntas, opciones }: Props & { clave: string; iniciales: Respuestas }) {
  const [respuestas, setRespuestas] = useState(iniciales);
  const [resumen, setResumen] = useState<ResumenMapa | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const hay = Object.keys(respuestas).length > 0;

  const ver = () =>
    iniciar(async () => {
      try {
        const r = await verResumenMapa(respuestas);
        setError(r.ok ? null : r.mensaje);
        if (r.ok) setResumen(r.resumen);
      } catch {
        setError("No se pudo calcular. Revisa tu conexión e inténtalo de nuevo.");
      }
    });

  return (
    <div className="space-y-6">
      {/* Sigue montado bajo el resultado: volver a responder no pierde el lugar */}
      <div hidden={resumen !== null} className="space-y-6">
        <Cuestionario
          version={0}
          iniciales={iniciales}
          bloques={bloques}
          preguntas={preguntas}
          opciones={opciones}
          guardar={async (_version, r) => {
            try {
              sessionStorage.setItem(clave, JSON.stringify(r));
            } catch {
              // Navegador sin almacenamiento: igual se puede terminar sin recargar
            }
            setRespuestas(r);
            return { ok: true, version: 0 };
          }}
          final={<span className="text-tinta-suave">Este es el último bloque</span>}
        />
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" disabled={!hay || pendiente} onClick={ver} className="rounded-md bg-tinta px-5 py-2.5 font-medium text-white disabled:opacity-50">
            {pendiente ? "Calculando…" : "Ver mi resultado"}
          </button>
          <p className="text-sm text-tinta-suave">{hay ? "Puedes verlo aunque te falten bloques." : "Responde al menos un bloque."}</p>
          {error && (
            <p role="alert" className="text-sm text-alerta">
              {error}
            </p>
          )}
        </div>
      </div>
      {resumen && (
        <>
          <section aria-live="polite" className="rounded-lg border border-borde bg-white p-5">
            <h2 className="font-serif text-2xl">
              {resumen.debil ? (
                <>
                  Tu punto más débil es <span className={COLOR_NIVEL[resumen.debil.nivel].texto}>{resumen.debil.elemento}</span>
                </>
              ) : (
                "No encontramos dependencias sin controlar"
              )}
            </h2>
            <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {NIVELES.map((n) => (
                <div key={n} className="flex flex-col-reverse">
                  <dt className="text-sm">{resumen.conteo[n] === 1 ? NOMBRE_NIVEL[n].uno : NOMBRE_NIVEL[n].varios}</dt>
                  <dd className={`font-serif text-4xl ${COLOR_NIVEL[n].texto}`}>{resumen.conteo[n]}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-sm text-tinta-suave">
              {resumen.respondidos} de {resumen.total} bloques respondidos.{" "}
              <button type="button" onClick={() => setResumen(null)} className="underline">
                {resumen.respondidos < resumen.total ? "Seguir respondiendo" : "Cambiar respuestas"}
              </button>
            </p>
          </section>
          <Registro herramienta="mapa" datos={respuestas} titulo="Ve el mapa completo" bajada="Con tu cuenta gratis ves cada dependencia explicada, por dónde empezar y qué servicio te conviene. Tus respuestas quedan guardadas." />
        </>
      )}
    </div>
  );
}
