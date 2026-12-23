import type { Metadata, Viewport } from "next";
import { AppInstalable } from "@/components/AppInstalable";
import { METADATA_APP, VIEWPORT_APP } from "@/lib/app";

export const metadata: Metadata = METADATA_APP;
export const viewport: Viewport = VIEWPORT_APP;

/** Panel e ingreso del equipo: son parte de la app instalable del ERP. */
export default function LayoutEquipo({ children }: LayoutProps<"/panel">) {
  return (
    <>
      <AppInstalable />
      {children}
    </>
  );
}
