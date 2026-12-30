import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { hoyChile } from "@/lib/erp/pipeline";
import { almacenGratis, exigirHerramientasAbiertas } from "@/lib/gratis/datos";
import { Encabezado, NoDisponible } from "../Encabezado";
import { PruebaSolvencia } from "./PruebaSolvencia";
import { metadatosHerramienta } from "../metadatos";

export const metadata = metadatosHerramienta(
  "/herramientas/solvencia",
  "Índice de solvencia gratis para tu empresa · Arquivaloris",
  "Un puntaje de 0 a 100 con ocho cifras de tu balance, sus alertas y cómo cambia de un cierre a otro. Gratis y sin cuenta para empezar.",
);

export default function SolvenciaSinCuenta() {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  await exigirHerramientasAbiertas();
  const m = await almacenGratis().modeloSolvencia();
  return (
    <div className="space-y-6">
      <Encabezado titulo="Índice de solvencia">{m?.contenido.introduccion} Mientras no crees una cuenta, usamos tus cifras solo para calcular y no las guardamos.</Encabezado>
      {m ? <PruebaSolvencia hoy={hoyChile()} /> : <NoDisponible />}
    </div>
  );
}
