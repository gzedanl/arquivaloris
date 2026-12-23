import Link from "next/link";
import { Logotipo } from "@/components/Isotipo";

export { Isotipo, Logotipo } from "@/components/Isotipo";

/** inicio: destino del logo. En el ERP y el panel es /erp, para no salir de la app instalada hacia el sitio público. */
export function Cabecera({ derecha, inicio = "/" }: { derecha?: React.ReactNode; inicio?: "/" | "/erp" }) {
  return (
    <header className="relative z-40 border-b border-borde bg-white/80 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
        <Link href={inicio} aria-label="Arquivaloris, inicio">
          <Logotipo />
        </Link>
        {derecha}
      </div>
    </header>
  );
}

export function Pie() {
  return (
    <footer className="mt-auto border-t border-borde px-5 py-6 text-center text-xs text-tinta-suave">
      Arquivaloris · Arquitectura Financiable y Arquitectura Operable ·{" "}
      <Link href="/privacidad" className="underline">
        Privacidad
      </Link>
    </footer>
  );
}
