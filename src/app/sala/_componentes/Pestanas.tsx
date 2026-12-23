"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePestanaVisible } from "@/components/usePestanaVisible";

export function Pestanas({ pestanas }: { pestanas: { href: string; texto: string }[] }) {
  const ruta = usePathname();
  const fila = usePestanaVisible(ruta);
  return (
    <nav ref={fila} className="flex gap-1 overflow-x-auto border-b border-borde text-sm">
      {pestanas.map((p, i) => {
        const activa = i === 0 ? ruta === p.href : ruta.startsWith(p.href);
        return (
          <Link
            key={p.href}
            href={p.href}
            aria-current={activa ? "page" : undefined}
            className={`whitespace-nowrap border-b-2 px-3 py-2 ${activa ? "border-acento font-medium text-tinta" : "border-transparent text-tinta-suave hover:text-tinta"}`}
          >
            {p.texto}
          </Link>
        );
      })}
    </nav>
  );
}
