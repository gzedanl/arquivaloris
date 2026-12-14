import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Cargando } from "@/components/Cargando";
import { contextoSala } from "@/lib/sala/acceso";
import { clienteUsuario } from "@/lib/supabase/clientes";
import { VisorPdf } from "../../../_componentes/VisorPdf";

export default function Ver({ params }: PageProps<"/sala/[salaId]/ver/[versionId]">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({ params }: { params: PageProps<"/sala/[salaId]/ver/[versionId]">["params"] }) {
  const { salaId, versionId } = await params;
  const ctx = await contextoSala(salaId);
  if (ctx.rol === "inversionista" && !ctx.acceso.ndaAceptado) redirect(`/sala/${salaId}/inversionista`);
  const id = z.uuid().safeParse(versionId);
  if (!id.success) notFound();
  const sb = await clienteUsuario();
  const { data: v } = await sb
    .from("sala_versiones")
    .select("id, numero, nombre_archivo, sala_id, sala_documentos(nombre)")
    .eq("id", id.data)
    .eq("sala_id", salaId)
    .maybeSingle();
  if (!v) notFound();
  const nombre = (v.sala_documentos as unknown as { nombre: string } | null)?.nombre ?? v.nombre_archivo;
  const descarga = ctx.rol !== "inversionista" || ctx.acceso.puedeDescargar;
  const volver = ctx.rol === "inversionista" ? `/sala/${salaId}/inversionista` : `/sala/${salaId}/documentos`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href={volver} className="text-sm underline">
            ← Volver
          </Link>
          <h2 className="font-serif text-2xl">
            {nombre} <span className="text-base text-tinta-suave">v{v.numero}</span>
          </h2>
        </div>
        {descarga && (
          <a href={`/api/sala/archivo/${v.id}?modo=descargar`} className="rounded-md border border-borde bg-white px-3 py-1.5 text-sm">
            Descargar
          </a>
        )}
      </div>
      <p className="text-xs text-tinta-suave">
        Documento confidencial. Lleva una marca de agua con tu correo y la sala registra esta vista y su duración.
      </p>
      <div className="rounded-lg bg-tinta/5 p-4">
        <VisorPdf versionId={v.id} />
      </div>
    </div>
  );
}
