import type { Metadata } from "next";
import { Suspense } from "react";
import { Cabecera, Isotipo } from "@/components/Marca";
import { BotonEntrar } from "./BotonEntrar";

// La dirección lleva un código de un solo uso: que no salga como referencia ni se indexe.
export const metadata: Metadata = { title: "Entrar · Kuponika", referrer: "no-referrer", robots: { index: false, follow: false } };

/** Destino del enlace personal que genera el equipo. Abrirla no gasta el código: las vistas previas de WhatsApp o del correo también la abren. */
export default function Entrar({ searchParams }: PageProps<"/financiero-kuponika/entrar">) {
  return (
    <>
      <Cabecera />
      <main className="mx-auto w-full max-w-sm px-5 py-16">
        <Isotipo className="mb-6 h-14 w-auto" />
        <h1 className="font-serif text-2xl">Modelo financiero de Kuponika</h1>
        <p className="mt-1 text-sm text-tinta-suave">Te invitaron a ver esta página privada.</p>
        <Suspense>
          <Contenido searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/financiero-kuponika/entrar">["searchParams"] }) {
  const { codigo } = await searchParams;
  if (typeof codigo === "string" && codigo) return <BotonEntrar codigo={codigo} />;
  return <p className="mt-6 rounded bg-alerta/10 p-3 text-sm text-alerta">El enlace está incompleto. Pide uno nuevo a quien te invitó.</p>;
}
