import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Cabecera, Isotipo } from "@/components/Marca";
import { FormClave } from "./FormClave";

// La dirección lleva un código de un solo uso: que no salga como referencia ni se indexe.
export const metadata: Metadata = { title: "Crear clave · Arquivaloris", referrer: "no-referrer", robots: { index: false } };

/** Destino del enlace que un administrador genera en /erp/equipo. */
export default function CrearClave({ searchParams }: PageProps<"/panel/clave">) {
  return (
    <>
      <Cabecera />
      <main className="mx-auto w-full max-w-sm px-5 py-16">
        <Isotipo className="mb-6 h-14 w-auto" />
        <h1 className="font-serif text-2xl">Crea tu clave</h1>
        <p className="mt-1 text-sm text-tinta-suave">Solo para el equipo de Arquivaloris. Después entras con tu correo y esta clave.</p>
        <Suspense>
          <Contenido searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/panel/clave">["searchParams"] }) {
  const { codigo } = await searchParams;
  // Abrir la página no gasta el código: las vistas previas de WhatsApp o del correo también la abren.
  if (typeof codigo === "string" && codigo) return <FormClave codigo={codigo} />;
  return (
    <p className="mt-6 rounded bg-alerta/10 p-3 text-sm text-alerta">
      El enlace está incompleto. Pide uno nuevo a un administrador o{" "}
      <Link href="/panel/ingresar" className="underline">
        vuelve al ingreso
      </Link>
      .
    </p>
  );
}
