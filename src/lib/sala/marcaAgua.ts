import "server-only";
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";

export interface DatosMarca {
  correo: string;
  /** Identificador corto de la vista, para rastrear una filtración hasta su origen. */
  referencia: string;
  fecha: Date;
}

/** Quita caracteres fuera de WinAnsi (la fuente estándar no los dibuja). */
const seguro = (s: string) => s.normalize("NFKD").replace(/[^\x20-\x7E]/g, "");

/**
 * Estampa en cada página una marca de agua diagonal repetida y un pie con el correo de quien mira,
 * la fecha y la referencia de la vista. La marca queda dentro del PDF: también sale en capturas e
 * impresiones. Lanza error si el PDF está cifrado o dañado.
 */
export async function estamparMarcaAgua(pdf: Uint8Array, m: DatosMarca): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdf, { updateMetadata: false });
  const fuente = await doc.embedFont(StandardFonts.HelveticaBold);
  const fecha = m.fecha.toISOString().slice(0, 16).replace("T", " ") + " UTC";
  const diagonal = seguro(`CONFIDENCIAL - ${m.correo}`);
  const pie = seguro(`Confidencial. Visto por ${m.correo} el ${fecha}. Ref. ${m.referencia}. Prohibida su distribucion.`);

  for (const pagina of doc.getPages()) {
    const { width, height } = pagina.getSize();
    const tam = Math.max(12, Math.min(width, height) / 22);
    const ancho = fuente.widthOfTextAtSize(diagonal, tam);
    const paso = ancho * 0.75 + tam * 4;
    for (let y = -height; y < height * 1.5; y += tam * 9) {
      for (let x = -width; x < width * 1.5; x += paso) {
        pagina.drawText(diagonal, {
          x,
          y,
          size: tam,
          font: fuente,
          color: rgb(0.55, 0.1, 0.1),
          opacity: 0.12,
          rotate: degrees(35),
        });
      }
    }
    const tamPie = Math.max(6, Math.min(9, width / 90));
    pagina.drawRectangle({ x: 0, y: 0, width, height: tamPie * 2.6, color: rgb(1, 1, 1), opacity: 0.85 });
    pagina.drawText(pie, { x: tamPie, y: tamPie * 0.9, size: tamPie, font: fuente, color: rgb(0.5, 0.1, 0.1) });
  }
  doc.setTitle(seguro(`Confidencial - ${m.correo}`));
  return doc.save();
}
