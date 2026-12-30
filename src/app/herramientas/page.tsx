import Link from "next/link";
import { servicioPorId } from "@/lib/servicios/catalogo";
import { HERRAMIENTAS, type Herramienta } from "@/lib/gratis/cuenta";
import { metadatosHerramienta } from "./metadatos";

const DETALLE: Record<Herramienta, string> = {
  mapa: "No pide cifras",
  solvencia: "Pide ocho cifras de tu balance",
  capital: "Pide los datos de la oferta que tienes",
};

export const metadata = metadatosHerramienta(
  "/herramientas",
  "Herramientas gratuitas para empresas · Arquivaloris",
  "Mide gratis de qué depende tu empresa, qué tan solvente es y cuánto te cuesta el capital que te ofrecen. Sin cuenta ves un resumen; con una cuenta gratis, el detalle.",
);

export default function Herramientas() {
  return (
    <>
      <p className="text-sm font-medium uppercase tracking-widest text-acento">Gratis</p>
      <h1 className="mt-3 max-w-3xl font-serif text-4xl leading-tight">Herramientas gratuitas para tu empresa</h1>
      <p className="mt-4 max-w-2xl text-lg text-tinta-suave">
        Pruébalas sin cuenta y ve tu resultado resumido. Con una cuenta gratis ves el detalle, guardas tu historial y recibes una recomendación.
      </p>
      <ul className="mt-10 grid gap-4 md:grid-cols-3">
        {HERRAMIENTAS.map((id) => {
          const s = servicioPorId(id)!;
          return (
            <li key={id} className="flex flex-col rounded-lg border border-borde bg-white p-5">
              <h2 className="font-serif text-xl">{s.nombre}</h2>
              <p className="mt-2 text-sm text-tinta-suave">{s.descripcion}</p>
              <p className="mb-5 mt-3 flex-1 text-sm font-medium">{DETALLE[id]}</p>
              <Link href={`/herramientas/${id}`} aria-label={`Empezar ${s.nombre}`} className="self-start rounded-md bg-tinta px-4 py-2 text-sm font-medium text-white">
                Empezar
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
