import Link from "next/link";

export function Cabecera({ derecha }: { derecha?: React.ReactNode }) {
  return (
    <header className="border-b border-borde bg-white/70 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
        <Link href="/" className="font-serif text-xl font-semibold tracking-wide text-tinta">
          ARQUIVALORIS
        </Link>
        {derecha}
      </div>
    </header>
  );
}

export function Pie() {
  return (
    <footer className="mt-auto border-t border-borde py-6 text-center text-xs text-tinta-suave">
      Arquivaloris · Arquitectura Financiable y Arquitectura Operable ·{" "}
      <Link href="/privacidad" className="underline">
        Privacidad
      </Link>
    </footer>
  );
}
