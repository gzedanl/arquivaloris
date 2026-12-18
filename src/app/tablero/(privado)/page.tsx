import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { SinDatos } from "@/components/tablero/Kpi";
import { exigirUsuarioTablero } from "@/lib/tablero/acceso";
import { almacenTablero } from "@/lib/tablero/datos";

export default function Tableros() {
  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl">Tablero de Margen y Caja</h1>
      <Suspense fallback={<Cargando />}>
        <Lista />
      </Suspense>
    </div>
  );
}

async function Lista() {
  const yo = await exigirUsuarioTablero();
  const tableros = await almacenTablero().listarTableros();
  if (!yo.esEquipo && tableros.length === 1) redirect(`/tablero/${tableros[0].empresaId}`);
  if (tableros.length === 0) {
    return (
      <SinDatos>
        {yo.esEquipo ? (
          <>
            Aún no hay tableros. En <Link href="/tablero/admin" className="underline">Administrar</Link> puedes activar uno para un
            cliente o crear uno con datos de ejemplo.
          </>
        ) : (
          "Tu cuenta todavía no tiene un tablero asignado. Escríbele a tu consultor de Arquivaloris."
        )}
      </SinDatos>
    );
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {tableros.map((t) => (
        <li key={t.empresaId}>
          <Link href={`/tablero/${t.empresaId}`} className="block rounded-lg border border-borde bg-white p-5 hover:border-acento">
            <p className="font-medium">{t.nombre}</p>
            <p className="text-sm text-tinta-suave">
              {t.rubro ?? "Sin rubro"}
              {t.perfil === "medio" && " · margen y audiencia"}
              {t.esEjemplo && " · datos de ejemplo"}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
