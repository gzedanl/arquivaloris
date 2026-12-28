import { CLAVE_MIN } from "@/lib/clave";

const CAMPO = "mt-1 w-full rounded-md border border-borde bg-white px-3 py-2";

/** Clave nueva y su repetición. */
export function CamposClave() {
  return (
    <>
      <label className="block text-sm">
        <span className="font-medium">Clave nueva</span>
        <input name="clave" type="password" autoComplete="new-password" required minLength={CLAVE_MIN} className={CAMPO} />
        <span className="mt-1 block text-xs text-tinta-suave">Al menos {CLAVE_MIN} caracteres.</span>
      </label>
      <label className="block text-sm">
        <span className="font-medium">Repite la clave</span>
        <input name="repetida" type="password" autoComplete="new-password" required className={CAMPO} />
      </label>
    </>
  );
}
