import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { Gratis } from "@/components/Gratis";
import { exigirEquipo } from "@/lib/auth";
import { almacenErp } from "@/lib/erp/datos";
import { almacenServicios } from "@/lib/servicios";
import { CATALOGO, fechaInicio, formatoCuota, NOMBRE_ESTADO_SERVICIO } from "@/lib/servicios/catalogo";
import { COLOR_SERVICIO } from "./estilos";

export default function Servicios() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl">Servicios</h1>
          <p className="mt-1 max-w-3xl text-sm text-tinta-suave">
            Qué tiene activado cada cliente. Abre su ficha para activar o pausar un servicio y para invitar a sus personas. Las
            aplicaciones gratuitas no llevan cuota: sus resultados recomiendan qué contratar.
          </p>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <Link href="/erp/servicios/mapa" className="underline">
            Cuestionario del Mapa de dependencias
          </Link>
          <Link href="/erp/servicios/solvencia" className="underline">
            Modelo del Índice de solvencia
          </Link>
          <Link href="/erp/servicios/capital" className="underline">
            Cuestionario del Índice de negociabilidad
          </Link>
        </div>
      </div>
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </div>
  );
}

async function Contenido() {
  await exigirEquipo();
  const [empresas, servicios, solicitudes] = await Promise.all([almacenErp().pipeline(), almacenServicios().listar(), almacenServicios().solicitudes()]);
  // Clientes, más cualquier empresa que ya tenga o haya pedido un servicio
  const conAlgo = new Set([...servicios, ...solicitudes].map((x) => x.empresaId));
  const filas = empresas.filter((e) => e.estado === "cliente" || conAlgo.has(e.empresaId)).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const cuota = (id?: string) => servicios.filter((s) => s.estado === "activo" && (!id || s.empresaId === id)).reduce((t, s) => t + (s.cuotaUf ?? 0), 0);

  if (filas.length === 0) {
    return (
      <p className="rounded-lg border border-borde bg-white p-6 text-sm text-tinta-suave">
        Todavía no hay clientes con servicios. Abre una empresa desde el{" "}
        <Link href="/erp" className="underline">
          Pipeline
        </Link>{" "}
        y activa el primero en el cuadro Servicios.
      </p>
    );
  }
  return (
    <section className="overflow-x-auto rounded-lg border border-borde bg-white">
      <table className="tarjetas columna-fija compacta w-full text-sm">
        <thead className="border-b border-borde text-left text-xs text-tinta-suave">
          <tr>
            <th className="px-4 py-3 font-medium">Empresa</th>
            {CATALOGO.map((c) => (
              <th key={c.id} className="px-4 py-3 font-medium">
                {c.nombre}
                {c.gratis && <Gratis />}
              </th>
            ))}
            <th className="px-4 py-3 text-right font-medium">Cuota mensual</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((e) => (
            <tr key={e.empresaId} className="border-b border-borde align-top">
              <td className="px-4 py-3">
                <Link href={`/erp/empresas/${e.empresaId}#servicios`} className="font-medium hover:underline">
                  {e.nombre}
                </Link>
              </td>
              {CATALOGO.map((c) => {
                const s = servicios.find((x) => x.empresaId === e.empresaId && x.servicio === c.id);
                const pedido = solicitudes.some((x) => x.empresaId === e.empresaId && x.servicio === c.id);
                return (
                  <td key={c.id} data-t={c.nombre} className="px-4 py-3">
                    {s && <span className={`rounded px-2 py-0.5 text-xs font-medium ${COLOR_SERVICIO[s.estado]}`}>{NOMBRE_ESTADO_SERVICIO[s.estado]}</span>}
                    {s?.estado === "activo" && <p className="mt-1 text-xs text-tinta-suave">{fechaInicio(s.inicio)}</p>}
                    {pedido && <p className="mt-1 text-xs font-medium text-acento">Solicitado</p>}
                    {!s && !pedido && <span className="text-tinta-suave">—</span>}
                  </td>
                );
              })}
              <td data-t="Cuota mensual" className="whitespace-nowrap px-4 py-3 text-right">{formatoCuota(cuota(e.empresaId))}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="font-medium">
            <td className="px-4 py-3" colSpan={CATALOGO.length + 1}>
              Total activo
            </td>
            <td data-t="Cuota mensual" className="whitespace-nowrap px-4 py-3 text-right">{formatoCuota(cuota())}</td>
          </tr>
        </tfoot>
      </table>
    </section>
  );
}
