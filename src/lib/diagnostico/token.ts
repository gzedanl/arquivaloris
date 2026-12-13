import "server-only";
import { createHash, randomBytes } from "node:crypto";

export const nuevoToken = () => randomBytes(32).toString("base64url");
export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
