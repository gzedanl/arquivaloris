import { Suspense } from "react";
import { FormIngresoSala } from "./FormIngresoSala";

export default function IngresarSala({ searchParams }: PageProps<"/sala/ingresar">) {
  return (
    <div className="mx-auto max-w-sm py-8">
      <h1 className="font-serif text-2xl">Sala de inversionistas</h1>
      <p className="mt-1 text-sm text-tinta-suave">Solo para personas invitadas. Te enviaremos un enlace de ingreso a tu correo.</p>
      <Suspense>
        <Aviso searchParams={searchParams} />
      </Suspense>
      <FormIngresoSala />
    </div>
  );
}

async function Aviso({ searchParams }: { searchParams: PageProps<"/sala/ingresar">["searchParams"] }) {
  const { error } = await searchParams;
  if (!error) return null;
  return <p className="mt-4 rounded bg-alerta/10 p-3 text-sm text-alerta">El enlace no es válido o ya venció. Pide uno nuevo.</p>;
}
