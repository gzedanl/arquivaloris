import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { almacenGratis, exigirHerramientasAbiertas } from "@/lib/gratis/datos";
import { Encabezado, NoDisponible } from "../Encabezado";
import { PruebaMapa } from "./PruebaMapa";

export default function MapaSinCuenta() {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  await exigirHerramientasAbiertas();
  const c = await almacenGratis().cuestionarioMapa();
  return (
    <div className="space-y-6">
      <Encabezado titulo="Mapa de dependencias">
        {c?.contenido.introduccion} Mientras no crees una cuenta, tus respuestas quedan solo en esta pestaña del navegador.
      </Encabezado>
      {/* Las reglas de clasificación no viajan al navegador */}
      {c ? <PruebaMapa modelo={c.version} bloques={c.contenido.bloques} preguntas={c.contenido.preguntas} opciones={c.contenido.opciones} /> : <NoDisponible />}
    </div>
  );
}
