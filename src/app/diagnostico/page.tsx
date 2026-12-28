import type { Metadata } from "next";
import { Cabecera, Pie } from "@/components/Marca";
import { Cuestionario } from "./Cuestionario";

export const metadata: Metadata = {
  title: "Diagnóstico en línea · Arquivaloris",
  // El cuestionario no aporta texto a un buscador: que muestre la portada del Diagnóstico.
  robots: { index: false, follow: true },
};

export default function PaginaDiagnostico() {
  return (
    <>
      <Cabecera />
      <main className="mx-auto w-full max-w-3xl px-5 py-10">
        <Cuestionario />
      </main>
      <Pie />
    </>
  );
}
