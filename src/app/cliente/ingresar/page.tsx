import { Suspense } from "react";
import { FormIngreso } from "./FormIngreso";

export default function Ingresar({ searchParams }: PageProps<"/cliente/ingresar">) {
  return (
    <div className="mx-auto max-w-sm py-8">
      <h1 className="font-serif text-2xl">Mis servicios</h1>
      <p className="mt-1 text-sm text-tinta-suave">Para clientes de Arquivaloris. Te enviamos un enlace al correo; no hay contraseña.</p>
      <Suspense>
        <Aviso searchParams={searchParams} />
      </Suspense>
      <FormIngreso />
    </div>
  );
}

async function Aviso({ searchParams }: { searchParams: PageProps<"/cliente/ingresar">["searchParams"] }) {
  const { error } = await searchParams;
  if (!error) return null;
  return <p className="mt-4 rounded bg-alerta/10 p-3 text-sm text-alerta">El enlace no es válido o ya venció. Pide uno nuevo.</p>;
}
