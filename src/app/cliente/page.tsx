import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { Gratis } from "@/components/Gratis";
import { almacenServicios } from "@/lib/servicios";
import { exigirUsuarioCliente } from "@/lib/servicios/acceso";
import { CATALOGO, rutaServicio } from "@/lib/servicios/catalogo";
import type { EmpresaPortada } from "@/lib/servicios/tipos";
import { BotonSolicitar } from "./BotonSolicitar";

export default function MisServicios() {
  return (
    <div className="space-y-8">
      <h1 className="font-serif text-3xl">Mis servicios</h1>
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </div>
  );
}

async function Contenido() {
  const yo = await exigirUsuarioCliente();
  const empresas = await almacenServicios().portada();
  if (empresas.length === 0) {
    return (
      <p className="rounded-lg border border-borde bg-white p-6 text-sm text-tinta-suave">
        {yo.esEquipo ? (
          <>
            Esta es la portada que ve cada cliente con sus servicios. Tu cuenta es del equipo: actívalos desde{" "}
            <Link href="/erp/servicios" className="underline">
              Servicios en el ERP
            </Link>
            .
          </>
        ) : (
          "Tu cuenta todavía no tiene servicios. Escríbele a tu consultor de Arquivaloris."
        )}
      </p>
    );
  }
  return empresas.map((e) => <Empresa key={e.empresaId} e={e} />);
}

function Empresa({ e }: { e: EmpresaPortada }) {
  const activos = CATALOGO.filter((c) => e.servicios.some((s) => s.servicio === c.id));
  const otros = CATALOGO.filter((c) => !activos.includes(c));
  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-serif text-2xl">{e.nombre}</h2>
        <Link href={`/cliente/espacio/${e.empresaId}`} className="rounded-md border border-tinta px-4 py-1.5 text-sm font-medium">
          Mi espacio de trabajo
        </Link>
      </div>
      {activos.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2">
          {activos.map((c) => {
            const s = e.servicios.find((x) => x.servicio === c.id)!;
            const ruta = c.conAcceso ? s.rol && rutaServicio(c.id, e.empresaId) : s.enlace;
            return (
              <li key={c.id} className="flex flex-col rounded-lg border border-borde bg-white p-5">
                <h3 className="font-serif text-xl">
                  {c.nombre}
                  {c.gratis && <Gratis />}
                </h3>
                <p className="mb-4 mt-1 flex-1 text-sm text-tinta-suave">{c.descripcion}</p>
                {ruta ? (
                  ruta.startsWith("/") ? (
                    <Link href={ruta} aria-label={`Entrar a ${c.nombre}`} className="self-start rounded-md bg-tinta px-4 py-1.5 text-sm font-medium text-white">
                      Entrar
                    </Link>
                  ) : (
                    <a href={ruta} target="_blank" rel="noreferrer" aria-label={`Entrar a ${c.nombre}`} className="self-start rounded-md bg-tinta px-4 py-1.5 text-sm font-medium text-white">
                      Entrar
                    </a>
                  )
                ) : (
                  <p className="text-sm">{c.conAcceso ? "Tu empresa lo tiene, pero tu cuenta no tiene acceso. Pídeselo a tu consultor." : "En curso con tu consultor."}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {otros.length > 0 && (
        <div>
          <h3 className="text-sm font-medium text-tinta-suave">También puedes activar</h3>
          <ul className="mt-2 divide-y divide-borde rounded-lg border border-borde bg-white">
            {otros.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0 flex-1 basis-64">
                  <p className="font-medium">
                    {c.nombre}
                    {c.gratis && <Gratis />}
                  </p>
                  <p className="text-sm text-tinta-suave">{c.descripcion}</p>
                </div>
                {e.solicitados.includes(c.id) ? (
                  <p className="text-sm text-acento">Solicitado. Te contactaremos.</p>
                ) : (
                  <BotonSolicitar empresaId={e.empresaId} servicio={c.id} nombre={c.nombre} />
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
