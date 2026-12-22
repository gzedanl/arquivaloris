import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { fechaHoraChile } from "@/lib/erp/pipeline";
import { almacenMapas } from "@/lib/mapa/datos";
import { NOMBRE_NIVEL } from "@/lib/mapa/motor";
import { FormAccion } from "../../_componentes/Formularios";
import { publicarCuestionario } from "../acciones";

export default function CuestionarioMapa() {
  return (
    <div className="space-y-6">
      <Link href="/erp/servicios" className="text-sm text-tinta-suave hover:underline">
        ← Servicios
      </Link>
      <div>
        <h1 className="font-serif text-3xl">Cuestionario del Mapa de dependencias</h1>
        <p className="mt-1 max-w-3xl text-sm text-tinta-suave">
          Las preguntas, las reglas y los textos quedan guardados en la base del ERP. Cada archivo que subas es una versión nueva: los
          mapas ya creados siguen con la versión con que se respondieron.
        </p>
      </div>
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </div>
  );
}

async function Contenido() {
  await exigirEquipo();
  const vigente = await almacenMapas().cuestionarioVigente();
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <section className="space-y-4 rounded-lg border border-borde bg-white p-5 lg:col-span-2">
        {!vigente && <p className="text-sm">Aún no hay cuestionario. Mientras no subas uno, nadie puede crear mapas.</p>}
        {vigente && (
          <>
            <p className="text-sm text-tinta-suave">
              Versión {vigente.version}, publicada el {fechaHoraChile(vigente.createdAt)}
            </p>
            <h2 className="font-serif text-xl">Bloques</h2>
            <ol className="list-decimal space-y-1 pl-5 text-sm">
              {vigente.contenido.bloques.map((b) => (
                <li key={b.id}>
                  <b>{b.nombre}.</b> {b.pregunta}
                </li>
              ))}
            </ol>
            <h2 className="font-serif text-xl">Reglas</h2>
            <p className="text-sm text-tinta-suave">Se aplica la primera que calce.</p>
            <ol className="list-decimal space-y-1 pl-5 text-sm">
              {vigente.contenido.reglas.map((r, i) => (
                <li key={i}>
                  <b>{NOMBRE_NIVEL[r.nivel].uno}:</b>{" "}
                  {Object.entries(r.si)
                    .map(([k, v]) => `${k} ${v.join(" o ")}`)
                    .join(", ") || "todo lo demás"}
                </li>
              ))}
            </ol>
          </>
        )}
      </section>
      <section className="rounded-lg border border-borde bg-white p-5">
        <h2 className="mb-3 font-serif text-xl">Publicar una versión</h2>
        <FormAccion accion={publicarCuestionario} boton="Publicar" limpiar>
          <label className="block text-sm">
            Archivo .json
            <input name="archivo" type="file" accept=".json,application/json" required className="mt-1 block w-full text-sm" />
          </label>
        </FormAccion>
        {vigente && (
          <a
            href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(vigente.contenido, null, 2))}`}
            download={`cuestionario-mapa-v${vigente.version}.json`}
            className="mt-4 inline-block text-sm underline"
          >
            Descargar la versión vigente para editarla
          </a>
        )}
      </section>
    </div>
  );
}
