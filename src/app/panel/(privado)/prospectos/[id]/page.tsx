import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Cargando } from "@/components/Cargando";
import { Radar } from "@/components/Radar";
import { exigirEquipo } from "@/lib/auth";
import { almacenPanel } from "@/lib/datos";
import { NOMBRE_ESTADO, type EstadoComercial } from "@/lib/datos/tipos";
import { DATOS_BASICOS, PILARES, preguntaPorId } from "@/lib/diagnostico/preguntas";
import { guardarNotas } from "../../../acciones";
import { SelectorEstado } from "../../SelectorEstado";

export default function Ficha({ params }: PageProps<"/panel/prospectos/[id]">) {
  return (
    <div className="space-y-6">
      <Link href="/panel" className="text-sm text-tinta-suave hover:underline">
        ← Prospectos
      </Link>
      <Suspense fallback={<Cargando />}>
        <Contenido params={params} />
      </Suspense>
    </div>
  );
}

const fecha = (s: string) =>
  new Date(s).toLocaleString("es-CL", { timeZone: "America/Santiago", dateStyle: "medium", timeStyle: "short" });

async function Contenido({ params }: { params: PageProps<"/panel/prospectos/[id]">["params"] }) {
  await exigirEquipo();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const p = await almacenPanel().detalleProspecto(id);
  if (!p) notFound();
  const ultimo = p.diagnosticos[0];
  const ventas = DATOS_BASICOS.ventas.opciones.find((o) => o.id === p.tramoVentas)?.texto ?? "—";
  const clientes = DATOS_BASICOS.clientes.opciones.find((o) => o.id === p.tramoClientes)?.texto ?? "—";

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl">{p.empresa}</h1>
          <p className="text-sm text-tinta-suave">
            {p.rubro} · Ventas {ventas} · {clientes} clientes{p.sistema ? ` · Sistema: ${p.sistema}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link href={`/erp/empresas/${p.empresaId}`} className="text-sm underline">
            Abrir en el ERP
          </Link>
          <SelectorEstado empresaId={p.empresaId} estado={p.estado} />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-lg border border-borde bg-white p-5 text-sm">
          <h2 className="font-medium">Contacto</h2>
          <p className="mt-2">{p.contacto?.nombre}</p>
          {p.contacto?.cargo && <p className="text-tinta-suave">{p.contacto.cargo}</p>}
          <p>
            <a className="underline" href={`mailto:${p.contacto?.correo}`}>
              {p.contacto?.correo}
            </a>
          </p>
          <p>{p.contacto?.telefono}</p>
          {p.rut && <p className="text-tinta-suave">RUT {p.rut}</p>}
        </div>
        <div className="rounded-lg border border-borde bg-white p-5 md:col-span-2">
          <h2 className="text-sm font-medium">Notas</h2>
          <form action={guardarNotas.bind(null, p.empresaId)} className="mt-2 space-y-2">
            <textarea
              name="notas"
              defaultValue={p.notas ?? ""}
              rows={4}
              className="w-full rounded-md border border-borde px-3 py-2 text-sm"
              placeholder="Qué se conversó, próximos pasos…"
            />
            <button className="rounded-md bg-tinta px-4 py-1.5 text-sm text-white">Guardar notas</button>
          </form>
        </div>
      </div>

      {ultimo && (
        <section className="rounded-lg border border-borde bg-white p-5">
          <h2 className="font-serif text-xl">Último diagnóstico · {fecha(ultimo.createdAt)}</h2>
          <div className="mt-4 grid items-start gap-6 md:grid-cols-[360px_1fr]">
            <div>
              <div className="flex gap-6">
                <p>
                  <span className="block text-xs text-tinta-suave">Financiable</span>
                  <span className="font-serif text-4xl text-financiable">{ultimo.resultado.puntajes.financiable}</span>
                </p>
                <p>
                  <span className="block text-xs text-tinta-suave">Operable</span>
                  <span className="font-serif text-4xl text-operable">{ultimo.resultado.puntajes.operable}</span>
                </p>
              </div>
              <Radar indices={ultimo.resultado.indices} />
            </div>
            <div className="space-y-5 text-sm">
              <div>
                <h3 className="font-medium">Recomendación</h3>
                <ul className="mt-1 list-disc pl-5">
                  {ultimo.resultado.recomendaciones.map((r) => (
                    <li key={r.id}>{r.titulo}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="font-medium">Brechas ({ultimo.resultado.brechas.length})</h3>
                <ul className="mt-1 space-y-1">
                  {ultimo.resultado.brechas.map((b) => (
                    <li key={b.preguntaId}>
                      <span className="font-semibold text-alerta">{b.puntos}/5</span> {PILARES.find((x) => x.id === b.pilar)?.nombre}: {b.texto}
                    </li>
                  ))}
                </ul>
              </div>
              <details>
                <summary className="cursor-pointer font-medium">Respuestas</summary>
                <table className="mt-2 w-full">
                  <tbody>
                    {Object.entries(ultimo.respuestas.puntos).map(([qid, pts]) => {
                      const q = preguntaPorId.get(qid);
                      return (
                        <tr key={qid} className="border-b border-borde align-top">
                          <td className="py-1 pr-2 text-tinta-suave">{qid}</td>
                          <td className="py-1">
                            {q?.texto}
                            <p className="text-xs text-tinta-suave">{q?.opciones.find((o) => o.puntos === pts)?.texto}</p>
                          </td>
                          <td className="py-1 pl-2 text-right font-medium">{pts}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </details>
            </div>
          </div>
        </section>
      )}

      {p.diagnosticos.length > 1 && (
        <section className="text-sm">
          <h2 className="font-medium">Diagnósticos anteriores</h2>
          <ul className="mt-1">
            {p.diagnosticos.slice(1).map((d) => (
              <li key={d.id}>
                {fecha(d.createdAt)} · Financiable {d.resultado.puntajes.financiable} · Operable {d.resultado.puntajes.operable}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="text-sm">
        <h2 className="font-medium">Actividad</h2>
        <ul className="mt-1 space-y-1 text-tinta-suave">
          {p.actividad.map((a, i) => {
            const d = a.detalle as { de?: EstadoComercial; a?: EstadoComercial } | null;
            const texto =
              a.tipo === "estado" && d?.a ? `Estado: ${NOMBRE_ESTADO[d.de!] ?? d.de} → ${NOMBRE_ESTADO[d.a]}` : a.tipo === "diagnostico" ? "Completó un diagnóstico" : a.tipo === "solicitud_web" ? "Pidió una conversación desde la web" : a.tipo;
            return (
              <li key={i}>
                {fecha(a.fecha)} · {texto}
                {a.autor ? ` · ${a.autor}` : ""}
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
