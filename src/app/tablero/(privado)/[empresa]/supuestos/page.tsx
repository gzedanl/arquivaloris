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
  const { ficha, datos, analisis, acceso } = await obtenerTablero(params);
  const sinSoporte =
    ficha.perfil === "medio" && analisis ? [...new Set(analisis.lineas.filter((l) => !l.soporte).map((l) => l.producto))].sort() : [];
  const rutas = [...new Set(datos.ventas.map((l) => l.ruta).filter((r): r is string => Boolean(r)))].sort();
  return (
    <div className="space-y-4">
      <p className="text-sm text-tinta-suave">
        {ficha.perfil === "medio"
          ? "Cómo se asigna cada venta a su soporte y tipo de cliente, cómo se reparten los costos compartidos y los supuestos de caja. Cada cambio queda en el registro de cambios y recalcula el tablero."
          : "Cuando el cliente no registra fletes o egresos, el costo de servir y la caja parten de estos supuestos acordados y se afinan mes a mes. Cada cambio queda en el registro de cambios."}
      </p>
      <FormSupuestos empresaId={ficha.empresaId} inicial={ficha.supuestos} rutas={rutas} correos={ficha.correosAlerta} puedeEditar={acceso.puedeEditar} perfil={ficha.perfil} sinSoporte={sinSoporte} />
    </div>
  );
}
