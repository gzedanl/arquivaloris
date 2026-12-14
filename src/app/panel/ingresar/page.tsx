import { Suspense } from "react";
import { Cabecera, Isotipo } from "@/components/Marca";
import { FormIngreso } from "./FormIngreso";

export default function Ingresar({ searchParams }: PageProps<"/panel/ingresar">) {
  return (
    <>
      <Cabecera />
      <main className="mx-auto w-full max-w-sm px-5 py-16">
        <Isotipo className="mb-6 h-14 w-auto" />
        <h1 className="font-serif text-2xl">Panel de prospectos</h1>
        <p className="mt-1 text-sm text-tinta-suave">Solo para el equipo de Arquivaloris.</p>
        <Suspense>
          <Aviso searchParams={searchParams} />
        </Suspense>
        <FormIngreso />
      </main>
    </>
  );
}

async function Aviso({ searchParams }: { searchParams: PageProps<"/panel/ingresar">["searchParams"] }) {
  const { error } = await searchParams;
  if (!error) return null;
  const texto = error === "sin-acceso" ? "Tu cuenta no está habilitada en el equipo." : "El enlace no es válido o ya venció.";
  return <p className="mt-4 rounded bg-alerta/10 p-3 text-sm text-alerta">{texto}</p>;
}
