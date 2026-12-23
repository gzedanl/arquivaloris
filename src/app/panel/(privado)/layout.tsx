import Link from "next/link";
import { Suspense } from "react";
import { Cabecera } from "@/components/Marca";
import { exigirEquipo } from "@/lib/auth";
import { modoDemo } from "@/lib/entorno";

export default function LayoutPanel({ children }: LayoutProps<"/panel">) {
  return (
    <>
      <Cabecera
        inicio="/erp"
        derecha={
          <nav className="flex items-center gap-5 text-sm">
            <Link href="/erp" className="font-medium hover:underline">
              ERP
            </Link>
            <Link href="/panel" className="hover:underline">
              Prospectos
            </Link>
            <Link href="/panel/ajustes" className="hover:underline">
              Pesos y reglas
            </Link>
            <Link href="/sala" className="hover:underline">
              Salas
            </Link>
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
