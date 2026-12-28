import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Cargando } from "@/components/Cargando";
import { almacenMapas } from "@/lib/mapa/datos";
import { exigirAccesoServicio } from "@/lib/servicios/acceso";
import { guardarRespuestas } from "../acciones";
import { Cuestionario } from "./Cuestionario";

export default function Responder({ params }: PageProps<"/cliente/mapa/[empresaId]/[mapaId]">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({ params }: { params: PageProps<"/cliente/mapa/[empresaId]/[mapaId]">["params"] }) {
  const { empresaId, mapaId } = await params;
  const acceso = await exigirAccesoServicio(empresaId, "mapa");
  if (!acceso.puedeEditar) redirect(`/cliente/mapa/${empresaId}/${mapaId}/resultado`);
  const mapa = z.uuid().safeParse(mapaId).success ? await almacenMapas().obtener(empresaId, mapaId) : null;
  if (!mapa) notFound();
  return (
    <div className="space-y-6">
      <div>
        <Link href={`/cliente/mapa/${empresaId}`} className="text-sm text-tinta-suave hover:underline">
          ← Mapas de {mapa.empresa}
        </Link>
        <h1 className="mt-2 font-serif text-3xl">{mapa.nombre}</h1>
        <p className="mt-1 max-w-3xl text-sm text-tinta-suave">{mapa.cuestionario.introduccion}</p>
      </div>
      {/* Solo lo necesario para responder: las reglas de clasificación no viajan al navegador */}
      <Cuestionario
        version={mapa.version}
        iniciales={mapa.respuestas}
        guardar={guardarRespuestas.bind(null, empresaId, mapa.id)}
        final={
          <Link href={`/cliente/mapa/${empresaId}/${mapa.id}/resultado`} className="font-medium underline">
            Ver resultado
          </Link>
        }
        bloques={mapa.cuestionario.bloques}
        preguntas={mapa.cuestionario.preguntas}
        opciones={mapa.cuestionario.opciones}
      />
    </div>
  );
}
