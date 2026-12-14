import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { almacenErp } from "@/lib/erp/datos";
import { crearEmpresa } from "../../acciones";
import { Campo, claseInput, SelectorPersona, SelectorServicio } from "../../_componentes/Campos";
import { FormAccion } from "../../_componentes/Formularios";

export default function NuevaEmpresa() {
  return (
    <div className="max-w-2xl space-y-6">
      <Link href="/erp" className="text-sm text-tinta-suave hover:underline">
        ← Pipeline
      </Link>
      <h1 className="font-serif text-3xl">Nueva empresa</h1>
      <p className="text-sm text-tinta-suave">
        Para prospectos que llegan por otra vía (referido, evento, LinkedIn). Los que completan el diagnóstico aparecen solos.
      </p>
      <Suspense fallback={<Cargando />}>
        <Formulario />
      </Suspense>
    </div>
  );
}

async function Formulario() {
  const yo = await exigirEquipo();
  const equipo = await almacenErp().equipo();
  return (
    <FormAccion accion={crearEmpresa} boton="Crear empresa" className="space-y-5 rounded-lg border border-borde bg-white p-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Nombre de la empresa" className="sm:col-span-2">
          <input name="nombre" required maxLength={200} className={claseInput} />
        </Campo>
        <Campo etiqueta="RUT">
          <input name="rut" maxLength={20} className={claseInput} placeholder="76.123.456-7" />
        </Campo>
        <Campo etiqueta="Rubro">
          <input name="rubro" maxLength={100} className={claseInput} />
        </Campo>
        <Campo etiqueta="Origen">
          <input name="origen" maxLength={100} className={claseInput} placeholder="Referido de…, evento, LinkedIn" />
        </Campo>
        <Campo etiqueta="Responsable">
          <SelectorPersona nombre="responsableId" equipo={equipo} valor={yo.id} />
        </Campo>
        <Campo etiqueta="Servicio de interés">
          <SelectorServicio />
        </Campo>
        <Campo etiqueta="Valor estimado (UF)">
          <input name="valorEstimadoUf" inputMode="decimal" className={claseInput} />
        </Campo>
      </div>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-medium">Contacto (opcional)</legend>
        <Campo etiqueta="Nombre">
          <input name="contactoNombre" maxLength={200} className={claseInput} />
        </Campo>
        <Campo etiqueta="Correo">
          <input name="contactoCorreo" type="email" className={claseInput} />
        </Campo>
        <Campo etiqueta="Teléfono">
          <input name="contactoTelefono" maxLength={40} className={claseInput} />
        </Campo>
        <Campo etiqueta="Cargo">
          <input name="contactoCargo" maxLength={100} className={claseInput} />
        </Campo>
      </fieldset>
    </FormAccion>
  );
}
