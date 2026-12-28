import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Cabecera } from "@/components/Marca";
import { modoDemo } from "@/lib/entorno";
import { clienteUsuario } from "@/lib/supabase/clientes";

export const metadata: Metadata = {
  title: "Arquivaloris · Mis servicios",
  robots: { index: false, follow: false },
};

export default function LayoutCliente({ children }: LayoutProps<"/cliente">) {
  return (
    <>
      <Cabecera
        derecha={
          <Suspense>
            <Usuario />
          </Suspense>
        }
      />
      {modoDemo && (
        <p className="bg-acento/15 px-5 py-2 text-center text-xs">
          Modo demostración: sin Supabase configurado, los datos viven en memoria y se pierden al reiniciar.
        </p>
      )}
      <main className="mx-auto w-full max-w-5xl px-5 py-8">{children}</main>
    </>
  );
}

async function Usuario() {
  await connection();
  let correo = "Modo demostración";
  if (!modoDemo) {
    // No exige sesión: la página de ingreso también usa este diseño
    const { data } = await (await clienteUsuario()).auth.getClaims();
    if (!data?.claims.sub) return null;
    correo = String(data.claims.email ?? "");
  }
  return (
    <nav className="ml-2 flex items-center gap-2 text-xs sm:gap-5 sm:text-sm">
      <Link href="/cliente" className="hover:underline">
        <span className="hidden sm:inline">Mis servicios</span>
        <span className="sm:hidden">Servicios</span>
      </Link>
      <Link href="/cliente/clave" className="hover:underline">
        Clave
      </Link>
      <form action="/cliente/salir" method="post" className="flex items-center gap-2 text-tinta-suave">
        <span className="hidden sm:inline">{correo}</span>
        <button className="underline">Salir</button>
      </form>
    </nav>
  );
}
