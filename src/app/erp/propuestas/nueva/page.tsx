import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { almacenErp } from "@/lib/erp/datos";
import { crearPropuesta } from "../acciones";
import { Campo, claseInput } from "../../_componentes/Campos";
import { FormResultado } from "../../_componentes/FormResultado";
import { SERVICIOS } from "@/lib/erp/tipos";

export default function NuevaPropuesta({ searchParams }: PageProps<"/erp/propuestas/nueva">) {
  return (
    <div className="max-w-xl space-y-6">
      <Link href="/erp/propuestas" className="text-sm text-tinta-suave hover:underline">
        ← Propuestas
      </Link>
      <h1 className="font-serif text-3xl">Nueva propuesta</h1>
      <p className="text-sm text-tinta-suave">Parte de la plantilla del servicio: después ajustas alcance, montos y condiciones.</p>
      <Suspense fallback={<Cargando />}>
        <Formulario searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Formulario({ searchParams }: { searchParams: PageProps<"/erp/propuestas/nueva">["searchParams"] }) {
  await exigirEquipo();
  const { empresa } = await searchParams;
  const empresas = (await almacenErp().pipeline())
    .filter((e) => e.estado !== "descartado")
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const elegida = empresas.find((e) => e.empresaId === empresa);
  return (
    <FormResultado accion={crearPropuesta} boton="Crear borrador" className="space-y-4 rounded-lg border border-borde bg-white p-5">
      <Campo etiqueta="Empresa">
        <select name="empresaId" required defaultValue={elegida?.empresaId ?? ""} className={claseInput}>
          <option value="" disabled>
            Elige una empresa
          </option>
          {empresas.map((e) => (
            <option key={e.empresaId} value={e.empresaId}>
              {e.nombre}
            </option>
          ))}
        </select>
      </Campo>
      <Campo etiqueta="Servicio">
        <select name="servicio" defaultValue={elegida?.servicioInteres ?? ""} className={claseInput}>
          <option value="">El de interés de la empresa (o en blanco)</option>
          {SERVICIOS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nombre}
            </option>
          ))}
        </select>
      </Campo>
    </FormResultado>
  );
}
