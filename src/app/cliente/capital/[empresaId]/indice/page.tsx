import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { fechaHoraChile } from "@/lib/erp/pipeline";
import { almacenNegociabilidad } from "@/lib/negociabilidad/datos";
import { RUTAS } from "@/lib/negociabilidad/motor";
import { exigirAccesoServicio } from "@/lib/servicios/acceso";
import { Eliminar, FormNuevo } from "./Controles";

export default function Indice({ params }: PageProps<"/cliente/capital/[empresaId]/indice">) {
  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl">Índice de negociabilidad</h1>
      <Suspense fallback={<Cargando />}>
        <Contenido params={params} />
      </Suspense>
    </div>
  );
}

async function Contenido({ params }: { params: PageProps<"/cliente/capital/[empresaId]/indice">["params"] }) {
  const { empresaId } = await params;
  const acceso = await exigirAccesoServicio(empresaId, "capital");
  const [datos, modelo] = await Promise.all([almacenNegociabilidad().listar(empresaId), almacenNegociabilidad().modeloVigente()]);
  if (!datos) notFound();
  const puedeEliminar = acceso.rol === "equipo" || acceso.rol === "dueno";
  const base = `/cliente/capital/${empresaId}`;
  return (
    <>
      <p className="text-tinta-suave">
        {datos.empresa} ·{" "}
        <Link href={base} className="underline">
          Ir al simulador
        </Link>
      </p>
      {datos.diagnosticos.length > 0 && (
        <ul className="divide-y divide-borde rounded-lg border border-borde bg-white">
          {datos.diagnosticos.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div>
                <p className="font-medium">{d.nombre}</p>
                <p className="text-sm text-tinta-suave">
                  {RUTAS[d.ruta]} · Último cambio: {fechaHoraChile(d.updatedAt)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-sm">
                {acceso.puedeEditar && (
                  <Link href={`${base}/indice/${d.id}`} className="underline">
                    Responder
                  </Link>
                )}
                <Link href={`${base}/indice/${d.id}/resultado`} className="underline">
                  Ver resultado
                </Link>
                {puedeEliminar && <Eliminar empresaId={empresaId} id={d.id} nombre={d.nombre} />}
              </div>
            </li>
          ))}
        </ul>
      )}
      {!acceso.puedeEditar && datos.diagnosticos.length === 0 && <p className="text-sm text-tinta-suave">Tu empresa todavía no tiene diagnósticos.</p>}
      {acceso.puedeEditar && (
        <section className="max-w-2xl rounded-lg border border-borde bg-white p-5">
          <h2 className="font-serif text-xl">Nuevo diagnóstico</h2>
          {modelo ? (
            <>
              <p className="mb-4 mt-1 text-sm text-tinta-suave">{modelo.contenido.introduccion}</p>
              <FormNuevo empresaId={empresaId} />
            </>
          ) : acceso.rol === "equipo" ? (
            <p className="mt-3 text-sm">
              Falta cargar el cuestionario en{" "}
              <Link href="/erp/servicios/capital" className="underline">
                Servicios
              </Link>
              .
            </p>
          ) : (
            <p className="mt-3 text-sm">Estamos preparando el cuestionario. Tu consultor te avisará cuando puedas empezar.</p>
          )}
        </section>
      )}
    </>
  );
}
