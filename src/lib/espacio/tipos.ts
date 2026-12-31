import type { EstadoEtapa, EstadoRequerimiento } from "@/lib/erp/mesa";
import type { Eje, PuntajeEje } from "./ejes";

/** Lo que ve el cliente en su espacio. Lo arma la base: sin cobros, horas, notas internas ni enlaces. */
export interface EspacioCliente {
  empresaId: string;
  nombre: string;
  /** Rol de quien mira en la empresa; null si es del equipo (vista previa). */
  rol: "dueno" | "editor" | "lector" | null;
  encargos: {
    id: string;
    nombre: string;
    estado: "activo" | "pausado" | "terminado";
    /** AAAA-MM-DD */
    inicio: string;
    responsable: string | null;
    etapas: { numero: number; nombre: string; estado: EstadoEtapa }[];
  }[];
  requerimientos: {
    id: string;
    codigo: string;
    descripcion: string;
    finalidad: string | null;
    comprometidoEl: string | null;
    estado: EstadoRequerimiento;
    entregado: boolean;
    encargo: string;
  }[];
  ejes: PuntajeEje[];
  acuerdos: { fecha: string; texto: string }[];
}

/** Lo que edita el equipo. */
export interface EjeEquipo {
  eje: Eje;
  puntaje: number | null;
  hallazgo: string | null;
  publicado: boolean;
}

export interface Acuerdo {
  id: string;
  /** AAAA-MM-DD */
  fecha: string;
  texto: string;
  visibleCliente: boolean;
}

export interface AlmacenEspacio {
  // Cliente (y vista previa del equipo)
  espacio(empresaId: string): Promise<EspacioCliente | null>;
  entregar(requerimientoId: string, enlace: string): Promise<void>;
  // Equipo
  ejes(empresaId: string): Promise<EjeEquipo[]>;
  guardarEje(empresaId: string, d: EjeEquipo): Promise<void>;
  acuerdos(empresaId: string): Promise<Acuerdo[]>;
  agregarAcuerdo(empresaId: string, d: Omit<Acuerdo, "id">): Promise<void>;
  cambiarAcuerdo(id: string, visibleCliente: boolean): Promise<void>;
  borrarAcuerdo(id: string): Promise<void>;
  /** Requerimientos de los encargos de la empresa, con si el cliente los ve. */
  requerimientos(empresaId: string): Promise<{ id: string; codigo: string; descripcion: string; estado: EstadoRequerimiento; encargo: string; visibleCliente: boolean; archivado: boolean }[]>;
  mostrarRequerimiento(id: string, visible: boolean): Promise<void>;
}
