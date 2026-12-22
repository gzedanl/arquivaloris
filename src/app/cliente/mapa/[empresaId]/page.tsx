import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { fechaHoraChile } from "@/lib/erp/pipeline";
import { almacenMapas } from "@/lib/mapa/datos";
import { exigirAccesoServicio } from "@/lib/servicios/acceso";
import { EliminarMapa, FormNuevoMapa } from "./Controles";

export default function Mapas({ params }: PageProps<"/cliente/mapa/[empresaId]">) {
  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl">Mapa de dependencias</h1>
      <Suspense fallback={<Cargando />}>
        <Contenido params={params} />
      </Suspense>
    </div>
  );
}

async function Contenido({ params }: { params: PageProps<"/cliente/mapa/[empresaId]">["params"] }) {
  const { empresaId } = await params;
  const acceso = await exigirAccesoServicio(empresaId, "mapa");
  const [datos, cuestionario] = await Promise.all([almacenMapas().listar(empresaId), almacenMapas().cuestionarioVigente()]);
  if (!datos) notFound();
  const puedeEliminar = acceso.rol === "equipo" || acceso.rol === "dueno";
  return (
    <>
      <p className="text-tinta-suave">{datos.empresa}</p>
      {datos.mapas.length > 0 && (
        <ul className="divide-y divide-borde rounded-lg border border-borde bg-white">
          {datos.mapas.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div>
                <p className="font-medium">{m.nombre}</p>
                <p className="text-sm text-tinta-suave">Último cambio: {fechaHoraChile(m.updatedAt)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-sm">
                {acceso.puedeEditar && (
                  <Link href={`/cliente/mapa/${empresaId}/${m.id}`} className="underline">
                    Responder
                  </Link>
                )}
                <Link href={`/cliente/mapa/${empresaId}/${m.id}/resultado`} className="underline">
                  Ver resultado
                </Link>
                {puedeEliminar && <EliminarMapa empresaId={empresaId} mapaId={m.id} nombre={m.nombre} />}
              </div>
            </li>
          ))}
        </ul>
      )}
      {!acceso.puedeEditar && datos.mapas.length === 0 && <p className="text-sm text-tinta-suave">Tu empresa todavía no tiene mapas.</p>}
      {acceso.puedeEditar && (
        <section className="max-w-2xl rounded-lg border border-borde bg-white p-5">
          <h2 className="mb-3 font-serif text-xl">Nuevo mapa</h2>
          {cuestionario ? (
            <FormNuevoMapa empresaId={empresaId} />
          ) : acceso.rol === "equipo" ? (
            <p className="text-sm">
              Falta cargar el cuestionario en{" "}
              <Link href="/erp/servicios/mapa" className="underline">
                Servicios
              </Link>
              .
            </p>
          ) : (
            <p className="text-sm">Estamos preparando el cuestionario. Tu consultor te avisará cuando puedas empezar.</p>
          )}
        </section>
      )}
    </>
  );
}
