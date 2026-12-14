import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { contextoSala, veRonda } from "@/lib/sala/acceso";
import { EstadoSala } from "../_componentes/Insignias";
import { Pestanas } from "../_componentes/Pestanas";

export default function LayoutUnaSala({ children, params }: LayoutProps<"/sala/[salaId]">) {
  return (
    <div className="space-y-6">
      <Suspense fallback={<Cargando />}>
        <Encabezado params={params} />
      </Suspense>
      {children}
    </div>
  );
}

async function Encabezado({ params }: { params: LayoutProps<"/sala/[salaId]">["params"] }) {
  const { salaId } = await params;
  const ctx = await contextoSala(salaId);
  if (ctx.rol === "inversionista") {
    return (
      <header>
        <p className="text-sm text-tinta-suave">Sala de información</p>
        <h1 className="font-serif text-3xl">{ctx.acceso.empresa}</h1>
        <p className="text-sm text-tinta-suave">{ctx.acceso.sala}</p>
      </header>
    );
  }
  const base = `/sala/${ctx.sala.id}`;
  const pestanas = [
    { href: base, texto: "Resumen" },
    { href: `${base}/checklist`, texto: "Checklist" },
    { href: `${base}/documentos`, texto: "Documentos" },
    { href: `${base}/modelo`, texto: "Modelo financiero" },
    { href: `${base}/preguntas`, texto: "Preguntas" },
    ...(veRonda(ctx.rol)
      ? [
          { href: `${base}/ronda`, texto: "Ronda" },
          { href: `${base}/registro`, texto: "Registro de accesos" },
        ]
      : []),
  ];
  const NOMBRE_ROL = { equipo: "Consultora", dueno: "Dueño", editor: "Editor", lector: "Lector" };
  return (
    <header className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-tinta-suave">{ctx.sala.empresa}</p>
          <h1 className="font-serif text-3xl">{ctx.sala.nombre}</h1>
        </div>
        <div className="flex items-center gap-3 text-xs text-tinta-suave">
          <EstadoSala estado={ctx.sala.estado} />
          <span>Tu rol: {NOMBRE_ROL[ctx.rol]}</span>
        </div>
      </div>
      <Pestanas pestanas={pestanas} />
    </header>
  );
}
