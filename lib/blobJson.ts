import "server-only";
import { del, list, put } from "@vercel/blob";
import { unstable_cache, updateTag } from "next/cache";

/**
 * Archivos JSON de configuración en Vercel Blob (popup y /programacion).
 *
 * Cada list() y put() cuenta como "Advanced Operation", que tiene cupo mensual. Por eso las
 * lecturas quedan en la caché de Next y solo se vuelve a consultar Blob al guardar o una vez por día.
 */
export const hayAlmacenamiento = () => !!process.env.BLOB_READ_WRITE_TOKEN;

/** Directo de Blob, sin caché: usar antes de modificar y guardar. Tira error si Blob no responde. */
export async function leerJsonFresco(prefijo: string): Promise<unknown> {
  if (!hayAlmacenamiento()) return null;
  const { blobs } = await list({ prefix: prefijo });
  const ultimo = blobs.sort((a, b) => +b.uploadedAt - +a.uploadedAt)[0];
  if (!ultimo) return null;
  const res = await fetch(ultimo.url, { cache: "no-store" });
  // Con el almacenamiento bloqueado responde 403: es un error, no "no hay datos"
  if (!res.ok) throw new Error(`Blob respondió ${res.status}`);
  return res.json();
}

export const leerJson = (prefijo: string): Promise<unknown> =>
  hayAlmacenamiento() ? unstable_cache(leerJsonFresco, ["blob-json"], { tags: [prefijo], revalidate: 86400 })(prefijo) : Promise.resolve(null);

/** Guarda y borra las versiones anteriores. Solo desde Server Actions (por updateTag). */
export async function escribirJson(prefijo: string, datos: unknown) {
  const { blobs } = await list({ prefix: prefijo });
  // Archivo nuevo en cada guardado (sufijo al azar): no se puede adivinar ni queda una versión vieja en la CDN
  await put(`${prefijo}.json`, JSON.stringify(datos), { access: "public", addRandomSuffix: true, contentType: "application/json" });
  if (blobs.length) await del(blobs.map((b) => b.url));
  updateTag(prefijo);
}
