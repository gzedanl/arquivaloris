import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Invitacion } from "@/app/cliente/Invitacion";
import { Cargando } from "@/components/Cargando";
import { almacenNegociabilidad } from "@/lib/negociabilidad/datos";
import { calcularNegociabilidad, RUTAS, type Resultado } from "@/lib/negociabilidad/motor";
import { exigirAccesoServicio } from "@/lib/servicios/acceso";
import { recomendarPorNegociabilidad } from "@/lib/servicios/recomendaciones";
import { COLOR_TONO } from "../../../../../solvencia/[empresaId]/estilos";

type Params = PageProps<"/cliente/capital/[empresaId]/indice/[diagnosticoId]/resultado">["params"];

export default function PaginaResultado({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({ params }: { params: Params }) {
  const { empresaId, diagnosticoId } = await params;
  const acceso = await exigirAccesoServicio(empresaId, "capital");
  const d = z.uuid().safeParse(diagnosticoId).success ? await almacenNegociabilidad().obtener(empresaId, diagnosticoId) : null;
  if (!d) notFound();
  const c = calcularNegociabilidad(d.modelo, d.respuestas, d.ruta);
  const cuestionario = `/cliente/capital/${empresaId}/indice/${d.id}`;
  return (
    <div className="space-y-8">
      <div>
        <Link href={`/cliente/capital/${empresaId}/indice`} className="text-sm text-tinta-suave hover:underline">
          ← Diagnósticos de {d.empresa}
        </Link>
        <h1 className="mt-2 font-serif text-3xl">{d.nombre}</h1>
        <p className="mt-1 text-sm text-tinta-suave">Índice de negociabilidad · {RUTAS[d.ruta]}</p>
      </div>
      {c.estado === "listo" ? (
        <Detalle r={c.resultado} simulador={`/cliente/capital/${empresaId}`} />
      ) : (
        <p className="rounded-lg border border-borde bg-white p-5">
          {c.estado === "incompleto"
            ? c.faltan === 1
              ? "Falta 1 respuesta para calcular el índice."
              : `Faltan ${c.faltan} respuestas para calcular el índice.`
            : `No se puede calcular: en ${c.bloques.join(" y ")} todas las respuestas son “No sé”. Hace falta al menos una.`}
        </p>
      )}
      {acceso.puedeEditar && (
        <Link href={cuestionario} className="inline-block text-sm underline">
          {c.estado === "incompleto" ? "Seguir respondiendo" : "Cambiar respuestas"}
        </Link>
      )}

      {c.estado === "listo" && <Invitacion empresaId={empresaId} recomendaciones={recomendarPorNegociabilidad(c.resultado, d.ruta)} />}
    </div>
  );
}

function Barra({ nombre, puntaje }: { nombre: string; puntaje: number }) {
  return (
    <li className="px-5 py-3 text-sm">
      <div className="flex justify-between gap-4">
        <span>{nombre}</span>
        <span className="font-medium tabular-nums">{puntaje}</span>
      </div>
      <div className="mt-2 h-2 rounded-full bg-papel" aria-hidden>
        <div className="h-full rounded-full bg-tinta" style={{ width: `${puntaje}%` }} />
      </div>
    </li>
  );
}

function Detalle({ r, simulador }: { r: Resultado; simulador: string }) {
  const color = COLOR_TONO[r.nivel.tono];
  return (
    <>
      <section className="rounded-lg border border-borde bg-white p-5">
        <div className="flex flex-wrap items-baseline gap-x-4">
          <p className={`font-serif text-6xl ${color}`}>{r.indice}</p>
          <p className="text-sm text-tinta-suave">de 100</p>
          <p className={`font-serif text-2xl ${color}`}>{r.nivel.nombre}</p>
        </div>
        <p className="mt-3 max-w-3xl">{r.nivel.descripcion}</p>
        <p className="mt-3 max-w-3xl text-sm text-tinta-suave">
          Confianza del resultado: {r.confianza.nivel.toLowerCase()} ({r.confianza.puntaje} de 100). Mide qué tan completa es la información, no la fortaleza de la empresa.
          {r.parcial && " El resultado es parcial porque no incluye la solidez financiera."}
        </p>
      </section>

      {r.condiciones.length > 0 && (
        <section>
          <h2 className="font-serif text-2xl">Para resolver antes de negociar</h2>
          <p className="mt-1 text-sm text-tinta-suave">No cambian el puntaje, pero pesan en la negociación.</p>
          <ul className="mt-3 space-y-3">
            {r.condiciones.map((c) => (
              <li key={c.titulo} className="rounded-lg border border-alerta bg-white p-4">
                <p className="font-medium text-alerta">{c.titulo}</p>
                <p className="mt-1 text-sm">{c.texto}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="font-serif text-2xl">Cómo se compone</h2>
        <div className="mt-3 grid items-start gap-6 lg:grid-cols-2">
          <div>
            <h3 className="mb-2 text-sm font-medium">
              Base de la empresa: {r.base}
              {r.opcionalidad.peso > 0 && ` (${100 - r.opcionalidad.peso}% del índice)`}
            </h3>
            <ul className="divide-y divide-borde rounded-lg border border-borde bg-white">
              {r.dimensiones.map((d) => (
                <Barra key={d.nombre} {...d} />
              ))}
            </ul>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-medium">
              {r.opcionalidad.peso > 0 ? `Margen para elegir (${r.opcionalidad.peso}% del índice)` : "Margen para elegir (no suma al índice)"}
            </h3>
            <ul className="rounded-lg border border-borde bg-white">
              <Barra nombre={r.opcionalidad.nombre} puntaje={r.opcionalidad.puntaje} />
            </ul>
          </div>
        </div>
      </section>

      <section>
        <h2 className="font-serif text-2xl">Dónde se pierde fuerza para negociar</h2>
        {r.debilidades.length === 0 ? (
          <p className="mt-2 text-sm">Ninguna respuesta quedó en los niveles más bajos.</p>
        ) : (
          <ol className="mt-3 space-y-3">
            {r.debilidades.map((d) => (
              <li key={d.tema} className="rounded-lg border border-borde bg-white p-5 text-sm">
                <p className="text-base font-medium">{d.tema}</p>
                <p className="mt-1">{d.noSabe ? "Respondiste que no tienes esta información. La otra parte también lo notará." : d.senal}</p>
                <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      ["Qué puede provocar", d.consecuencia],
                      ["Qué hacer ahora", d.accion],
                      ["Qué construir después", d.accionDeFondo],
                      ["Con qué demostrarlo", d.evidencia],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-tinta-suave">{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ol>
        )}
      </section>

      <p className="max-w-3xl text-sm text-tinta-suave">
        Se calcula con lo que la empresa declaró y es una guía, no una calificación crediticia ni una valorización. Para ver cuánto cuesta aceptar peores condiciones, usa el{" "}
        <Link href={simulador} className="underline">
          simulador
        </Link>
        .
      </p>
    </>
  );
}
