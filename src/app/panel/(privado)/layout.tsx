import { Suspense } from "react";
import { Cabecera } from "@/components/Marca";
import { Navegacion } from "@/components/Navegacion";
import { exigirEquipo } from "@/lib/auth";
import { modoDemo } from "@/lib/entorno";

const ENLACES = [
  { href: "/erp", texto: "ERP" },
  { href: "/panel", texto: "Prospectos" },
  { href: "/panel/ajustes", texto: "Pesos y reglas" },
  { href: "/sala", texto: "Salas" },
] as const;

export default function LayoutPanel({ children }: LayoutProps<"/panel">) {
  return (
    <>
      <Cabecera
        inicio="/erp"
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
  const yo = await exigirEquipo();
  return <Navegacion enlaces={ENLACES} salir="/panel/salir" nombre={yo.nombre} />;
}
