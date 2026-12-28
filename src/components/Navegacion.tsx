import Link from "next/link";
import { MenuMovil, type Enlace } from "./MenuMovil";

/** Enlaces de la cabecera de un área privada: en fila desde tablet y dentro del botón "Menú" en el celular. */
export function Navegacion({ enlaces, salir, nombre }: { enlaces: readonly Enlace[]; salir: string; nombre: string }) {
  return (
    <>
      <MenuMovil enlaces={enlaces} salir={salir} />
      <nav className="ml-6 hidden items-center gap-5 text-sm whitespace-nowrap md:flex">
        {enlaces.map((e) => (
          <Link key={e.href} href={e.href} className="hover:underline">
            {e.texto}
          </Link>
        ))}
        <form action={salir} method="post" className="flex items-center gap-2 text-tinta-suave">
          <span className="hidden lg:inline">{nombre}</span>
          <button className="underline">Salir</button>
        </form>
      </nav>
    </>
  );
}
