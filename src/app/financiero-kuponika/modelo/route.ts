import { NextResponse } from "next/server";
import { accesoPagina, registrarVista } from "@/lib/privadas/acceso";
import { descifrarPagina } from "@/lib/privadas/cifrado";
import { PAGINAS_PRIVADAS } from "@/lib/privadas/paginas";

const PRIVADO = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

/**
 * El modelo interactivo (HTML autocontenido). Solo con sesión y acceso; se muestra dentro de /financiero-kuponika.
 * La página no carga nada de afuera ni envía datos: los cambios de supuestos quedan en el navegador.
 */
export async function GET() {
  const acceso = await accesoPagina("financiero-kuponika");
  if (acceso.estado !== "ok") {
    return new NextResponse("Sin acceso", { status: acceso.estado === "sin-sesion" ? 401 : 403, headers: { ...PRIVADO, "Content-Type": "text/plain; charset=utf-8" } });
  }
  let html: string;
  try {
    html = descifrarPagina(await PAGINAS_PRIVADAS["financiero-kuponika"].contenido());
  } catch (e) {
    console.error("[financiero-kuponika] descifrar:", e);
    return new NextResponse("La página no está disponible.", { status: 500, headers: { ...PRIVADO, "Content-Type": "text/plain; charset=utf-8" } });
  }
  await registrarVista("financiero-kuponika", acceso);
  return new NextResponse(html, {
    headers: {
      ...PRIVADO,
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'self'; base-uri 'none'; form-action 'none'",
    },
  });
}
