import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { almacenGratis } from "@/lib/gratis/datos";
import { FormActivar } from "./FormActivar";

// La dirección lleva un código de un solo uso: que no salga como referencia ni se indexe.
export const metadata: Metadata = { title: "Activar cuenta · Arquivaloris", referrer: "no-referrer", robots: { index: false } };

/** Destino del correo de confirmación. Abrir la página no gasta el código: los filtros de correo también la abren. */
export default function Activar({ searchParams }: PageProps<"/cliente/activar">) {
  return (
    <div className="mx-auto max-w-sm py-8">
      <Suspense>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/cliente/activar">["searchParams"] }) {
  const p = z.object({ registro: z.uuid(), codigo: z.string().min(1).max(200), tipo: z.enum(["invite", "magiclink"]) }).safeParse(await searchParams);
  const r = p.success ? await almacenGratis().obtener(p.data.registro) : null;
  if (!p.success || !r)
    return (
      <>
        <h1 className="font-serif text-2xl">Este enlace ya no sirve</h1>
        <p className="mt-3 text-sm">
          Está incompleto o venció. Puedes{" "}
          <Link href="/cliente/ingresar" className="underline">
            entrar a tu cuenta
          </Link>{" "}
          o volver a las{" "}
          <Link href="/herramientas" className="underline">
            herramientas gratuitas
          </Link>
          .
        </p>
      </>
    );
  return (
    <>
      <h1 className="font-serif text-2xl">{r.pideClave ? "Crea tu clave" : "Confirma tu correo"}</h1>
      <p className="mt-1 text-sm text-tinta-suave">
        {r.pideClave ? "Después entras con tu correo y esta clave." : "Guardaremos el resultado en tu cuenta."} Tu correo: <span className="break-all">{r.correo}</span>
      </p>
      <FormActivar {...p.data} pideClave={r.pideClave} />
    </>
  );
}
