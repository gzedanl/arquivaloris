import Link from "next/link";

export function Encabezado({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div>
      <Link href="/herramientas" className="text-sm text-tinta-suave hover:underline">
        ← Herramientas gratuitas
      </Link>
      <h1 className="mt-2 font-serif text-3xl">{titulo}</h1>
      <p className="mt-1 max-w-3xl text-sm text-tinta-suave">{children}</p>
    </div>
  );
}

export const NoDisponible = () => <p className="rounded-lg border border-borde bg-white p-5 text-sm">Esta herramienta todavía no está disponible. Prueba otra mientras la preparamos.</p>;
