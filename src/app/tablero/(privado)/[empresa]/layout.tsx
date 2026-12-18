import Link from "next/link";
import { Suspense } from "react";
import { Pestanas } from "@/components/tablero/Pestanas";
import { fechaCorta } from "@/lib/tablero/fechas";
import { configPerfil } from "@/lib/tablero/perfiles";
import { obtenerTablero } from "./comun";

export default function LayoutEmpresa({ children, params }: LayoutProps<"/tablero/[empresa]">) {
  return (
    <div className="space-y-6">
      <div className="border-b border-borde">
        <Suspense fallback={<div className="h-16" />}>
          <Encabezado params={params} />
        </Suspense>
        <Suspense fallback={<div className="h-9" />}>
          <PestanasPerfil params={params} />
        </Suspense>
      </div>
      {children}
    </div>
  );
}

async function Encabezado({ params }: { params: Promise<{ empresa: string }> }) {
  const { ficha, analisis, acceso } = await obtenerTablero(params);
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 pb-4">
      <div>
        <h1 className="font-serif text-3xl">{ficha.nombre}</h1>
        <p className="text-sm text-tinta-suave">
          {analisis ? `Datos al ${fechaCorta(analisis.corte)}` : "Sin datos cargados"}
          {ficha.esEjemplo && ` · ${configPerfil(ficha.perfil).ejemplo}`}
          {acceso.rol === "lector" && " · acceso de solo lectura"}
        </p>
      </div>
      {analisis && (
        <Link
          href={`/api/tablero/${ficha.empresaId}/informe`}
          prefetch={false}
          className="rounded-md border border-tinta px-3 py-1.5 text-sm font-medium hover:bg-tinta hover:text-white"
        >
          Informe mensual PDF
        </Link>
      )}
    </div>
  );
}

async function PestanasPerfil({ params }: { params: Promise<{ empresa: string }> }) {
  const { ficha } = await obtenerTablero(params);
  return <Pestanas pestanas={configPerfil(ficha.perfil).pestanas} />;
}
