import { Suspense } from "react";
import { Cabecera } from "@/components/Marca";
import { Navegacion } from "@/components/Navegacion";
import { modoDemo } from "@/lib/entorno";
import { exigirUsuarioTablero } from "@/lib/tablero/acceso";

export const metadata = { title: "Arquivaloris · Tablero de Margen y Caja" };

export default function LayoutTablero({ children }: LayoutProps<"/tablero">) {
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
      <main className="mx-auto w-full max-w-6xl px-5 py-8">{children}</main>
    </>
  );
}

async function Usuario() {
  const yo = await exigirUsuarioTablero();
  const enlaces = [
    { href: "/tablero", texto: "Tableros" },
    ...(yo.esEquipo
      ? [
          { href: "/tablero/admin", texto: "Administrar" },
          { href: "/panel", texto: "Prospectos" },
        ]
      : [{ href: "/cliente", texto: "Mis servicios" }]),
  ];
  return <Navegacion enlaces={enlaces} salir="/tablero/salir" nombre={yo.nombre} />;
}
