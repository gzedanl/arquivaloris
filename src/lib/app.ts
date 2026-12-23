import type { Metadata, Viewport } from "next";
import { MARCA } from "@/lib/marca";

/**
 * ERP como app instalable. Lo usan los diseños de /erp y /panel (que incluye el ingreso), no el diseño raíz:
 * el sitio público y las áreas de clientes no deben ofrecer instalar el ERP.
 */
export const METADATA_APP: Metadata = {
  title: "Arquivaloris · ERP",
  manifest: "/erp.webmanifest",
  // iPhone toma el modo pantalla completa del manifiesto; "capable" lo activaría también en el dominio temporal.
  appleWebApp: { capable: false, title: "Arquivaloris" },
};

export const VIEWPORT_APP: Viewport = { themeColor: MARCA.tinta };
