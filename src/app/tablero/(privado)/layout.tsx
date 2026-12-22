import Link from "next/link";
import { Suspense } from "react";
import { Cabecera } from "@/components/Marca";
import { modoDemo } from "@/lib/entorno";
import { exigirUsuarioTablero } from "@/lib/tablero/acceso";

export const metadata = { title: "Arquivaloris · Tablero de Margen y Caja" };

export default function LayoutTablero({ children }: LayoutProps<"/tablero">) {
  return (
    <>
      <Cabecera
        derecha={
          <nav className="flex items-center gap-5 text-sm">
            <Link href="/tablero" className="hover:underline">
              Tableros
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
  const yo = await exigirUsuarioTablero();
  return (
    <>
      {!yo.esEquipo && (
        <Link href="/cliente" className="hover:underline">
          Mis servicios
        </Link>
      )}
      {yo.esEquipo && (
        <>
          <Link href="/tablero/admin" className="hover:underline">
            Administrar
          </Link>
          <Link href="/panel" className="hover:underline">
            Prospectos
          </Link>
        </>
      )}
      <form action="/tablero/salir" method="post" className="flex items-center gap-2 text-tinta-suave">
        <span className="hidden sm:inline">{yo.nombre}</span>
        <button className="underline">Salir</button>
      </form>
    </>
  );
}
