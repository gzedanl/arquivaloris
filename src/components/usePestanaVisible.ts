"use client";

import { useEffect, useRef } from "react";

/** Desliza la fila de pestañas para que la actual (aria-current="page") quede a la vista en pantallas angostas. */
export function usePestanaVisible(ruta: string) {
  const fila = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = fila.current;
    const actual = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !actual) return;
    nav.scrollLeft += actual.getBoundingClientRect().left - nav.getBoundingClientRect().left - (nav.clientWidth - actual.offsetWidth) / 2;
  }, [ruta]);
  return fila;
}
