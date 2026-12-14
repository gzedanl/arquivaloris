import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { almacenErp } from "@/lib/erp/datos";
import { crearTarea } from "../acciones";
import { CamposTarea, ListaTareas } from "../_componentes/Campos";
import { FormAccion } from "../_componentes/Formularios";

export default function Tareas({ searchParams }: PageProps<"/erp/tareas">) {
  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl">Tareas</h1>
      <Suspense fallback={<Cargando />}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/erp/tareas">["searchParams"] }) {
  const yo = await exigirEquipo();
  const { ver } = await searchParams;
  const todas = ver === "todas";
  const almacen = almacenErp();
  const [tareas, equipo, empresas] = await Promise.all([almacen.tareas({ pendientes: true }), almacen.equipo(), almacen.pipeline()]);
  const visibles = todas ? tareas : tareas.filter((t) => t.asignado?.id === yo.id || !t.asignado);
  const opciones = empresas
    .filter((e) => e.estado !== "descartado")
    .map((e) => ({ id: e.empresaId, nombre: e.nombre }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <section className="space-y-4 rounded-lg border border-borde bg-white p-5 lg:col-span-2">
        <div className="flex gap-2 text-sm">
          <Link href="/erp/tareas" className={`rounded-full px-3 py-1 ${todas ? "border border-borde" : "bg-tinta text-white"}`}>
            Mías y sin asignar
          </Link>
          <Link href="/erp/tareas?ver=todas" className={`rounded-full px-3 py-1 ${todas ? "bg-tinta text-white" : "border border-borde"}`}>
            Todo el equipo
          </Link>
        </div>
        <ListaTareas tareas={visibles} />
      </section>
      <section className="rounded-lg border border-borde bg-white p-5">
        <h2 className="mb-3 font-serif text-xl">Nueva tarea</h2>
        <FormAccion accion={crearTarea} boton="Crear tarea" limpiar>
          <CamposTarea equipo={equipo} yo={yo.id} empresas={opciones} />
        </FormAccion>
      </section>
    </div>
  );
}
