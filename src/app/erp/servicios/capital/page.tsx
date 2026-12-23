import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { fechaHoraChile } from "@/lib/erp/pipeline";
import { almacenNegociabilidad } from "@/lib/negociabilidad/datos";
import { FormAccion } from "../../_componentes/Formularios";
import { publicarModeloNegociabilidad } from "../acciones";

export default function ModeloNegociabilidad() {
  return (
    <div className="space-y-6">
      <Link href="/erp/servicios" className="text-sm text-tinta-suave hover:underline">
        ← Servicios
      </Link>
      <div>
        <h1 className="font-serif text-3xl">Cuestionario del Índice de negociabilidad</h1>
        <p className="mt-1 max-w-3xl text-sm text-tinta-suave">
          Las preguntas, los puntajes, los pesos y los textos quedan guardados en la base del ERP. Cada archivo que subas es una versión nueva: los
          diagnósticos ya creados siguen con la suya.
        </p>
      </div>
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </div>
  );
}

const num = (n: number) => n.toLocaleString("es-CL");

async function Contenido() {
  await exigirEquipo();
  const vigente = await almacenNegociabilidad().modeloVigente();
  const m = vigente?.contenido;
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <section className="space-y-4 rounded-lg border border-borde bg-white p-5 text-sm lg:col-span-2">
        {!vigente && <p>Aún no hay cuestionario. Mientras no subas uno, nadie puede calcular el índice.</p>}
        {vigente && m && (
          <>
            <p className="text-tinta-suave">
              Versión {vigente.version}, publicada el {fechaHoraChile(vigente.createdAt)}
            </p>
            {m.bloques.map((b) => (
              <div key={b.id}>
                <h2 className="font-serif text-xl">{b.nombre}</h2>
                <p className="text-tinta-suave">{b.id === m.opcionalidad.bloque ? `Aporta el ${num(m.opcionalidad.peso)}% del índice` : `Peso ${num(b.peso)} dentro de la base`}</p>
                <ol className="mt-2 space-y-2">
                  {m.preguntas
                    .filter((p) => p.bloque === b.id)
                    .map((p) => (
                      <li key={p.id}>
                        <b>
                          {p.id}. {p.texto}
                        </b>{" "}
                        Peso {num(p.peso)}
                        <br />
                        {p.opciones.map((o) => `${o.texto}: ${num(o.puntos)}`).join(" · ")}
                      </li>
                    ))}
                </ol>
              </div>
            ))}
            <p>La solidez financiera pesa {num(m.solvencia.peso)} dentro de la base. {m.solvencia.desdeBalance ? "Se ofrece usar el puntaje del Índice de solvencia." : "Se escribe a mano."}</p>
            <h2 className="font-serif text-xl">Verificaciones previas</h2>
            <ul className="list-disc space-y-1 pl-5">
              {m.verificaciones.map((v) => (
                <li key={v.id}>{v.pregunta}</li>
              ))}
            </ul>
            <h2 className="font-serif text-xl">Niveles</h2>
            <ol className="list-decimal space-y-1 pl-5">
              {m.niveles.map((n) => (
                <li key={n.id}>
                  <b>{n.nombre}</b>, hasta {num(n.hasta)}. {n.descripcion}
                </li>
              ))}
            </ol>
          </>
        )}
      </section>
      <section className="self-start rounded-lg border border-borde bg-white p-5">
        <h2 className="mb-3 font-serif text-xl">Publicar una versión</h2>
        <FormAccion accion={publicarModeloNegociabilidad} boton="Publicar" limpiar>
          <label className="block text-sm">
            Archivo .json
            <input name="archivo" type="file" accept=".json,application/json" required className="mt-1 block w-full text-sm" />
          </label>
        </FormAccion>
        {vigente && (
          <a
            href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(vigente.contenido, null, 2))}`}
            download={`cuestionario-negociabilidad-v${vigente.version}.json`}
            className="mt-4 inline-block text-sm underline"
          >
            Descargar la versión vigente para editarla
          </a>
        )}
      </section>
    </div>
  );
}
