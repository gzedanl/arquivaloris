import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { z } from "zod";
import { Cargando } from "@/components/Cargando";
import { VistaPropuesta } from "@/components/erp/VistaPropuesta";
import { Cabecera, Pie } from "@/components/Marca";
import { hashToken } from "@/lib/diagnostico/token";
import { almacenPropuestaPublica } from "@/lib/erp/datos";
import { hoyChile } from "@/lib/erp/pipeline";
import { estadoVisible } from "@/lib/erp/propuestas";
import { Respuesta } from "./Respuesta";

export const metadata: Metadata = { title: "Propuesta · Arquivaloris", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function PropuestaPublica({ params, searchParams }: PageProps<"/propuesta/[id]">) {
  return (
    <>
      <Cabecera />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-5 py-8">
        <Suspense fallback={<Cargando />}>
          <Contenido params={params} searchParams={searchParams} />
        </Suspense>
      </main>
      <Pie />
    </>
  );
}

async function Contenido({ params, searchParams }: Pick<PageProps<"/propuesta/[id]">, "params" | "searchParams">) {
  await connection();
  const { id } = await params;
  const { t } = await searchParams;
  const token = typeof t === "string" ? t : "";
  const valido = z.uuid().safeParse(id).success && token.length >= 20 && token.length <= 100;
  const p = valido ? await almacenPropuestaPublica().obtener(id, hashToken(token)) : null;
  if (!p) {
    return (
      <p className="rounded-lg border border-borde bg-white p-8 text-center text-sm text-tinta-suave">
        Este enlace no es válido o fue reemplazado por uno nuevo. Pide el enlace vigente a quien te envió la propuesta.
      </p>
    );
  }
  const estado = estadoVisible(p, hoyChile());
  return (
    <>
      <div className="flex justify-end">
        <a href={`/api/propuesta/${p.id}/pdf?t=${encodeURIComponent(token)}`} className="rounded-md border border-borde bg-white px-4 py-2 text-sm font-medium">
          Descargar PDF
        </a>
      </div>
      <VistaPropuesta p={p} />
      {estado === "enviada" && <Respuesta id={p.id} token={token} empresa={p.empresa} />}
      {estado === "aceptada" && (
        <p className="rounded-lg border border-operable/40 bg-white p-5 text-sm text-operable">
          Aceptada por {p.aceptada?.nombre}. Gracias: te contactaremos para empezar.
        </p>
      )}
      {estado === "rechazada" && <p className="rounded-lg border border-borde bg-white p-5 text-sm">Registramos que por ahora no sigues adelante. Gracias por tu tiempo.</p>}
      {estado === "vencida" && (
        <p className="rounded-lg border border-alerta/40 bg-white p-5 text-sm text-alerta">Esta propuesta venció. Escríbenos y te enviamos una vigente.</p>
      )}
      {estado === "borrador" && <p className="rounded-lg border border-borde bg-white p-5 text-sm">Esta propuesta se está actualizando.</p>}
    </>
  );
}
