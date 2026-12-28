import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AppInstalable } from "@/components/AppInstalable";
import { Cabecera } from "@/components/Marca";
import { MenuMovil } from "@/components/MenuMovil";
import { METADATA_APP, VIEWPORT_APP } from "@/lib/app";
import { exigirEquipo } from "@/lib/auth";
import { modoDemo } from "@/lib/entorno";

export const metadata: Metadata = METADATA_APP;
export const viewport: Viewport = VIEWPORT_APP;

const SECCIONES = [
  { href: "/erp", texto: "Pipeline" },
  { href: "/erp/tareas", texto: "Tareas" },
  { href: "/erp/agenda", texto: "Agenda" },
  { href: "/erp/propuestas", texto: "Propuestas" },
  { href: "/erp/servicios", texto: "Servicios" },
  { href: "/erp/encargos", texto: "Encargos" },
  { href: "/erp/cobranza", texto: "Cobranza" },
  { href: "/erp/liquidaciones", texto: "Liquidaciones" },
  { href: "/erp/supuestos", texto: "Supuestos" },
  { href: "/erp/reparto", texto: "Reparto" },
  { href: "/erp/calculadora", texto: "Calculadora" },
  { href: "/erp/herramientas", texto: "Herramientas" },
  { href: "/erp/ajustes", texto: "Parámetros" },
  { href: "/erp/equipo", texto: "Equipo" },
] as const;

const OTROS = [
  { href: "/panel", texto: "Diagnóstico" },
  { href: "/tablero", texto: "Tableros" },
  { href: "/sala", texto: "Salas" },
] as const;

export default function LayoutErp({ children }: LayoutProps<"/erp">) {
  return (
    <>
      <AppInstalable />
      <Cabecera
        inicio="/erp"
        derecha={
          <>
            <MenuMovil enlaces={SECCIONES} otros={OTROS} salir="/panel/salir" />
            <nav className="hidden flex-wrap items-center gap-4 text-sm text-tinta-suave md:flex">
              {OTROS.map((s) => (
                <Link key={s.href} href={s.href} className="hover:underline">
                  {s.texto}
                </Link>
              ))}
              <Suspense>
                <Usuario />
              </Suspense>
            </nav>
          </>
        }
      />
      <nav aria-label="ERP" className="hidden border-b border-borde bg-white md:block">
        <div className="mx-auto flex max-w-6xl flex-wrap gap-5 px-5 py-2.5 text-sm">
          <span className="font-semibold uppercase tracking-wider text-acento">ERP</span>
          {SECCIONES.map((s) => (
            <Link key={s.href} href={s.href} className="font-medium hover:underline">
              {s.texto}
            </Link>
          ))}
        </div>
      </nav>
      {modoDemo && (
        <p className="bg-acento/15 px-5 py-2 text-center text-xs">
          Modo demostración: sin Supabase configurado, los datos viven en memoria y se pierden al reiniciar.
        </p>
      )}
      <main className="mx-auto w-full max-w-6xl px-5 py-8">{children}</main>
    </>
  );
}

async function Usuario() {
  const yo = await exigirEquipo();
  return (
    <form action="/panel/salir" method="post" className="flex items-center gap-2 text-tinta-suave">
      <span>{yo.nombre}</span>
      <button className="underline">Salir</button>
    </form>
  );
}
