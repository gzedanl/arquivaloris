import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { contextoInterno, puedeEditar, veRonda } from "@/lib/sala/acceso";
import { listarInversionistas, listarPreguntas, type Pregunta } from "@/lib/sala/datos";
import { preguntar, responder } from "../../acciones";
import { FormAccion, claseCampo, claseEtiqueta } from "../../_componentes/Formularios";
import { fechaHora } from "../../_componentes/formato";

export default function Preguntas({ params }: PageProps<"/sala/[salaId]/preguntas">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({ params }: { params: PageProps<"/sala/[salaId]/preguntas">["params"] }) {
  const { salaId } = await params;
  const { sala, rol } = await contextoInterno(salaId);
  const [preguntas, invs] = await Promise.all([listarPreguntas(sala.id), veRonda(rol) ? listarInversionistas(sala.id) : Promise.resolve([])]);
  const nombre = new Map(invs.map((i) => [i.id, i.organizacion ? `${i.nombre} (${i.organizacion})` : i.nombre]));
  const quien = (id: string) => nombre.get(id) ?? `Inversionista ${id.slice(0, 4).toUpperCase()}`;
  const pendientes = preguntas.filter((p) => !p.respuesta);
  const respondidas = preguntas.filter((p) => p.respuesta);
  const editable = puedeEditar(rol);

  return (
    <div className="space-y-8">
      <p className="text-sm text-tinta-suave">
        Cada inversionista ve sus propias preguntas. Marca una respuesta como <b>compartida</b> para que la vean todos los inversionistas
        habilitados (sin decir quién preguntó), o enlaza una pregunta repetida con la que ya se contestó para no responder dos veces.
      </p>

      <section className="space-y-3">
        <h2 className="font-serif text-xl">Por responder ({pendientes.length})</h2>
        {pendientes.length === 0 && <p className="text-sm text-tinta-suave">No hay preguntas pendientes.</p>}
        {pendientes.map((p) => (
          <Tarjeta key={p.id} p={p} quien={quien(p.inversionistaId)} salaId={sala.id} editable={editable} respondidas={respondidas} />
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="font-serif text-xl">Respondidas ({respondidas.length})</h2>
        {respondidas.map((p) => (
          <Tarjeta key={p.id} p={p} quien={quien(p.inversionistaId)} salaId={sala.id} editable={editable} respondidas={respondidas} />
        ))}
      </section>

      {rol === "equipo" && invs.length > 0 && (
        <section className="rounded-lg border border-borde bg-white p-5">
          <h2 className="font-serif text-xl">Registrar una pregunta recibida por otro medio</h2>
          <FormAccion accion={preguntar.bind(null, sala.id)} boton="Registrar" className="mt-3 grid gap-3 sm:grid-cols-3">
            <label className={claseEtiqueta}>
              Inversionista
              <select name="inversionistaId" className={claseCampo}>
                {invs.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className={`${claseEtiqueta} sm:col-span-2`}>
              Pregunta
              <textarea name="texto" required minLength={3} maxLength={4000} rows={2} className={claseCampo} />
            </label>
          </FormAccion>
        </section>
      )}
    </div>
  );
}

function Tarjeta({
  p,
  quien,
  salaId,
  editable,
  respondidas,
}: {
  p: Pregunta;
  quien: string;
  salaId: string;
  editable: boolean;
  respondidas: Pregunta[];
}) {
  const otras = respondidas.filter((r) => r.id !== p.id);
  return (
    <article className="rounded-lg border border-borde bg-white p-4 text-sm">
      <p className="text-xs text-tinta-suave">
        {quien} · {fechaHora(p.createdAt)}
        {p.compartida && " · compartida con todos"}
        {p.igualA && " · repetida"}
      </p>
      <p className="mt-1 whitespace-pre-wrap font-medium">{p.texto}</p>
      {p.respuesta && !editable && <p className="mt-2 whitespace-pre-wrap rounded bg-papel p-3">{p.respuesta}</p>}
      {editable && (
        <FormAccion accion={responder.bind(null, salaId, p.id)} boton={p.respuesta ? "Actualizar respuesta" : "Responder"} className="mt-3 space-y-2">
          <textarea name="respuesta" defaultValue={p.respuesta ?? ""} maxLength={8000} rows={3} className={claseCampo} placeholder="Respuesta" />
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="flex items-center gap-2">
              <input type="checkbox" name="compartida" defaultChecked={p.compartida} /> Compartir con todos los inversionistas
            </label>
            {otras.length > 0 && (
              <label className="flex max-w-full flex-wrap items-center gap-2">
                Igual a
                <select name="igualA" defaultValue={p.igualA ?? ""} className="w-72 max-w-full rounded border border-borde px-2 py-1">
                  <option value="">—</option>
                  {otras.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.texto.slice(0, 80)}
                    </option>
                  ))}
                </select>
                <span className="text-tinta-suave">(si dejas la respuesta vacía, se copia)</span>
              </label>
            )}
          </div>
        </FormAccion>
      )}
    </article>
  );
}
