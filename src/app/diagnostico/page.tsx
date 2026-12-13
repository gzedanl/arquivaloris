import { Cabecera, Pie } from "@/components/Marca";
import { Cuestionario } from "./Cuestionario";

export const metadata = { title: "Diagnóstico en línea · Arquivaloris" };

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
