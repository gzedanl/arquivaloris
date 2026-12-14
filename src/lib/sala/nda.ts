/**
 * Acuerdo de confidencialidad que acepta cada inversionista antes de ver la sala.
 *
 * BORRADOR: debe revisarlo un abogado antes de usarlo con inversionistas reales.
 * Si cambia el texto, sube VERSION_NDA: las salas nuevas usan la versión nueva y, en las existentes,
 * el equipo puede pedir que se vuelva a aceptar (los inversionistas pierden el acceso hasta aceptarla).
 */
export const VERSION_NDA = "nda-borrador-2026-12-14";

export function textoNda(empresa: string): string[] {
  return [
    `Este acuerdo regula el acceso a la sala de información de ${empresa} (la "Compañía"), administrada por Arquivaloris, con el único fin de evaluar una posible inversión (el "Propósito").`,
    `Información confidencial. Es toda la información que vea, descargue o reciba a través de la sala o en relación con ella, incluidas las respuestas a sus preguntas, salvo la que ya sea pública sin que medie incumplimiento suyo.`,
    `Uso. Usará la información confidencial solo para el Propósito. No la copiará, reenviará ni divulgará a terceros, salvo a sus asesores y a personas de su organización que necesiten conocerla para el Propósito y que estén obligados a guardar la misma reserva. Usted responde por ellos.`,
    `Registro. Acepta que la sala registra su correo, las fechas y horas de ingreso, los documentos que abre y descarga y el tiempo de cada vista, y que los documentos se muestran con una marca de agua que lo identifica. Estos datos se tratan conforme a la Ley 21.719 solo para administrar el acceso y resguardar la confidencialidad.`,
    `No solicitación. Durante el proceso y por 12 meses después de su término no contactará a clientes, proveedores o trabajadores de la Compañía conocidos por medio de la sala para fines distintos del Propósito, sin autorización escrita de la Compañía.`,
    `Devolución. Si la Compañía o Arquivaloris lo solicitan, o si decide no invertir, destruirá las copias que haya descargado, salvo las que deba conservar por ley.`,
    `Sin obligación. Este acuerdo no obliga a ninguna de las partes a celebrar una inversión, ni constituye oferta de valores.`,
    `Vigencia. Las obligaciones de confidencialidad duran 3 años desde su aceptación. Este acuerdo se rige por las leyes de Chile.`,
  ];
}
