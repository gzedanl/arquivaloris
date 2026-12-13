import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { almacenPanel } from "@/lib/datos";
import { FormAjustes } from "./FormAjustes";

export default function Ajustes() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl">Pesos y reglas del puntaje</h1>
        <p className="mt-1 max-w-3xl text-sm text-tinta-suave">
          Con todos los pesos en 1, el puntaje es el promedio simple de la propuesta. Un peso 2 hace que esa pregunta o pilar cuente el
          doble; 0 lo deja fuera. Los diagnósticos ya hechos conservan el puntaje con que se calcularon.
        </p>
      </div>
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </div>
  );
}

async function Contenido() {
  const yo = await exigirEquipo();
  const config = await almacenPanel().obtenerConfig();
  return <FormAjustes config={config} puedeEditar={yo.rol === "admin"} />;
}
