import { Simulador } from "@/app/cliente/capital/[empresaId]/Simulador";
import { Encabezado } from "../Encabezado";
import { Registro } from "../Registro";

export default function CapitalSinCuenta() {
  const registro = <Registro herramienta="capital" titulo="¿Qué conviene hacer antes de negociar?" bajada="Con tu cuenta gratis ves qué servicio te recomendamos según tu caso y usas las otras herramientas con historial." />;
  return (
    <div className="space-y-6">
      <Encabezado titulo="Negociación de capital">
        Calcula cuánto cuesta aceptar peores condiciones antes de sentarte a negociar. Lo que escribes en el simulador no se guarda ni se envía.
      </Encabezado>
      <Simulador recomendacion={{ credito: registro, pide_mas: registro, acorde: registro }} />
    </div>
  );
}
