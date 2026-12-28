import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { formatoMoneda } from "@/lib/erp/cobranza";
import { almacenEncargos, almacenSupuestos } from "@/lib/erp/datos";
import { calcularSupuesto } from "@/lib/erp/supuestos";
import { ufDeHoy } from "@/lib/erp/uf";
import { Campo, claseInput } from "../_componentes/Campos";
import { BotonResultado, FormResultado } from "../_componentes/FormResultado";
import { borrarSupuesto, crearSupuesto, duplicarSupuesto } from "./acciones";

export default function PaginaSupuestos({ searchParams }: PageProps<"/erp/supuestos">) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl">Supuestos</h1>
        <p className="mt-1 max-w-3xl text-sm text-tinta-suave">
          Ingresos, gastos y repartos proyectados de cada proyecto. Guarda varios escenarios y compáralos. Nada de esto cambia los cobros ni las
          liquidaciones reales.
        </p>
      </div>
      <Suspense fallback={<Cargando />}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const clp = (n: number) => (n < 0 ? "-" : "") + formatoMoneda(Math.abs(n), "CLP");

async function Contenido({ searchParams }: { searchParams: PageProps<"/erp/supuestos">["searchParams"] }) {
  const yo = await exigirEquipo();
  if (yo.rol !== "admin") return <p className="text-sm text-tinta-suave">Solo un administrador ve los supuestos.</p>;
  const { encargo } = await searchParams;
  const [supuestos, encargos, ufHoy] = await Promise.all([almacenSupuestos().listar(), almacenEncargos().listar({}), ufDeHoy()]);
  const elegido = encargos.find((e) => e.id === encargo);

  const grupos = new Map<string, { titulo: string; encargoId: string | null; lista: typeof supuestos }>();
  for (const s of supuestos) {
    if (elegido && s.encargoId !== elegido.id) continue;
    const e = encargos.find((x) => x.id === s.encargoId);
    const clave = s.encargoId ?? `nombre:${s.proyecto!.toLowerCase()}`;
    const g = grupos.get(clave) ?? { titulo: e ? `${e.empresa} · ${e.nombre}` : (s.proyecto ?? "Encargo"), encargoId: s.encargoId, lista: [] };
    g.lista.push(s);
    grupos.set(clave, g);
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        {elegido && (
          <p className="text-sm">
            Solo {elegido.nombre}.{" "}
            <Link href="/erp/supuestos" className="underline">
              Ver todos
            </Link>
          </p>
        )}
        {grupos.size === 0 && <p className="rounded-lg border border-borde bg-white p-8 text-center text-sm text-tinta-suave">Todavía no hay escenarios. Crea el primero con el formulario.</p>}
        {[...grupos].map(([clave, g]) => (
          <section key={clave} className="overflow-x-auto rounded-lg border border-borde bg-white p-5">
            <h2 className="mb-3 font-serif text-xl">
              {g.encargoId ? (
                <Link href={`/erp/encargos/${g.encargoId}`} className="hover:underline">
                  {g.titulo}
                </Link>
              ) : (
                g.titulo
              )}
            </h2>
            <table className="tarjetas tarjetas-al-borde w-full text-sm">
              <thead className="border-b border-borde text-left text-xs uppercase tracking-wider text-tinta-suave">
                <tr>
                  <th className="py-2 pr-3">Escenario</th>
                  <th className="py-2 pr-3 text-right">Ingresos</th>
                  <th className="py-2 pr-3 text-right">Gastos</th>
                  <th className="py-2 pr-3 text-right">Personas</th>
                  <th className="py-2 pr-3 text-right">Empresa</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {g.lista.map((s) => {
                  const r = calcularSupuesto(s.datos, ufHoy);
                  return (
                    <tr key={s.id} className="border-b border-borde last:border-0">
                      <td className="py-2 pr-3">
                        <Link href={`/erp/supuestos/${s.id}`} className="font-medium underline">
                          {s.nombre}
                        </Link>
                        <span className="block text-xs text-tinta-suave">
                          {s.datos.meses} {s.datos.meses === 1 ? "mes" : "meses"}
                        </span>
                      </td>
                      <td data-t="Ingresos" className="py-2 pr-3 text-right whitespace-nowrap">{clp(r.ingresos)}</td>
                      <td data-t="Gastos" className="py-2 pr-3 text-right whitespace-nowrap">{clp(r.gastos)}</td>
                      <td data-t="Personas" className="py-2 pr-3 text-right whitespace-nowrap">{clp(r.personas)}</td>
                      <td data-t="Empresa" className={`py-2 pr-3 text-right font-medium whitespace-nowrap ${r.empresa < 0 ? "text-alerta" : ""}`}>{clp(r.empresa)}</td>
                      <td data-t="" className="py-2 text-right">
                        <span className="inline-flex gap-2">
                          <BotonResultado accion={duplicarSupuesto.bind(null, s.id)}>Duplicar</BotonResultado>
                          <BotonResultado accion={borrarSupuesto.bind(null, s.id)} confirmar="¿Borrar?" peligro>
                            Borrar
                          </BotonResultado>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        ))}
      </div>
      <section className="rounded-lg border border-borde bg-white p-5">
        <h2 className="mb-3 font-serif text-xl">Nuevo escenario</h2>
        <FormResultado accion={crearSupuesto} boton="Crear" className="space-y-3">
          <Campo etiqueta="Encargo (trae su equipo y sus ítems de cobro)">
            <select key={elegido?.id} name="encargoId" defaultValue={elegido?.id ?? ""} className={claseInput}>
              <option value="">Todavía no es un encargo</option>
              {encargos.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.empresa} · {e.nombre}
                </option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Nombre del proyecto, si no es un encargo">
            <input name="proyecto" maxLength={300} className={claseInput} />
          </Campo>
          <Campo etiqueta="Nombre del escenario">
            <input name="nombre" required maxLength={200} defaultValue="Base" className={claseInput} />
          </Campo>
        </FormResultado>
      </section>
    </div>
  );
}
