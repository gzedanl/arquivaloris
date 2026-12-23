import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Cabecera } from "@/components/Marca";
import { Navegacion } from "@/components/Navegacion";
import { supabaseConfigurado } from "@/lib/entorno";
import { clienteUsuario } from "@/lib/supabase/clientes";

export const metadata: Metadata = {
  title: "Arquivaloris · Sala de inversionistas",
  robots: { index: false, follow: false },
};

export default function LayoutSala({ children }: LayoutProps<"/sala">) {
  return (
    <>
      <Cabecera
        derecha={
          <Suspense>
            <Usuario />
          </Suspense>
        }
      />
      <main className="mx-auto w-full max-w-6xl px-5 py-8">
        {supabaseConfigurado ? (
          children
        ) : (
          <p className="rounded-lg border border-borde bg-white p-6 text-sm">
            La sala de inversionistas no tiene modo demostración: necesita Supabase (Auth, base de datos y almacenamiento). En tu
            computador, levanta uno local con <code>npx supabase start</code> y copia sus claves en <code>.env.local</code>.
          </p>
        )}
      </main>
    </>
  );
}

async function Usuario() {
  await connection();
  const salas = { href: "/sala", texto: "Salas" };
  const soloSalas = (
    <Link href={salas.href} className="text-sm hover:underline">
      {salas.texto}
    </Link>
  );
  if (!supabaseConfigurado) return soloSalas;
  // No exige sesión: la página de ingreso también usa este diseño
  const sb = await clienteUsuario();
  const { data } = await sb.auth.getClaims();
  if (!data?.claims.sub) return soloSalas;
  // La portada es para personas de una empresa cliente; un inversionista no la ve
  const { count } = await sb.from("miembros_empresa").select("empresa_id", { count: "exact", head: true }).eq("user_id", data.claims.sub);
  const enlaces = count ? [salas, { href: "/cliente", texto: "Mis servicios" }] : [salas];
  return <Navegacion enlaces={enlaces} salir="/sala/salir" nombre={String(data.claims.email ?? "")} />;
}
