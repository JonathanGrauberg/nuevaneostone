import "server-only";
import { del } from "@vercel/blob";
import { z } from "zod";
import { escribirJson, leerJson } from "./blobJson";

/**
 * Catálogo de accesorios: un archivo .html armado por Neostone (con fotos, 3D, etc.)
 * que se sube desde /admin a Vercel Blob. La web lo muestra en /colecciones/accesorios
 * dentro de un marco aislado, así lo pueden cambiar sin tocar código.
 */
const PREFIJO = "catalogo/config";
export const CARPETA = "catalogo/";

const catalogoSchema = z.object({
  url: z.url(),
  nombre: z.string().max(200),
  subido: z.string(),
  id: z.string(),
});
export type Catalogo = z.infer<typeof catalogoSchema>;

/** Solo archivos de nuestro almacenamiento y de la carpeta del catálogo. */
export function esUrlDeCatalogo(url: string) {
  try {
    const u = new URL(url);
    // VERCEL_BLOB_API_URL solo existe al probar en local con un almacenamiento simulado
    const deBlob = u.protocol === "https:" && u.hostname.endsWith(".public.blob.vercel-storage.com");
    const dePrueba = !!process.env.VERCEL_BLOB_API_URL && u.origin === new URL(process.env.VERCEL_BLOB_API_URL).origin;
    const ruta = dePrueba ? decodeURIComponent(u.pathname).replace(/^\/files\//, "/") : u.pathname;
    return (deBlob || dePrueba) && ruta.startsWith(`/${CARPETA}`) && ruta.endsWith(".html");
  } catch {
    return false;
  }
}

export async function leerCatalogo(): Promise<Catalogo | null> {
  try {
    const datos = catalogoSchema.safeParse(await leerJson(PREFIJO));
    return datos.success ? datos.data : null;
  } catch {
    return null;
  }
}

/** Publica el archivo nuevo (o ninguno, con null) y borra el anterior. */
export async function escribirCatalogo(nuevo: Catalogo | null) {
  const anterior = await leerCatalogo();
  await escribirJson(PREFIJO, nuevo ?? {});
  if (anterior && anterior.url !== nuevo?.url) await del(anterior.url).catch(() => {});
}
