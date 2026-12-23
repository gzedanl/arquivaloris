import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { almacenPropuestas } from "@/lib/erp/datos";
import { formatoUf, hoyChile } from "@/lib/erp/pipeline";
import { COLOR_ESTADO } from "../_componentes/estilos";
import { estadoVisible, NOMBRE_ESTADO_PROPUESTA, totalesPropuesta } from "@/lib/erp/propuestas";

export default function Propuestas() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-3xl">Propuestas</h1>
        <Link href="/erp/propuestas/nueva" className="rounded-md bg-tinta px-4 py-2 text-sm font-medium text-white">
          Nueva propuesta
        </Link>
      </div>
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </div>
  );
}


async function Contenido() {
  await exigirEquipo();
  const lista = await almacenPropuestas().listar({});
  const hoy = hoyChile();
  const enviadas = lista.filter((p) => estadoVisible(p, hoy) === "enviada");
  const aceptadas = lista.filter((p) => p.estado === "aceptada");
  const respondidas = lista.filter((p) => p.estado === "aceptada" || p.estado === "rechazada").length;
  const suma = (xs: typeof lista) => xs.reduce((s, p) => s + totalesPropuesta(p.items).contratoUf, 0);

  return (
    <>
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[
          { t: "Esperando respuesta", v: `${enviadas.length}`, s: formatoUf(suma(enviadas)) },
          { t: "Aceptadas", v: `${aceptadas.length}`, s: formatoUf(suma(aceptadas)) },
          { t: "Tasa de aceptación", v: respondidas ? `${Math.round((aceptadas.length / respondidas) * 100)}%` : "—", s: `de ${respondidas} respondidas` },
        ].map((k) => (
          <div key={k.t} className="rounded-lg border border-borde bg-white p-4">
            <p className="text-xs text-tinta-suave">{k.t}</p>
            <p className="font-serif text-2xl">{k.v}</p>
            <p className="text-xs text-tinta-suave">{k.s}</p>
          </div>
        ))}
      </section>
      <section className="overflow-x-auto rounded-lg border border-borde bg-white">
        {lista.length === 0 ? (
          <p className="p-8 text-center text-sm text-tinta-suave">Aún no hay propuestas.</p>
        ) : (
          <table className="tarjetas w-full text-sm">
            <thead className="border-b border-borde text-left text-xs uppercase tracking-wider text-tinta-suave">
              <tr>
                <th className="px-4 py-3">N°</th>
                <th className="px-4 py-3">Empresa y título</th>
                <th className="px-4 py-3 text-right">Comprometido</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Seguimiento</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((p) => {
                const e = estadoVisible(p, hoy);
                const t = totalesPropuesta(p.items);
                return (
                  <tr key={p.id} className="border-b border-borde last:border-0 hover:bg-papel/60">
                    <td data-t="N°" className="px-4 py-3 text-tinta-suave">{p.numero}</td>
                    <td className="px-4 py-3">
                      <Link href={`/erp/propuestas/${p.id}`} className="font-medium hover:underline">
                        {p.empresa}
                      </Link>
                      <p className="text-xs text-tinta-suave">{p.titulo}</p>
                    </td>
                    <td data-t="Comprometido" className="px-4 py-3 text-right">
                      {formatoUf(t.contratoUf)}
                      {t.exitoPct.length > 0 && <p className="text-xs text-tinta-suave">+ {t.exitoPct.join(" + ")}% éxito</p>}
                    </td>
                    <td data-t="Estado" className="px-4 py-3">
                      <span className={`rounded px-2 py-0.5 text-xs font-medium ${COLOR_ESTADO[e]}`}>{NOMBRE_ESTADO_PROPUESTA[e]}</span>
                    </td>
                    <td data-t="Seguimiento" className="px-4 py-3 text-xs text-tinta-suave">
                      {p.estado === "enviada" ? (p.vistaAt ? "El cliente la abrió" : "Aún no la abre") : p.aceptada ? `Aceptó ${p.aceptada.nombre}` : ""}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
