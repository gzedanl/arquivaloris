import type { Metadata } from "next";
import { Suspense } from "react";
import { Cabecera, Isotipo } from "@/components/Marca";
import { Cargando } from "@/components/Cargando";
import { accesoPagina } from "@/lib/privadas/acceso";
import { clienteServicio } from "@/lib/supabase/clientes";
import { FormIngreso } from "./FormIngreso";
import { Invitados, type Invitado } from "./Invitados";

export const metadata: Metadata = {
  title: "Kuponika · Modelo financiero",
  description: "Página privada.",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

/** Modelo financiero de Kuponika: privado, para el equipo y las personas que el equipo invita. */
export default function FinancieroKuponika() {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const acceso = await accesoPagina("financiero-kuponika");
  if (acceso.estado === "sin-configurar") return <Mensaje titulo="No disponible" texto="El sitio no tiene configurado el ingreso." />;
  if (acceso.estado === "sin-sesion") {
    return (
      <>
        <Cabecera />
        <main className="mx-auto w-full max-w-sm px-5 py-16">
          <Isotipo className="mb-6 h-14 w-auto" />
          <h1 className="font-serif text-2xl">Modelo financiero de Kuponika</h1>
          <p className="mt-1 text-sm text-tinta-suave">Página privada. Entra con el correo con que te invitaron.</p>
          <FormIngreso />
        </main>
      </>
    );
  }
  if (acceso.estado === "sin-acceso") {
    return (
      <Mensaje
        titulo="Tu correo no tiene acceso"
        texto={`Entraste como ${acceso.correo}, pero esta página es solo para personas invitadas. Si crees que es un error, escríbele a quien te la compartió.`}
        salir
      />
    );
  }
  const invitados = acceso.esEquipo ? await listarInvitados() : [];
  return (
    <div className="flex h-dvh flex-col">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-borde bg-white px-4 py-2 text-sm">
        <span className="font-medium">Arquivaloris · Kuponika</span>
        <div className="flex items-center gap-4">
          {acceso.esEquipo && <Invitados invitados={invitados} />}
          <form action="/financiero-kuponika/salir" method="post" className="flex items-center gap-2 text-tinta-suave">
            <span className="hidden sm:inline">{acceso.correo}</span>
            <button className="underline">Salir</button>
          </form>
        </div>
      </header>
      <iframe src="/financiero-kuponika/modelo" title="Modelo financiero de Kuponika" className="w-full flex-1 border-0" />
    </div>
  );
}

async function listarInvitados(): Promise<Invitado[]> {
  const { data, error } = await clienteServicio()
    .from("paginas_invitados")
    .select("correo, nombre, activo, created_at, ultimo_ingreso")
    .eq("pagina", "financiero-kuponika")
    .order("created_at", { ascending: false });
  if (error) console.error("[financiero-kuponika] invitados:", error.message);
  return (data ?? []).map((i) => ({ correo: i.correo, nombre: i.nombre, activo: i.activo, creado: i.created_at, ultimoIngreso: i.ultimo_ingreso }));
}

function Mensaje({ titulo, texto, salir }: { titulo: string; texto: string; salir?: boolean }) {
  return (
    <>
      <Cabecera />
      <main className="mx-auto w-full max-w-md px-5 py-16">
        <h1 className="font-serif text-2xl">{titulo}</h1>
        <p className="mt-2 text-sm text-tinta-suave">{texto}</p>
        {salir && (
          <form action="/financiero-kuponika/salir" method="post" className="mt-6">
            <button className="rounded-md border border-tinta px-4 py-2 text-sm">Entrar con otro correo</button>
          </form>
        )}
      </main>
    </>
  );
}
