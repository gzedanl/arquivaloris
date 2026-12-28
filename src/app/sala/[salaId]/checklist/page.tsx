import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { contextoInterno, puedeEditar } from "@/lib/sala/acceso";
import { calcularSemaforo } from "@/lib/sala/calculos";
import { listarCarpetasYDocumentos, listarChecklist, type ItemChecklist } from "@/lib/sala/datos";
import { ESTADOS_CHECKLIST, ESTADOS_CLIENTE, PILARES_SALA, TEMAS_SALA, type PilarSala } from "@/lib/sala/plantilla";
import { agregarItem, guardarItem } from "../../acciones";
import { FormAccion, claseCampo, claseEtiqueta } from "../../_componentes/Formularios";
import { EstadoItem, Luz } from "../../_componentes/Insignias";

export default function Checklist({ params }: PageProps<"/sala/[salaId]/checklist">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({ params }: { params: PageProps<"/sala/[salaId]/checklist">["params"] }) {
  const { salaId } = await params;
  const { sala, rol } = await contextoInterno(salaId);
  const [items, { documentos }] = await Promise.all([listarChecklist(sala.id), listarCarpetasYDocumentos(sala.id)]);
  const semaforo = calcularSemaforo(items, sala.umbralApertura);
  const docs = documentos.filter((d) => !d.archivado).map((d) => ({ id: d.id, nombre: d.nombre }));
  const nombreDoc = new Map(docs.map((d) => [d.id, d.nombre]));
  const editable = puedeEditar(rol);

  return (
    <div className="space-y-8">
      <p className="text-sm text-tinta-suave">
        El cliente marca cada ítem como <b>entregado</b> y enlaza su documento; la consultora lo revisa y lo <b>aprueba</b>. El
        semáforo cuenta solo lo aprobado.
      </p>
      {(Object.keys(PILARES_SALA) as PilarSala[]).map((pilar) => {
        const delPilar = items.filter((i) => i.pilar === pilar);
        const sp = semaforo.pilares.find((p) => p.pilar === pilar)!;
        return (
          <section key={pilar} className="rounded-lg border border-borde bg-white">
            <header className="flex items-center justify-between border-b border-borde px-4 py-3">
              <h2 className="font-serif text-xl">{PILARES_SALA[pilar]}</h2>
              <span className="flex items-center gap-2 text-sm text-tinta-suave">
                <Luz color={sp.color} /> {sp.porcentaje}% · {sp.aprobados}/{sp.total}
              </span>
            </header>
            <ul className="divide-y divide-borde">
              {delPilar.map((it) => (
                <Item key={it.id} it={it} salaId={sala.id} rol={rol} editable={editable} docs={docs} nombreDoc={nombreDoc} />
              ))}
            </ul>
          </section>
        );
      })}

      {rol === "equipo" && (
        <section className="rounded-lg border border-borde bg-white p-5">
          <h2 className="font-serif text-xl">Agregar ítem</h2>
          <FormAccion accion={agregarItem.bind(null, sala.id)} boton="Agregar" className="mt-3 grid gap-3 sm:grid-cols-4">
            <label className={`${claseEtiqueta} sm:col-span-2`}>
              Ítem
              <input name="titulo" required maxLength={300} className={claseCampo} />
            </label>
            <label className={claseEtiqueta}>
              Pilar
              <select name="pilar" className={claseCampo}>
                {Object.entries(PILARES_SALA).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className={claseEtiqueta}>
              Tema
              <select name="tema" className={claseCampo}>
                {Object.entries(TEMAS_SALA).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </FormAccion>
        </section>
      )}
    </div>
  );
}

function Item({
  it,
  salaId,
  rol,
  editable,
  docs,
  nombreDoc,
}: {
  it: ItemChecklist;
  salaId: string;
  rol: string;
  editable: boolean;
  docs: { id: string; nombre: string }[];
  nombreDoc: Map<string, string>;
}) {
  const esEquipo = rol === "equipo";
  const revisado = it.estado === "aprobado" || it.estado === "no_aplica";
  const estados = esEquipo ? Object.keys(ESTADOS_CHECKLIST) : ESTADOS_CLIENTE;
  const vencido = it.fechaCompromiso && !revisado && it.fechaCompromiso < new Date().toISOString().slice(0, 10);
  return (
    <li className="px-4 py-3">
      <details>
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1">
          <EstadoItem estado={it.estado} texto={ESTADOS_CHECKLIST[it.estado]} />
          <span className="order-first basis-full font-medium md:order-none md:flex-1 md:basis-0">{it.titulo}</span>
          <span className="text-xs text-tinta-suave">{TEMAS_SALA[it.tema]}</span>
          <span className="text-xs text-tinta-suave">{it.responsable ?? "Sin responsable"}</span>
          {it.fechaCompromiso && (
            <span className={`text-xs ${vencido ? "text-alerta" : "text-tinta-suave"}`}>
              {new Date(`${it.fechaCompromiso}T12:00:00`).toLocaleDateString("es-CL")}
            </span>
          )}
        </summary>
        <div className="mt-3 space-y-2 pl-1 text-sm">
          {it.detalle && <p className="text-tinta-suave">{it.detalle}</p>}
          {it.documentoId && <p>Documento: {nombreDoc.get(it.documentoId) ?? "—"}</p>}
          {it.comentarioRevision && <p className="rounded bg-acento/10 p-2">Consultora: {it.comentarioRevision}</p>}
          {editable && (
            <FormAccion accion={guardarItem.bind(null, salaId, it.id)} boton="Guardar" className="grid gap-3 sm:grid-cols-4">
              <label className={claseEtiqueta}>
                Estado
                {!esEquipo && revisado ? (
                  <>
                    <input type="hidden" name="estado" value="pendiente" />
                    <p className="mt-2 text-xs text-tinta-suave">Revisado por la consultora</p>
                  </>
                ) : (
                  <select name="estado" defaultValue={it.estado} className={claseCampo}>
                    {estados.map((e) => (
                      <option key={e} value={e}>
                        {ESTADOS_CHECKLIST[e as keyof typeof ESTADOS_CHECKLIST]}
                      </option>
                    ))}
                  </select>
                )}
              </label>
              <label className={claseEtiqueta}>
                Responsable
                <input name="responsable" defaultValue={it.responsable ?? ""} maxLength={120} className={claseCampo} />
              </label>
              <label className={claseEtiqueta}>
                Fecha comprometida
                <input name="fecha" type="date" defaultValue={it.fechaCompromiso ?? ""} className={claseCampo} />
              </label>
              <label className={claseEtiqueta}>
                Documento
                <select name="documentoId" defaultValue={it.documentoId ?? ""} className={claseCampo}>
                  <option value="">—</option>
                  {docs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nombre}
                    </option>
                  ))}
                </select>
              </label>
              {esEquipo && (
                <label className={`${claseEtiqueta} sm:col-span-4`}>
                  Comentario de revisión (lo ve el cliente)
                  <textarea name="comentario" defaultValue={it.comentarioRevision ?? ""} maxLength={2000} rows={2} className={claseCampo} />
                </label>
              )}
            </FormAccion>
          )}
        </div>
      </details>
    </li>
  );
}
