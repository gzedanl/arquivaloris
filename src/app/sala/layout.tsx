import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Cabecera } from "@/components/Marca";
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
          <nav className="flex items-center gap-5 text-sm">
            <Link href="/sala" className="hover:underline">
              Salas
            </Link>
            <Suspense>
              <Usuario />
            </Suspense>
          </nav>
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
  if (!supabaseConfigurado) return null;
  // No exige sesión: la página de ingreso también usa este diseño
  const sb = await clienteUsuario();
  const { data } = await sb.auth.getClaims();
  if (!data?.claims.sub) return null;
  const yo = { correo: String(data.claims.email ?? "") };
  // La portada es para personas de una empresa cliente; un inversionista no la ve
  const { count } = await sb.from("miembros_empresa").select("empresa_id", { count: "exact", head: true }).eq("user_id", data.claims.sub);
  return (
    <>
      {Boolean(count) && (
        <Link href="/cliente" className="hover:underline">
          Mis servicios
        </Link>
      )}
      <form action="/sala/salir" method="post" className="flex items-center gap-2 text-tinta-suave">
        <span className="hidden sm:inline">{yo.correo}</span>
        <button className="underline">Salir</button>
      </form>
    </>
  );
}
