import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Cargando } from "@/components/Cargando";
import { almacenNegociabilidad } from "@/lib/negociabilidad/datos";
import { paraResponder } from "@/lib/negociabilidad/motor";
import { exigirAccesoServicio } from "@/lib/servicios/acceso";
import { fechaInicio } from "@/lib/servicios/catalogo";
import { almacenSolvencia } from "@/lib/solvencia/datos";
import { calcularSolvencia } from "@/lib/solvencia/motor";
import { Cuestionario } from "./Cuestionario";

type Params = PageProps<"/cliente/capital/[empresaId]/indice/[diagnosticoId]">["params"];

export default function Responder({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

/** Puntaje del último balance. La base solo lo entrega a quien también tiene acceso al Índice de solvencia. */
async function ultimoBalance(empresaId: string) {
  const e = (await almacenSolvencia().listar(empresaId))?.evaluaciones[0];
  return e ? { puntaje: calcularSolvencia(e.modelo, e.cifras).puntaje, periodos: e.cifras.ebitdaAnterior === null ? (1 as const) : (2 as const), fecha: fechaInicio(e.corte) } : null;
}

async function Contenido({ params }: { params: Params }) {
  const { empresaId, diagnosticoId } = await params;
  const acceso = await exigirAccesoServicio(empresaId, "capital");
  if (!acceso.puedeEditar) redirect(`/cliente/capital/${empresaId}/indice/${diagnosticoId}/resultado`);
  const d = z.uuid().safeParse(diagnosticoId).success ? await almacenNegociabilidad().obtener(empresaId, diagnosticoId) : null;
  if (!d) notFound();
  return (
    <div className="space-y-6">
      <div>
        <Link href={`/cliente/capital/${empresaId}/indice`} className="text-sm text-tinta-suave hover:underline">
          ← Diagnósticos de {d.empresa}
        </Link>
        <h1 className="mt-2 font-serif text-3xl">{d.nombre}</h1>
      </div>
      <Cuestionario empresaId={empresaId} id={d.id} version={d.version} iniciales={d.respuestas} balance={d.modelo.solvencia.desdeBalance ? await ultimoBalance(empresaId) : null} {...paraResponder(d.modelo)} />
    </div>
  );
}
