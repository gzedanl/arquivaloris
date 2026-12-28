import Link from "next/link";
import { Suspense } from "react";
import { Invitacion } from "@/app/cliente/Invitacion";
import { Cargando } from "@/components/Cargando";
import { almacenNegociabilidad } from "@/lib/negociabilidad/datos";
import { exigirAccesoServicio } from "@/lib/servicios/acceso";
import { RECOMENDACION_SIMULADOR } from "@/lib/servicios/recomendaciones";
import { Simulador } from "./Simulador";

export default function Capital({ params }: PageProps<"/cliente/capital/[empresaId]">) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl">Negociación de capital</h1>
        <p className="mt-1 max-w-3xl text-sm text-tinta-suave">
          Calcula cuánto cuesta aceptar peores condiciones antes de sentarte a negociar. Lo que escribes en el simulador no se guarda ni se envía.
        </p>
      </div>
      <Suspense fallback={<Cargando />}>
        <Contenido params={params} />
      </Suspense>
    </div>
  );
}

async function Contenido({ params }: { params: PageProps<"/cliente/capital/[empresaId]">["params"] }) {
  const { empresaId } = await params;
  const acceso = await exigirAccesoServicio(empresaId, "capital");
  // Sin cuestionario publicado, el cliente ve solo el simulador
  const conIndice = acceso.rol === "equipo" || (await almacenNegociabilidad().modeloVigente()) !== null;
  return (
    <>
      {conIndice && (
        <p className="rounded-lg border border-borde bg-white p-4 text-sm">
          ¿Qué tan preparada está tu empresa para negociar?{" "}
          <Link href={`/cliente/capital/${empresaId}/indice`} className="font-medium underline">
            Calcular el Índice de negociabilidad
          </Link>
        </p>
      )}
      <Simulador
        recomendacion={{
          credito: <Invitacion empresaId={empresaId} recomendaciones={RECOMENDACION_SIMULADOR.credito} />,
          pide_mas: <Invitacion empresaId={empresaId} recomendaciones={RECOMENDACION_SIMULADOR.pide_mas} />,
          acorde: <Invitacion empresaId={empresaId} recomendaciones={RECOMENDACION_SIMULADOR.acorde} />,
        }}
      />
    </>
  );
}
