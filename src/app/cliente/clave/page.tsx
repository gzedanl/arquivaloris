import { Suspense } from "react";
import { exigirUsuarioCliente } from "@/lib/servicios/acceso";
import { FormClave } from "./FormClave";

export default function MiClave({ searchParams }: PageProps<"/cliente/clave">) {
  return (
    <div className="mx-auto max-w-sm py-8">
      <h1 className="font-serif text-2xl">Tu clave</h1>
      <Suspense>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/cliente/clave">["searchParams"] }) {
  const [yo, { pendiente }] = await Promise.all([exigirUsuarioCliente(), searchParams]);
  return (
    <>
      <p className="mt-1 text-sm text-tinta-suave">Con ella entras sin esperar un enlace. Tu correo: {yo.correo}</p>
      {pendiente && <p className="mt-4 rounded bg-alerta/10 p-3 text-sm text-alerta">Tu cuenta está lista, pero no pudimos guardar esa clave. Prueba con una más larga o menos común.</p>}
      <FormClave />
    </>
  );
}
