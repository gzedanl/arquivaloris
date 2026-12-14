import Link from "next/link";
import { Suspense } from "react";
import { Cabecera } from "@/components/Marca";
import { exigirEquipo } from "@/lib/auth";
import { modoDemo } from "@/lib/entorno";

const SECCIONES = [
  { href: "/erp", texto: "Pipeline" },
  { href: "/erp/tareas", texto: "Tareas" },
  { href: "/erp/agenda", texto: "Agenda" },
] as const;

const OTROS = [
  { href: "/panel", texto: "Diagnóstico" },
  { href: "/tablero", texto: "Tableros" },
  { href: "/sala", texto: "Salas" },
] as const;

export default function LayoutErp({ children }: LayoutProps<"/erp">) {
  return (
    <>
      <Cabecera
        derecha={
          <nav className="flex flex-wrap items-center gap-4 text-sm">
            {SECCIONES.map((s) => (
              <Link key={s.href} href={s.href} className="font-medium hover:underline">
                {s.texto}
              </Link>
            ))}
            <span className="text-borde" aria-hidden>
              |
            </span>
            {OTROS.map((s) => (
              <Link key={s.href} href={s.href} className="text-tinta-suave hover:underline">
                {s.texto}
              </Link>
            ))}
            <Suspense>
              <Usuario />
            </Suspense>
          </nav>
        }
      />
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
