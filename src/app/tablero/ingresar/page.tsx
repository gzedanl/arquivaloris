import { Suspense } from "react";
import { Cabecera } from "@/components/Marca";
import { FormIngreso } from "./FormIngreso";

export const metadata = { title: "Arquivaloris · Tablero de Margen y Caja" };

export default function Ingresar({ searchParams }: PageProps<"/tablero/ingresar">) {
  return (
    <>
      <Cabecera />
      <main className="mx-auto w-full max-w-sm px-5 py-16">
        <h1 className="font-serif text-2xl">Tablero de Margen y Caja</h1>
        <p className="mt-1 text-sm text-tinta-suave">
          Para clientes del programa Margen y Caja y el equipo de Arquivaloris. Te enviamos un enlace al correo; no hay
          contraseña.
        </p>
        <Suspense>
          <Aviso searchParams={searchParams} />
        </Suspense>
        <FormIngreso />
      </main>
    </>
  );
}

async function Aviso({ searchParams }: { searchParams: PageProps<"/tablero/ingresar">["searchParams"] }) {
  const { error } = await searchParams;
  if (!error) return null;
  return <p className="mt-4 rounded bg-alerta/10 p-3 text-sm text-alerta">El enlace no es válido o ya venció. Pide uno nuevo.</p>;
}
