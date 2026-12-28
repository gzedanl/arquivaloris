import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { hoyChile } from "@/lib/erp/pipeline";
import { almacenGratis, exigirHerramientasAbiertas } from "@/lib/gratis/datos";
import { Encabezado, NoDisponible } from "../Encabezado";
import { PruebaSolvencia } from "./PruebaSolvencia";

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
