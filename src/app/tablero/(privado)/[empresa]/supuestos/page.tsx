import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { obtenerTablero } from "../comun";
import { FormSupuestos } from "./FormSupuestos";

export default function Supuestos({ params }: PageProps<"/tablero/[empresa]/supuestos">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({ params }: { params: Promise<{ empresa: string }> }) {
  const { ficha, datos, acceso } = await obtenerTablero(params);
  const rutas = [...new Set(datos.ventas.map((l) => l.ruta).filter((r): r is string => Boolean(r)))].sort();
  return (
    <div className="space-y-4">
      <p className="text-sm text-tinta-suave">
        Cuando el cliente no registra fletes o egresos, el costo de servir y la caja parten de estos supuestos acordados y se afinan mes a mes.
        Cada cambio queda en el registro de cambios.
      </p>
      <FormSupuestos empresaId={ficha.empresaId} inicial={ficha.supuestos} rutas={rutas} correos={ficha.correosAlerta} puedeEditar={acceso.puedeEditar} />
    </div>
  );
}
