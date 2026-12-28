import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { contextoSala } from "@/lib/sala/acceso";
import { listarCarpetasYDocumentos, listarPreguntas, terminosParaInversionista } from "@/lib/sala/datos";
import { textoNda } from "@/lib/sala/nda";
import { aceptarNda, preguntar } from "../../acciones";
import { FormAccion, claseCampo } from "../../_componentes/Formularios";
import { esPdf, fechaHora, tamano } from "../../_componentes/formato";
import { Terminos } from "../../_componentes/Terminos";

export default function PortalInversionista({ params }: PageProps<"/sala/[salaId]/inversionista">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({ params }: { params: PageProps<"/sala/[salaId]/inversionista">["params"] }) {
  const { salaId } = await params;
  const ctx = await contextoSala(salaId);
  if (ctx.rol !== "inversionista") redirect(`/sala/${salaId}`);
  const { acceso } = ctx;

  if (!acceso.ndaAceptado) {
    return (
      <section className="max-w-3xl rounded-lg border border-borde bg-white p-6">
        <h2 className="font-serif text-2xl">Acuerdo de confidencialidad</h2>
        <p className="mt-1 text-sm text-tinta-suave">Para ver la sala debes aceptar este acuerdo. Versión {acceso.ndaVersionVigente}.</p>
        <div className="mt-4 max-h-96 space-y-3 overflow-y-auto rounded border border-borde bg-papel p-4 text-sm leading-relaxed">
          {textoNda(acceso.empresa).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
        <FormAccion accion={aceptarNda.bind(null, salaId)} boton="Acepto y entro a la sala" className="mt-5 space-y-3 text-sm">
          <input type="hidden" name="version" value={acceso.ndaVersionVigente} />
          <label className="block">
            Tu nombre completo
            <input name="nombre" required minLength={3} maxLength={200} defaultValue={acceso.nombre} className={claseCampo} />
          </label>
          <label className="flex items-start gap-2">
            <input type="checkbox" name="acepto" required className="mt-1" />
            <span>
              Leí y acepto el acuerdo de confidencialidad. Entiendo que mis accesos quedan registrados y que los documentos llevan una marca
              de agua con mi correo.
            </span>
          </label>
        </FormAccion>
      </section>
    );
  }

  const [{ carpetas, documentos }, preguntas, terminos] = await Promise.all([
    listarCarpetasYDocumentos(salaId),
    listarPreguntas(salaId),
    terminosParaInversionista(salaId),
  ]);
  const mias = preguntas.filter((p) => p.inversionistaId === acceso.inversionistaId);
  const compartidas = preguntas.filter((p) => p.inversionistaId !== acceso.inversionistaId);

  return (
    <div className="space-y-8">
      <p className="text-sm text-tinta-suave">
        Los documentos llevan una marca de agua con tu correo. {acceso.puedeDescargar ? "Puedes descargarlos." : "La descarga no está habilitada."}
      </p>
      {terminos && <Terminos terminos={terminos.terminos} moneda={terminos.moneda} />}
      {documentos.length === 0 && <p className="rounded-lg border border-borde bg-white p-5 text-sm">Aún no hay documentos publicados.</p>}
      {carpetas.map((c) => {
        const docs = documentos.filter((d) => d.carpetaId === c.id && d.versiones.length > 0);
        if (docs.length === 0) return null;
        return (
          <section key={c.id} className="rounded-lg border border-borde bg-white">
            <h2 className="border-b border-borde px-4 py-3 font-medium">{c.nombre}</h2>
            <ul className="divide-y divide-borde">
              {docs.map((d) => {
                const v = d.versiones[0];
                return (
                  <li key={d.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                    <span className="basis-full md:flex-1 md:basis-0">
                      <span className="font-medium">{d.nombre}</span>
                      {d.descripcion && <span className="block text-xs text-tinta-suave">{d.descripcion}</span>}
                    </span>
                    <span className="text-xs text-tinta-suave">
                      v{v.numero} · {tamano(v.bytes)} · {fechaHora(v.createdAt)}
                    </span>
                    {esPdf(v) && (
                      <Link href={`/sala/${salaId}/ver/${v.id}`} className="rounded-md bg-tinta px-3 py-1 text-xs font-medium text-white">
                        Ver
                      </Link>
                    )}
                    {acceso.puedeDescargar && (
                      <a href={`/api/sala/archivo/${v.id}?modo=descargar`} className="text-xs underline">
                        Descargar
                      </a>
                    )}
                    {!esPdf(v) && !acceso.puedeDescargar && <span className="text-xs text-tinta-suave">Solo con descarga habilitada</span>}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      <section className="space-y-3">
        <h2 className="font-serif text-2xl">Preguntas</h2>
        <FormAccion accion={preguntar.bind(null, salaId)} boton="Enviar pregunta" className="rounded-lg border border-borde bg-white p-4">
          <textarea name="texto" required minLength={3} maxLength={4000} rows={3} placeholder="Escribe tu pregunta" className={claseCampo} />
        </FormAccion>
        {mias.map((p) => (
          <article key={p.id} className="rounded-lg border border-borde bg-white p-4 text-sm">
            <p className="text-xs text-tinta-suave">Tu pregunta · {fechaHora(p.createdAt)}</p>
            <p className="mt-1 whitespace-pre-wrap font-medium">{p.texto}</p>
            {p.respuesta ? (
              <p className="mt-2 whitespace-pre-wrap rounded bg-papel p-3">{p.respuesta}</p>
            ) : (
              <p className="mt-2 text-xs text-acento">Pendiente de respuesta</p>
            )}
          </article>
        ))}
        {compartidas.length > 0 && (
          <>
            <h3 className="pt-2 text-sm font-medium uppercase tracking-wider text-tinta-suave">Respuestas para todos los inversionistas</h3>
            {compartidas.map((p) => (
              <article key={p.id} className="rounded-lg border border-borde bg-white p-4 text-sm">
                <p className="whitespace-pre-wrap font-medium">{p.texto}</p>
                <p className="mt-2 whitespace-pre-wrap rounded bg-papel p-3">{p.respuesta}</p>
              </article>
            ))}
          </>
        )}
      </section>
    </div>
  );
}
