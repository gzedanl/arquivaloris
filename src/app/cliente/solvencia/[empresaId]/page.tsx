import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { hoyChile } from "@/lib/erp/pipeline";
import { exigirAccesoServicio } from "@/lib/servicios/acceso";
import { fechaInicio } from "@/lib/servicios/catalogo";
import { almacenSolvencia } from "@/lib/solvencia/datos";
import { calcularSolvencia, formatoPuntaje } from "@/lib/solvencia/motor";
import { EliminarBalance, FormBalance } from "./Controles";
import { COLOR_TONO } from "./estilos";

export default function Solvencia({ params }: PageProps<"/cliente/solvencia/[empresaId]">) {
  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl">Índice de solvencia</h1>
      <Suspense fallback={<Cargando />}>
        <Contenido params={params} />
      </Suspense>
    </div>
  );
}

async function Contenido({ params }: { params: PageProps<"/cliente/solvencia/[empresaId]">["params"] }) {
  const { empresaId } = await params;
  const acceso = await exigirAccesoServicio(empresaId, "solvencia");
  const [datos, modelo] = await Promise.all([almacenSolvencia().listar(empresaId), almacenSolvencia().modeloVigente()]);
  if (!datos) notFound();
  const puedeEliminar = acceso.rol === "equipo" || acceso.rol === "dueno";
  const filas = datos.evaluaciones.map((e) => ({ ...e, r: calcularSolvencia(e.modelo, e.cifras) }));
  return (
    <>
      <p className="text-tinta-suave">{datos.empresa}</p>
      {filas.length > 0 && (
        <ul className="divide-y divide-borde rounded-lg border border-borde bg-white">
          {filas.map((e, i) => {
            const previa = filas[i + 1];
            const cambio = previa && previa.version === e.version ? Math.round((e.r.puntaje - previa.r.puntaje) * 10) / 10 : null;
            return (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4">
                <div className="flex items-center gap-4">
                  <p className={`w-16 font-serif text-3xl ${COLOR_TONO[e.r.nivel.tono]}`}>{formatoPuntaje(e.r.puntaje)}</p>
                  <div>
                    <p className="font-medium">{e.r.nivel.nombre}</p>
                    <p className="text-sm text-tinta-suave">
                      Balance al {fechaInicio(e.corte)}
                      {cambio !== null && ` · ${cambio === 0 ? "igual que el anterior" : `${cambio > 0 ? "+" : "−"}${formatoPuntaje(Math.abs(cambio))} frente al anterior`}`}
                      {previa && previa.version !== e.version && " · No se compara con el anterior: cambió el modelo"}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-sm">
                  <Link href={`/cliente/solvencia/${empresaId}/${e.id}`} aria-label={`Ver el resultado al ${fechaInicio(e.corte)}`} className="underline">
                    Ver resultado
                  </Link>
                  {puedeEliminar && <EliminarBalance empresaId={empresaId} id={e.id} fecha={fechaInicio(e.corte)} />}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {!acceso.puedeEditar && filas.length === 0 && <p className="text-sm text-tinta-suave">Tu empresa todavía no tiene balances.</p>}
      {acceso.puedeEditar && (
        <section className="max-w-3xl rounded-lg border border-borde bg-white p-5">
          <h2 className="font-serif text-xl">{filas.length ? "Agregar otro balance" : "Primer balance"}</h2>
          {modelo ? (
            <>
              <p className="mb-5 mt-1 text-sm text-tinta-suave">{modelo.contenido.introduccion}</p>
              <FormBalance empresaId={empresaId} hoy={hoyChile()} />
            </>
          ) : acceso.rol === "equipo" ? (
            <p className="mt-3 text-sm">
              Falta cargar el modelo en{" "}
              <Link href="/erp/servicios/solvencia" className="underline">
                Servicios
              </Link>
              .
            </p>
          ) : (
            <p className="mt-3 text-sm">Estamos preparando el índice. Tu consultor te avisará cuando puedas empezar.</p>
          )}
        </section>
      )}
    </>
  );
}
