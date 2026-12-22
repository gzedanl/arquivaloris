import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { fechaHoraChile } from "@/lib/erp/pipeline";
import { almacenSolvencia } from "@/lib/solvencia/datos";
import { NOMBRE_INDICADOR, NOMBRE_TENDENCIA, RAZONES, TENDENCIAS, type Modelo } from "@/lib/solvencia/motor";
import { FormAccion } from "../../_componentes/Formularios";
import { publicarModeloSolvencia } from "../acciones";

export default function ModeloSolvencia() {
  return (
    <div className="space-y-6">
      <Link href="/erp/servicios" className="text-sm text-tinta-suave hover:underline">
        ← Servicios
      </Link>
      <div>
        <h1 className="font-serif text-3xl">Modelo del Índice de solvencia</h1>
        <p className="mt-1 max-w-3xl text-sm text-tinta-suave">
          Los pesos, los tramos, las alertas y los textos quedan guardados en la base del ERP. Cada archivo que subas es una versión nueva: los
          balances ya guardados siguen con la versión con que se calcularon.
        </p>
      </div>
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </div>
  );
}

const num = (n: number) => n.toLocaleString("es-CL");

function describirTramos(tramos: Modelo["indicadores"]["ventas_activos"]["tramos"]) {
  return tramos.map((t) => `${t.hasta === null ? "más" : `${t.incluye ? "hasta" : "menos de"} ${num(t.hasta)}`}: ${num(t.puntos)}`).join(" · ");
}

async function Contenido() {
  await exigirEquipo();
  const vigente = await almacenSolvencia().modeloVigente();
  const m = vigente?.contenido;
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <section className="space-y-4 rounded-lg border border-borde bg-white p-5 text-sm lg:col-span-2">
        {!vigente && <p>Aún no hay modelo. Mientras no subas uno, nadie puede calcular el índice.</p>}
        {vigente && m && (
          <>
            <p className="text-tinta-suave">
              Versión {vigente.version}, publicada el {fechaHoraChile(vigente.createdAt)}
            </p>
            <h2 className="font-serif text-xl">Indicadores y puntos</h2>
            <ul className="space-y-2">
              {RAZONES.map((id) => {
                const c = m.indicadores[id];
                return (
                  <li key={id}>
                    <b>{NOMBRE_INDICADOR[id]}</b>, peso {num(c.peso)}
                    <br />
                    {describirTramos(c.tramos)}
                    {"sinPasivos" in c && ` · sin deudas de corto plazo: ${num(c.sinPasivos)}`}
                  </li>
                );
              })}
              <li>
                <b>{NOMBRE_INDICADOR.tendencia}</b>, peso {num(m.indicadores.tendencia.peso)}
                <br />
                {TENDENCIAS.map((t) => `${NOMBRE_TENDENCIA[t]}: ${num(m.indicadores.tendencia.puntos[t])}`).join(" · ")}
              </li>
            </ul>
            <h2 className="font-serif text-xl">Niveles</h2>
            <ol className="list-decimal space-y-1 pl-5">
              {m.niveles.map((n) => (
                <li key={n.id}>
                  <b>{n.nombre}</b>, hasta {num(n.hasta)}. {n.descripcion}
                </li>
              ))}
            </ol>
            <h2 className="font-serif text-xl">Alertas</h2>
            <ul className="list-disc space-y-1 pl-5">
              {m.alertas.map((a) => (
                <li key={a.titulo}>
                  <b>{a.titulo}:</b> {NOMBRE_INDICADOR[a.indicador].toLowerCase()} menor que {num(a.menorQue)}. Nivel máximo:{" "}
                  {m.niveles.find((n) => n.id === a.nivelMaximo)!.nombre}.
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <section className="rounded-lg border border-borde bg-white p-5">
        <h2 className="mb-3 font-serif text-xl">Publicar una versión</h2>
        <FormAccion accion={publicarModeloSolvencia} boton="Publicar" limpiar>
          <label className="block text-sm">
            Archivo .json
            <input name="archivo" type="file" accept=".json,application/json" required className="mt-1 block w-full text-sm" />
          </label>
        </FormAccion>
        {vigente && (
          <a
            href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(vigente.contenido, null, 2))}`}
            download={`modelo-solvencia-v${vigente.version}.json`}
            className="mt-4 inline-block text-sm underline"
          >
            Descargar la versión vigente para editarla
          </a>
        )}
      </section>
    </div>
  );
}
