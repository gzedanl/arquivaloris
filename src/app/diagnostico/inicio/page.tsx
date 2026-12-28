import type { Metadata } from "next";
import Link from "next/link";
import { Cabecera, Pie } from "@/components/Marca";
import { PILARES } from "@/lib/diagnostico/preguntas";

const TITULO = "Diagnóstico financiero y operacional gratis para empresas · Arquivaloris";
const DESCRIPCION =
  "Responde 15 preguntas en unos 7 minutos y recibe dos puntajes de 0 a 100: qué tan financiable y qué tan operable es tu empresa, con sus tres brechas más grandes.";

export const metadata: Metadata = {
  title: TITULO,
  description: DESCRIPCION,
  // También se ve en la raíz del dominio del Diagnóstico: esta es la dirección que deben mostrar los buscadores.
  alternates: { canonical: "/diagnostico/inicio" },
  openGraph: {
    type: "website",
    locale: "es_CL",
    siteName: "ARQUIVALORIS",
    url: "/diagnostico/inicio",
    title: TITULO,
    description: DESCRIPCION,
    images: [{ url: "/landing/img/og-arquivaloris.png", width: 1200, height: 630 }],
  },
  twitter: { card: "summary_large_image" },
};

export default function InicioDiagnostico() {
  return (
    <>
      <Cabecera />
      <main className="mx-auto w-full max-w-5xl px-5 py-16">
        <p className="text-sm font-medium uppercase tracking-widest text-acento">Diagnóstico en línea · gratis</p>
        <h1 className="mt-3 max-w-3xl font-serif text-4xl leading-tight sm:text-5xl">
          ¿Resistiría tu empresa la mirada de un banco o un inversionista?
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-tinta-suave">
          Responde 15 preguntas en unos 7 minutos y recibe dos puntajes de 0 a 100: qué tan <b className="text-financiable">financiable</b> y
          qué tan <b className="text-operable">operable</b> es tu empresa, con sus tres brechas más grandes y el siguiente paso.
        </p>
        <Link
          href="/diagnostico"
          className="mt-8 inline-block rounded-md bg-tinta px-6 py-3 text-base font-medium text-white hover:bg-tinta/90"
        >
          Medir mi empresa en 7 minutos
        </Link>

        <div className="mt-16 grid gap-4 sm:grid-cols-3">
          {PILARES.map((p) => (
            <div key={p.id} className="rounded-lg border border-borde bg-white p-5">
              <p className={`text-xs font-semibold uppercase tracking-wider ${p.triada === "financiable" ? "text-financiable" : "text-operable"}`}>
                {p.triada === "financiable" ? "Financiable" : "Operable"}
              </p>
              <h2 className="mt-1 font-serif text-xl">{p.nombre}</h2>
              <p className="mt-1 text-sm text-tinta-suave">{p.descripcion}</p>
            </div>
          ))}
        </div>
        <p className="mt-8 text-sm text-tinta-suave">
          Las preguntas piden hechos y rangos, no opiniones. El resultado es una primera lectura, no una valorización.
        </p>
      </main>
      <Pie />
    </>
  );
}
