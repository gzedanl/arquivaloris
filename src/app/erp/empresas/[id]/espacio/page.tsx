import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Cargando } from "@/components/Cargando";
import { ParesEjes } from "@/components/ParesEjes";
import { exigirEquipo } from "@/lib/auth";
import { almacenErp } from "@/lib/erp/datos";
import { NOMBRE_ESTADO_REQ } from "@/lib/erp/mesa";
import { hoyChile } from "@/lib/erp/pipeline";
import { INFO_EJE, NOMBRE_ARQUITECTURA, promedios, type PuntajeEje } from "@/lib/espacio/ejes";
import { almacenEspacio } from "@/lib/espacio";
import { Campo, claseInput } from "../../../_componentes/Campos";
import { BotonResultado, FormResultado } from "../../../_componentes/FormResultado";
import { agregarAcuerdo, borrarAcuerdo, cambiarAcuerdo, guardarEje, mostrarRequerimiento } from "./acciones";

export default function EspacioEquipo({ params }: PageProps<"/erp/empresas/[id]/espacio">) {
  return (
    <div className="space-y-6">
      <Suspense fallback={<Cargando />}>
        <Contenido params={params} />
      </Suspense>
    </div>
  );
}

const Tarjeta = ({ titulo, nota, children }: { titulo: string; nota?: string; children: React.ReactNode }) => (
  <section className="rounded-lg border border-borde bg-white p-5">
    <h2 className="font-serif text-xl">{titulo}</h2>
    {nota && <p className="mb-3 mt-1 text-sm text-tinta-suave">{nota}</p>}
    {children}
  </section>
);

async function Contenido({ params }: { params: PageProps<"/erp/empresas/[id]/espacio">["params"] }) {
  await exigirEquipo();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const espacio = almacenEspacio();
  const [f, ejes, acuerdos, reqs] = await Promise.all([almacenErp().ficha(id), espacio.ejes(id), espacio.acuerdos(id), espacio.requerimientos(id)]);
  if (!f) notFound();
  const conPuntaje: PuntajeEje[] = ejes.filter((e) => e.puntaje !== null).map((e) => ({ eje: e.eje, puntaje: e.puntaje!, hallazgo: e.hallazgo }));
  const prom = promedios(conPuntaje);
  const activos = reqs.filter((r) => !r.archivado);

  return (
    <>
      <Link href={`/erp/empresas/${id}`} className="text-sm text-tinta-suave hover:underline">
        ← Ficha de {f.nombre}
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl">Espacio del cliente</h1>
          <p className="text-sm text-tinta-suave">
            {f.nombre}. Aquí decides qué ve el cliente en su espacio. Nada se le muestra hasta que lo marcas.
          </p>
        </div>
        <Link href={`/cliente/espacio/${id}`} className="rounded-md bg-tinta px-4 py-1.5 text-sm font-medium text-white">
          Ver como cliente
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta
          titulo="Seis ejes"
          nota={`${NOMBRE_ARQUITECTURA.financiable} ${prom.financiable ?? "–"} · ${NOMBRE_ARQUITECTURA.operable} ${prom.operable ?? "–"} (de 1 a 5). Solo los marcados como visibles aparecen al cliente.`}
        >
          <ParesEjes ejes={conPuntaje} />
          <div className="mt-4 space-y-3">
            {ejes.map((e) => (
              <details key={e.eje} className="rounded-md border border-borde px-4 py-3">
                <summary className="cursor-pointer text-sm">
                  <span className="font-medium">{INFO_EJE[e.eje].nombre}</span>{" "}
                  <span className="text-tinta-suave">
                    · {e.puntaje ? `${e.puntaje}/5` : "sin puntaje"} · {e.publicado ? "visible al cliente" : "solo el equipo"}
                  </span>
                </summary>
                <p className="mt-2 text-xs text-tinta-suave">{INFO_EJE[e.eje].pregunta}</p>
                <FormResultado accion={guardarEje.bind(null, id, e.eje)} boton="Guardar" className="mt-2 space-y-3">
                  <Campo etiqueta="Puntaje (1 no existe, 5 sale solo y se puede demostrar)">
                    <select name="puntaje" defaultValue={e.puntaje ?? ""} className={claseInput}>
                      <option value="">Sin puntaje</option>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </Campo>
                  <Campo etiqueta="Hallazgo, en palabras del cliente">
                    <textarea name="hallazgo" rows={3} maxLength={1000} defaultValue={e.hallazgo ?? ""} className={claseInput} />
                  </Campo>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="publicado" defaultChecked={e.publicado} className="h-4 w-4 accent-[var(--color-acento)]" />
                    Mostrar al cliente
                  </label>
                </FormResultado>
              </details>
            ))}
          </div>
        </Tarjeta>

        <div className="space-y-4">
          <Tarjeta titulo="Requerimientos que ve el cliente" nota="Vienen de la Mesa de trabajo de sus encargos. El cliente entrega el enlace desde su espacio y el requerimiento pasa a Recibido.">
            {activos.length === 0 ? (
              <p className="text-sm text-tinta-suave">Esta empresa no tiene requerimientos en la Mesa de trabajo.</p>
            ) : (
              <ul className="divide-y divide-borde">
                {activos.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span className="min-w-0 flex-1 basis-56">
                      {r.codigo} · {r.descripcion}
                      <span className="block text-xs text-tinta-suave">
                        {r.encargo} · {NOMBRE_ESTADO_REQ[r.estado]}
                      </span>
                    </span>
                    <BotonResultado accion={mostrarRequerimiento.bind(null, r.id, !r.visibleCliente)}>{r.visibleCliente ? "Ocultar al cliente" : "Mostrar al cliente"}</BotonResultado>
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>

          <Tarjeta titulo="Acuerdos de reunión">
            <FormResultado accion={agregarAcuerdo.bind(null, id)} boton="Agregar acuerdo" className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
                <Campo etiqueta="Fecha">
                  <input type="date" name="fecha" required defaultValue={hoyChile()} className={claseInput} />
                </Campo>
                <Campo etiqueta="Acuerdo">
                  <input name="texto" required maxLength={1000} className={claseInput} placeholder="El cliente envía la cartola antes del viernes" />
                </Campo>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="visible" defaultChecked className="h-4 w-4 accent-[var(--color-acento)]" />
                Mostrar al cliente
              </label>
            </FormResultado>
            {acuerdos.length > 0 && (
              <ul className="mt-4 divide-y divide-borde">
                {acuerdos.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                    <span className="w-24 shrink-0 text-tinta-suave">{a.fecha}</span>
                    <span className="min-w-0 flex-1 basis-48">
                      {a.texto}
                      {!a.visibleCliente && <span className="ml-2 text-xs text-tinta-suave">(solo el equipo)</span>}
                    </span>
                    <BotonResultado accion={cambiarAcuerdo.bind(null, a.id, !a.visibleCliente)}>{a.visibleCliente ? "Ocultar" : "Mostrar"}</BotonResultado>
                    <BotonResultado accion={borrarAcuerdo.bind(null, a.id)} confirmar="¿Borrar?" peligro>
                      Borrar
                    </BotonResultado>
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>
        </div>
      </div>
      <p className="text-xs text-tinta-suave">
        Para que una persona del cliente entre, dale acceso desde el cuadro Servicios de la ficha. Quien tenga rol de dueño o editor puede entregar documentos; un lector solo mira.
      </p>
    </>
  );
}
