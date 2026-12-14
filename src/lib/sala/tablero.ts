import "server-only";
import type { Indicador } from "./modelo";

/**
 * Cifras reales de la empresa desde el Tablero de Margen y Caja (App 2), para mostrarlas junto al
 * modelo financiero. El Tablero se construye en paralelo: cuando exista, esta función debe leer sus
 * indicadores (con la sesión del usuario, para que apliquen las políticas por empresa) y devolverlos
 * con los mismos nombres que usa la hoja "Resumen" del modelo.
 */
export async function cifrasTablero(empresaId: string): Promise<Indicador[] | null> {
  void empresaId;
  return null;
}
