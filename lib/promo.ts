import "server-only";
import { del } from "@vercel/blob";
import { escribirJson, hayAlmacenamiento, leerJson } from "./blobJson";
import { promoSchema, type Promo } from "./promoSchema";

/**
 * Popup de promoción del inicio. Se carga desde /admin y se guarda en Vercel Blob
 * (imágenes, video y este JSON de configuración), así no hace falta tocar código.
 */
const PREFIJO = "promo/config";
export { hayAlmacenamiento };

/** La promo guardada (activa o no), o null si todavía no se cargó ninguna. */
export async function leerPromo(): Promise<Promo | null> {
  try {
    const datos = await leerJson(PREFIJO);
    return datos ? promoSchema.parse(datos) : null;
  } catch {
    return null;
  }
}

/**
 * Guarda la configuración nueva y borra lo que quedó sin usar (configs viejas y
 * archivos reemplazados), para no acumular espacio en el almacenamiento.
 */
export async function escribirPromo(promo: Promo) {
  const anterior = await leerPromo();
  await escribirJson(PREFIJO, promo);
  const enUso = new Set([promo.imagen, promo.video, promo.videoCelular]);
  const sobrantes = [anterior?.imagen, anterior?.video, anterior?.videoCelular].filter((u): u is string => !!u && !enUso.has(u));
  if (sobrantes.length) await del(sobrantes);
}
