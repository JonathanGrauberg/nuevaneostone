"use client";

import { upload } from "@vercel/blob/client";
import { useState } from "react";
import { guardarCatalogo } from "./acciones";

type Catalogo = { url: string; nombre: string; subido: string; id: string };
type Estado = { texto: string; error?: boolean; detalle?: string[] } | null;

const MAX_MB = 60;

/**
 * Archivos que el .html pide por separado (img/logo.png, fotos/x.jpg…). En la web
 * no existen: el catálogo tiene que venir en un solo archivo con todo adentro.
 */
function archivosSueltos(html: string) {
  const refs = [
    ...html.matchAll(/\s(?:src|poster|data-src)\s*=\s*["']([^"']+)["']/gi),
    ...html.matchAll(/<link\b[^>]*\bhref\s*=\s*["']([^"']+)["']/gi),
    // url(...) de CSS, no funciones de JS como toDataURL(...) o resolveURL(...)
    ...html.matchAll(/(?<![\w$.])url\(\s*["']?([^"')]+)["']?\s*\)/gi),
  ].map((m) => m[1].trim());
  const externa = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\$\{|\{\{)/i;
  return [...new Set(refs.filter((r) => r && !externa.test(r)))];
}

export function PanelCatalogo({ inicial }: { inicial: Catalogo | null }) {
  const [catalogo, setCatalogo] = useState(inicial);
  const [estado, setEstado] = useState<Estado>(null);
  const [ocupado, setOcupado] = useState(false);
  const [encima, setEncima] = useState(false);

  const subir = async (f: File) => {
    if (!/\.html?$/i.test(f.name)) return setEstado({ texto: "Tiene que ser un archivo .html (no PDF ni imagen).", error: true });
    if (f.size > MAX_MB * 1024 * 1024) return setEstado({ texto: `El archivo pesa más de ${MAX_MB} MB. Pedile a Claude que comprima las fotos.`, error: true });

    const sueltos = archivosSueltos(await f.text());
    if (sueltos.length) {
      return setEstado({
        texto: `El archivo usa ${sueltos.length === 1 ? "1 archivo aparte" : `${sueltos.length} archivos aparte`} que no vienen adentro, y en la web se verían rotos. Pedile a Claude: "Pasame el catálogo en un solo archivo .html con todas las imágenes incluidas adentro".`,
        error: true,
        detalle: sueltos.slice(0, 8),
      });
    }

    setOcupado(true);
    try {
      const subido = await upload("catalogo/accesorios.html", f, {
        access: "public",
        contentType: "text/html",
        handleUploadUrl: "/api/admin/subir",
        multipart: f.size > 20 * 1024 * 1024,
        onUploadProgress: ({ percentage }) => setEstado({ texto: `Subiendo ${f.name}… ${Math.round(percentage)}%` }),
      });
      setEstado({ texto: "Publicando…" });
      const r = await guardarCatalogo(subido.url, f.name);
      if ("error" in r) return setEstado({ texto: r.error!, error: true });
      setCatalogo(r.catalogo);
      setEstado({ texto: "¡Listo! El catálogo nuevo ya se ve en la web." });
    } catch (e) {
      setEstado({ texto: `No se pudo subir: ${(e as Error).message}`, error: true });
    } finally {
      setOcupado(false);
    }
  };

  const quitar = async () => {
    if (!window.confirm("¿Sacar el catálogo de la web? La página de accesorios va a mostrar “Próximamente”.")) return;
    setOcupado(true);
    const r = await guardarCatalogo(null);
    setOcupado(false);
    if ("error" in r) return setEstado({ texto: r.error!, error: true });
    setCatalogo(null);
    setEstado({ texto: "Listo, el catálogo ya no se muestra." });
  };

  const fecha = catalogo && new Date(catalogo.subido).toLocaleString("es-AR", { dateStyle: "long", timeStyle: "short" });

  return (
    <div className="grid gap-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="flex flex-col gap-8">
        <div className="text-fg-soft">
          <p>
            Se ve en{" "}
            <a href="/colecciones/accesorios" target="_blank" className="link-line text-fg">
              neostone.com.ar/colecciones/accesorios
            </a>{" "}
            y al pie de Colecciones.
          </p>
          <p className="mt-4">
            Para cambiarlo: pedile los cambios a Claude, descargá el <b className="text-fg">.html</b> nuevo y subilo acá. Reemplaza al anterior.
          </p>
        </div>

        <label
          onDragOver={(e) => {
            e.preventDefault();
            setEncima(true);
          }}
          onDragLeave={() => setEncima(false)}
          onDrop={(e) => {
            e.preventDefault();
            setEncima(false);
            const f = e.dataTransfer.files[0];
            if (f && !ocupado) subir(f);
          }}
          className={`grid min-h-40 place-items-center border border-dashed px-6 py-10 text-center transition-colors ${
            ocupado ? "cursor-wait opacity-60" : "cursor-pointer"
          } ${encima ? "border-accent bg-accent/10" : "border-line-strong bg-surface hover:border-fg"}`}
        >
          <span>
            <span className="block font-display text-lg font-light">{catalogo ? "Subir catálogo nuevo" : "Subir catálogo"}</span>
            <span className="mt-2 block text-sm text-muted">Arrastrá el archivo .html acá o tocá para elegirlo</span>
          </span>
          <input
            type="file"
            accept=".html,.htm,text/html"
            disabled={ocupado}
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) subir(f);
              e.target.value = "";
            }}
          />
        </label>

        {estado && (
          <div role="status" className={estado.error ? "text-red-400" : "text-fg"}>
            <p>{estado.texto}</p>
            {estado.detalle && (
              <ul className="mt-3 list-disc pl-5 text-sm text-muted">
                {estado.detalle.map((d) => (
                  <li key={d} className="break-all">
                    {d}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {catalogo && (
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6 text-sm text-muted">
            <span>
              Publicado: <span className="text-fg">{catalogo.nombre || "catálogo"}</span>
              <br />
              {fecha}
            </span>
            <button type="button" onClick={quitar} disabled={ocupado} className="link-line">
              Sacar de la web
            </button>
          </div>
        )}
      </div>

      <div>
        <span className="eyebrow">Vista previa</span>
        <div className="mt-3 aspect-[4/3] overflow-hidden border border-line bg-black">
          {catalogo ? (
            <iframe
              key={catalogo.id}
              src={`/colecciones/accesorios/archivo?v=${catalogo.id}`}
              title="Vista previa del catálogo"
              sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms allow-modals"
              className="h-full w-full"
            />
          ) : (
            <p className="grid h-full place-items-center px-6 text-center text-sm text-white/50">Todavía no hay catálogo cargado.</p>
          )}
        </div>
      </div>
    </div>
  );
}
