import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { exigirAccesoServicio } from "@/lib/servicios/acceso";
import { Simulador } from "./Simulador";

export default function Capital({ params }: PageProps<"/cliente/capital/[empresaId]">) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl">Negociación de capital</h1>
        <p className="mt-1 max-w-3xl text-sm text-tinta-suave">
          Calcula cuánto cuesta aceptar peores condiciones antes de sentarte a negociar. Lo que escribes aquí no se guarda ni se envía.
        </p>
      </div>
      <Suspense fallback={<Cargando />}>
        <Contenido params={params} />
      </Suspense>
    </div>
  );
}

async function Contenido({ params }: { params: PageProps<"/cliente/capital/[empresaId]">["params"] }) {
  await exigirAccesoServicio((await params).empresaId, "capital");
  return <Simulador />;
}
