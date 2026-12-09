import { esUrlDeCatalogo, leerCatalogo } from "@/lib/catalogo";

export const dynamic = "force-dynamic";

/**
 * Sirve el .html del catálogo de accesorios desde nuestro dominio, aislado del sitio:
 * la cabecera "sandbox" le da un origen propio, así el archivo subido no puede leer
 * cookies ni tocar el resto de la web aunque traiga scripts (3D, animaciones, etc.).
 * La página lo pide con ?v=<versión>, por eso el CDN lo puede guardar mucho tiempo.
 */
export async function GET() {
  const catalogo = await leerCatalogo();
  if (!catalogo || !esUrlDeCatalogo(catalogo.url)) return new Response("Catálogo no disponible", { status: 404 });

  const res = await fetch(catalogo.url, { cache: "no-store" });
  if (!res.ok || !res.body) return new Response("Catálogo no disponible", { status: 502 });

  return new Response(res.body, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms allow-modals allow-downloads",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "public, max-age=300, s-maxage=31536000",
      "X-Robots-Tag": "noindex",
    },
  });
}
