import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Invitacion } from "@/app/cliente/Invitacion";
import { Cargando } from "@/components/Cargando";
import { hoyChile } from "@/lib/erp/pipeline";
import { formatoMonto } from "@/lib/montos";
import { exigirAccesoServicio } from "@/lib/servicios/acceso";
import { fechaInicio } from "@/lib/servicios/catalogo";
import { recomendarPorSolvencia } from "@/lib/servicios/recomendaciones";
import { almacenSolvencia } from "@/lib/solvencia/datos";
import { calcularSolvencia, CIFRAS, formatoPuntaje, MONEDAS } from "@/lib/solvencia/motor";
import { FormBalance } from "../Controles";
import { COLOR_TONO } from "../estilos";

export default function Resultado({ params }: PageProps<"/cliente/solvencia/[empresaId]/[evaluacionId]">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({ params }: { params: PageProps<"/cliente/solvencia/[empresaId]/[evaluacionId]">["params"] }) {
  const { empresaId, evaluacionId } = await params;
  const acceso = await exigirAccesoServicio(empresaId, "solvencia");
  const e = z.uuid().safeParse(evaluacionId).success ? await almacenSolvencia().obtener(empresaId, evaluacionId) : null;
  if (!e) notFound();
  const r = calcularSolvencia(e.modelo, e.cifras);
  const color = COLOR_TONO[r.nivel.tono];

  return (
    <div className="space-y-8">
      <div>
        <Link href={`/cliente/solvencia/${empresaId}`} className="text-sm text-tinta-suave hover:underline">
          ← Balances de {e.empresa}
        </Link>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
          <h1 className="font-serif text-3xl">Índice de solvencia al {fechaInicio(e.corte)}</h1>
          <a href={`/cliente/solvencia/${empresaId}/${e.id}/informe`} className="rounded-md border border-tinta px-4 py-1.5 text-sm font-medium">
            Descargar PDF
          </a>
        </div>
      </div>

      <section className="rounded-lg border border-borde bg-white p-5">
        <div className="flex flex-wrap items-baseline gap-x-4">
          <p className={`font-serif text-6xl ${color}`}>{formatoPuntaje(r.puntaje)}</p>
          <p className="text-sm text-tinta-suave">de 100</p>
          <p className={`font-serif text-2xl ${color}`}>{r.nivel.nombre}</p>
        </div>
        <p className="mt-3 max-w-3xl">{r.nivel.descripcion}</p>
        {r.nivelSinAlertas && (
          <p className="mt-3 max-w-3xl text-sm text-tinta-suave">
            Por puntaje sería “{r.nivelSinAlertas.nombre}”, pero {r.alertas.length === 1 ? "la alerta de abajo limita" : "las alertas de abajo limitan"} el nivel.
          </p>
        )}
      </section>

      {r.alertas.length > 0 && (
        <section>
          <h2 className="font-serif text-2xl">Alertas</h2>
          <ul className="mt-3 space-y-3">
            {r.alertas.map((a) => (
              <li key={a.titulo} className="rounded-lg border border-alerta bg-white p-4">
                <p className="font-medium text-alerta">{a.titulo}</p>
                <p className="mt-1 text-sm">{a.texto}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="font-serif text-2xl">Cómo se compone</h2>
        <ul className="mt-3 divide-y divide-borde rounded-lg border border-borde bg-white">
          {r.indicadores.map((i) => (
            <li key={i.id} className="grid gap-x-6 gap-y-2 px-5 py-4 sm:grid-cols-[1fr_12rem]">
              <div>
                <p className="font-medium">
                  {i.nombre}: {i.valor}
                </p>
                <p className="text-sm text-tinta-suave">{i.descripcion}</p>
              </div>
              <div className="self-center">
                <p className="text-sm sm:text-right">{formatoPuntaje(i.puntos)} de 100</p>
                <div className="mt-1 h-2 rounded bg-borde" aria-hidden="true">
                  <div className="h-2 rounded bg-tinta" style={{ width: `${i.puntos}%` }} />
                </div>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-tinta-suave">No todos los indicadores pesan lo mismo en el puntaje. El resultado es una referencia y no reemplaza una revisión de los estados financieros.</p>
      </section>

      <section>
        <h2 className="font-serif text-2xl">Cifras usadas</h2>
        <p className="text-sm text-tinta-suave">{MONEDAS[e.moneda]}</p>
        <dl className="mt-3 grid gap-x-8 rounded-lg border border-borde bg-white px-5 py-2 text-sm sm:grid-cols-2">
          {CIFRAS.map((c) => {
            const v = e.cifras[c.id];
            return (
              <div key={c.id} className="flex justify-between gap-4 py-2">
                <dt className="text-tinta-suave">{c.nombre}</dt>
                <dd className="tabular-nums">{v === null ? "Sin dato" : formatoMonto(v)}</dd>
              </div>
            );
          })}
        </dl>
        {acceso.puedeEditar && (
          <details className="mt-4 rounded-lg border border-borde bg-white p-5">
            <summary className="cursor-pointer text-sm underline">Corregir las cifras</summary>
            <div className="mt-4">
              <FormBalance empresaId={empresaId} hoy={hoyChile()} inicial={{ id: e.id, corte: e.corte, moneda: e.moneda, cifras: e.cifras }} />
            </div>
          </details>
        )}
      </section>

      <Invitacion empresaId={empresaId} recomendaciones={recomendarPorSolvencia(r)} />
    </div>
  );
}
