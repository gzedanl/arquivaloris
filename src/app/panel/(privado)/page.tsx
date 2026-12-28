import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { almacenPanel } from "@/lib/datos";
import { NOMBRE_ESTADO, type FilaProspecto } from "@/lib/datos/tipos";
import { DATOS_BASICOS } from "@/lib/diagnostico/preguntas";
import { SelectorEstado } from "./SelectorEstado";

export default function Prospectos() {
  return (
    <div className="space-y-8">
      <h1 className="font-serif text-3xl">Prospectos</h1>
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </div>
  );
}

const ORDEN_TAMANO: Record<string, number> = { grande: 4, mediana: 3, pequena: 2, micro: 1, nd: 0 };
const nombreVentas = (id: string | null) =>
  DATOS_BASICOS.ventas.opciones.find((o) => o.id === id)?.texto.split(" (")[0] ?? "—";

/** Primero los calificados; luego por tamaño (mayor primero) y por puntaje (más bajo = más necesidad). */
function ordenar(a: FilaProspecto, b: FilaProspecto) {
  if (a.calificado !== b.calificado) return a.calificado ? -1 : 1;
  const t = (ORDEN_TAMANO[b.tramoVentas ?? "nd"] ?? 0) - (ORDEN_TAMANO[a.tramoVentas ?? "nd"] ?? 0);
  if (t) return t;
  const min = (f: FilaProspecto) => Math.min(f.puntajeFinanciable ?? 100, f.puntajeOperable ?? 100);
  return min(a) - min(b);
}

async function Contenido() {
  await exigirEquipo();
  const almacen = almacenPanel();
  const [filas, m] = await Promise.all([almacen.listarProspectos(), almacen.metricas(30)]);
  const ordenadas = [...filas].sort(ordenar);
  const tasa = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

  return (
    <>
      <section>
        <h2 className="text-sm font-medium uppercase tracking-wider text-tinta-suave">Últimos 30 días</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { t: "Visitas", v: m.visitas, s: "" },
            { t: "Empezaron", v: m.inicios, s: tasa(m.inicios, m.visitas) + " de visitas" },
            { t: "Respuestas completas", v: m.completados, s: tasa(m.completados, m.inicios) + " de inicios" },
            { t: "Informes enviados", v: m.informes, s: tasa(m.informes, m.completados) + " de completas" },
            { t: "Reuniones logradas", v: m.reuniones, s: "reunión, propuesta o cliente" },
          ].map((k) => (
            <div key={k.t} className="rounded-lg border border-borde bg-white p-4">
              <p className="text-xs text-tinta-suave">{k.t}</p>
              <p className="font-serif text-3xl">{k.v}</p>
              {k.s && <p className="text-xs text-tinta-suave">{k.s}</p>}
            </div>
          ))}
        </div>
      </section>

      <section className="overflow-x-auto rounded-lg border border-borde bg-white">
        {ordenadas.length === 0 ? (
          <p className="p-8 text-center text-sm text-tinta-suave">
            Aún no hay prospectos. Aparecen aquí cuando alguien completa el diagnóstico y pide su informe.
          </p>
        ) : (
          <table className="tarjetas compacta w-full text-sm">
            <thead className="border-b border-borde text-left text-xs uppercase tracking-wider text-tinta-suave">
              <tr>
                <th className="px-4 py-3">Empresa</th>
                <th className="px-4 py-3">Contacto</th>
                <th className="px-4 py-3">Ventas</th>
                <th className="px-4 py-3 text-right">Financiable</th>
                <th className="px-4 py-3 text-right">Operable</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Fecha</th>
              </tr>
            </thead>
            <tbody>
              {ordenadas.map((f) => (
                <tr key={f.empresaId} className="border-b border-borde last:border-0 hover:bg-papel/60">
                  <td className="px-4 py-3">
                    <Link href={`/panel/prospectos/${f.empresaId}`} className="font-medium hover:underline">
                      {f.empresa}
                    </Link>
                    {f.calificado && (
                      <span className="ml-2 rounded bg-acento/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-acento">
                        Calificado
                      </span>
                    )}
                    <p className="text-xs text-tinta-suave">{f.rubro}</p>
                  </td>
                  <td data-t="Contacto" className="px-4 py-3">
                    {f.contacto?.nombre ?? "—"}
                    {f.contacto?.correo && <p className="text-xs wrap-anywhere text-tinta-suave">{f.contacto.correo}</p>}
                  </td>
                  <td data-t="Ventas" className="px-4 py-3">{nombreVentas(f.tramoVentas)}</td>
                  <td data-t="Financiable" className="px-4 py-3 text-right font-medium text-financiable">{f.puntajeFinanciable ?? "—"}</td>
                  <td data-t="Operable" className="px-4 py-3 text-right font-medium text-operable">{f.puntajeOperable ?? "—"}</td>
                  <td data-t="Estado" className="px-4 py-3">
                    <SelectorEstado empresaId={f.empresaId} estado={f.estado} />
                  </td>
                  <td data-t="Fecha" className="px-4 py-3 text-xs text-tinta-suave">
                    {new Date(f.fecha).toLocaleDateString("es-CL", { timeZone: "America/Santiago" })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <p className="text-xs text-tinta-suave">
        Estados: {Object.values(NOMBRE_ESTADO).join(" → ")}. El orden pone primero a los calificados, luego a las empresas más grandes y con
        menor puntaje.
      </p>
    </>
  );
}
