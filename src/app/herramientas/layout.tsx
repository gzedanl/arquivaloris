import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { Cabecera, Pie } from "@/components/Marca";
import { exigirHerramientasAbiertas, herramientasAbiertas } from "@/lib/gratis/datos";

export const metadata: Metadata = {
  title: "Herramientas gratuitas · Arquivaloris",
  description: "Mide de qué depende tu empresa, qué tan solvente es y cuánto cuesta el capital que te ofrecen.",
  robots: herramientasAbiertas() ? undefined : { index: false, follow: false },
};

export default function LayoutHerramientas({ children }: LayoutProps<"/herramientas">) {
  return (
    <>
      <Cabecera
        derecha={
          <Link href="/cliente/ingresar" className="text-sm hover:underline">
            Ya tengo cuenta
          </Link>
        }
      />
      <main className="mx-auto w-full max-w-5xl px-5 py-10">
        <Suspense fallback={<Cargando />}>
          <SoloAbiertas>{children}</SoloAbiertas>
        </Suspense>
      </main>
      <Pie />
    </>
  );
}

async function SoloAbiertas({ children }: { children: React.ReactNode }) {
  await exigirHerramientasAbiertas();
  return children;
}
