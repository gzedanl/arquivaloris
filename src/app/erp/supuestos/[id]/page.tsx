import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { almacenEncargos, almacenPropuestas, almacenSupuestos } from "@/lib/erp/datos";
import { ufDeHoy } from "@/lib/erp/uf";
import { EditorSupuesto } from "../../_componentes/EditorSupuesto";

export default function PaginaSupuesto({ params }: PageProps<"/erp/supuestos/[id]">) {
  return (
    <div className="space-y-6">
      <Link href="/erp/supuestos" className="text-sm text-tinta-suave hover:underline">
        ← Supuestos
      </Link>
      <Suspense fallback={<Cargando />}>
        <Contenido params={params} />
      </Suspense>
    </div>
  );
}

async function Contenido({ params }: { params: PageProps<"/erp/supuestos/[id]">["params"] }) {
  const yo = await exigirEquipo();
  if (yo.rol !== "admin") return <p className="text-sm text-tinta-suave">Solo un administrador ve los supuestos.</p>;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [supuesto, encargos, cfg, ufHoy] = await Promise.all([almacenSupuestos().obtener(id), almacenEncargos().listar({}), almacenPropuestas().reparto(), ufDeHoy()]);
  if (!supuesto) notFound();
  return (
    <EditorSupuesto
      key={id}
      supuesto={supuesto}
      encargos={encargos.map((e) => ({ id: e.id, nombre: `${e.empresa} · ${e.nombre}` }))}
      personas={cfg.participantes.map((p) => ({ id: p.id, nombre: p.nombre }))}
      valores={cfg.valoresItem}
      ufHoy={ufHoy}
    />
  );
}
