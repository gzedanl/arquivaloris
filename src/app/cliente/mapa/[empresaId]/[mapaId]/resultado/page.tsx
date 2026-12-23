import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Invitacion } from "@/app/cliente/Invitacion";
import { Cargando } from "@/components/Cargando";
import { almacenMapas } from "@/lib/mapa/datos";
import { calcularMapa, NIVELES, NOMBRE_NIVEL, type Cuestionario, type DependenciaClasificada, type Nivel } from "@/lib/mapa/motor";
import { exigirAccesoServicio } from "@/lib/servicios/acceso";
import { recomendarPorMapa } from "@/lib/servicios/recomendaciones";

const COLOR: Record<Nivel, { texto: string; borde: string }> = {
  critica: { texto: "text-alerta", borde: "border-alerta" },
  relevante: { texto: "text-financiable", borde: "border-financiable" },
  controlada: { texto: "text-operable", borde: "border-operable" },
  por_verificar: { texto: "text-tinta-suave", borde: "border-gris-marca" },
};

export default function Resultado({ params }: PageProps<"/cliente/mapa/[empresaId]/[mapaId]/resultado">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({ params }: { params: PageProps<"/cliente/mapa/[empresaId]/[mapaId]/resultado">["params"] }) {
  const { empresaId, mapaId } = await params;
  const acceso = await exigirAccesoServicio(empresaId, "mapa");
  const mapa = z.uuid().safeParse(mapaId).success ? await almacenMapas().obtener(empresaId, mapaId) : null;
  if (!mapa) notFound();
  const c = mapa.cuestionario;
  const r = calcularMapa(c, mapa.respuestas);
  const faltan = r.totalBloques - r.respondidos;

  return (
    <div className="space-y-8">
      <div>
        <Link href={`/cliente/mapa/${empresaId}`} className="text-sm text-tinta-suave hover:underline">
          ← Mapas de {mapa.empresa}
        </Link>
        <h1 className="mt-2 font-serif text-3xl">{mapa.nombre}</h1>
        <p className="mt-1 text-sm text-tinta-suave">
          {r.respondidos} de {r.totalBloques} bloques respondidos.{" "}
          {acceso.puedeEditar && (
            <Link href={`/cliente/mapa/${empresaId}/${mapa.id}`} className="underline">
              {faltan ? "Seguir respondiendo" : "Cambiar respuestas"}
            </Link>
          )}
        </p>
        {faltan > 0 && <p className="mt-2 text-sm text-alerta">Resultado parcial: los bloques sin responder no cuentan.</p>}
      </div>

      <dl className="grid grid-cols-2 gap-4 rounded-lg border border-borde bg-white p-5 sm:grid-cols-4">
        {NIVELES.map((n) => (
          <div key={n} className="flex flex-col-reverse">
            <dt className="text-sm">{r.conteo[n] === 1 ? NOMBRE_NIVEL[n].uno : NOMBRE_NIVEL[n].varios}</dt>
            <dd className={`font-serif text-4xl ${COLOR[n].texto}`}>{r.conteo[n]}</dd>
          </div>
        ))}
      </dl>

      {r.prioridades.length > 0 && (
        <section>
          <h2 className="font-serif text-2xl">Por dónde empezar</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5">
            {r.prioridades.map((p) => (
              <li key={p.id}>{p.texto}</li>
            ))}
          </ol>
        </section>
      )}

      <section>
        <h2 className="font-serif text-2xl">El mapa</h2>
        <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {c.bloques.map((b) => (
            <li key={b.id} className="rounded-lg border border-borde bg-white p-4">
              <h3 className="font-medium">{b.nombre}</h3>
              {!mapa.respuestas[b.id] && <p className="mt-2 text-sm text-tinta-suave">Sin responder</p>}
              {mapa.respuestas[b.id]?.length === 0 && <p className="mt-2 text-sm text-tinta-suave">Sin dependencias</p>}
              <ul className="mt-2 space-y-2 text-sm">
                {r.dependencias
                  .filter((d) => d.bloque === b.id)
                  .map((d) => (
                    <li key={d.id}>
                      <a href={`#${d.id}`} className="hover:underline">
                        {d.elemento}
                      </a>{" "}
                      <span className={`font-medium ${COLOR[d.nivel].texto}`}>{NOMBRE_NIVEL[d.nivel].uno}</span>
                    </li>
                  ))}
              </ul>
            </li>
          ))}
        </ul>
      </section>

      {r.dependencias.length > 0 && (
        <section>
          <h2 className="font-serif text-2xl">Cada dependencia</h2>
          <ul className="mt-3 space-y-4">
            {r.dependencias.map((d) => (
              <Detalle key={d.id} d={d} c={c} />
            ))}
          </ul>
        </section>
      )}

      {r.respondidos > 0 && <Invitacion empresaId={empresaId} recomendaciones={recomendarPorMapa(r)} />}
    </div>
  );
}

function Detalle({ d, c }: { d: DependenciaClasificada; c: Cuestionario }) {
  const tiempo = (id: string) => c.opciones.tiempos.find((t) => t.id === id)?.texto ?? "No sé";
  const datos: [string, string][] = [
    [c.preguntas.funcion, d.funcion],
    [c.preguntas.importancia, c.opciones.importancia[d.importancia]],
    [c.preguntas.alternativa, c.opciones.alternativa[d.alternativa]],
  ];
  if (d.alternativa === "si" && d.capacidad && d.preparacion)
    datos.push([c.preguntas.capacidad, c.opciones.capacidad[d.capacidad]], [c.preguntas.preparacion, c.opciones.preparacion[d.preparacion]]);
  datos.push([c.preguntas.recuperacion, tiempo(d.recuperacion)], [c.preguntas.tolerancia, tiempo(d.tolerancia)]);
  return (
    <li id={d.id} className="scroll-mt-4 rounded-lg border border-borde bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-serif text-xl">{d.elemento}</h3>
        <span className={`rounded border px-2 py-0.5 text-xs font-medium ${COLOR[d.nivel].texto} ${COLOR[d.nivel].borde}`}>{NOMBRE_NIVEL[d.nivel].uno}</span>
      </div>
      {d.interpretacion && <p className="mt-2">{d.interpretacion}</p>}
      {d.nivel !== "controlada" && <p className="mt-2 font-medium">{d.preguntaEstrategica}</p>}
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer underline">Ver las respuestas</summary>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2">
          {datos.map(([p, v]) => (
            <div key={p}>
              <dt className="text-tinta-suave">{p}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </details>
    </li>
  );
}
