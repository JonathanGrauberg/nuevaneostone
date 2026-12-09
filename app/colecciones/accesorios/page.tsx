import type { Metadata } from "next";
import Link from "next/link";
import { leerCatalogo } from "@/lib/catalogo";

export const metadata: Metadata = {
  title: "Accesorios",
  description:
    "Catálogo de accesorios Neostone para cocina, vestidor y placard: despensas extraíbles, rinconeros, cubierteros, porta residuos, zapateros y más.",
  alternates: { canonical: "/colecciones/accesorios" },
};

/** Catálogo de accesorios: el .html que Neostone sube desde /admin, mostrado a pantalla completa. */
export default async function AccesoriosPage() {
  const catalogo = await leerCatalogo();

  return (
    <section className="force-dark bg-bg pt-[72px]">
      <div className="container-x flex flex-wrap items-center justify-between gap-x-8 gap-y-2 py-5">
        <p className="eyebrow">
          <Link href="/colecciones" className="transition-colors hover:text-fg">
            Colecciones
          </Link>
          <span className="mx-2 text-line-strong">/</span>
          <span className="text-accent">Accesorios</span>
        </p>
        {catalogo && (
          <a href={`/colecciones/accesorios/archivo?v=${catalogo.id}`} target="_blank" rel="noopener" className="eyebrow transition-colors hover:text-fg">
            Abrir en pantalla completa ↗
          </a>
        )}
      </div>

      {catalogo ? (
        <iframe
          key={catalogo.id}
          src={`/colecciones/accesorios/archivo?v=${catalogo.id}`}
          title="Catálogo de accesorios Neostone"
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms allow-modals allow-downloads"
          allow="fullscreen; xr-spatial-tracking"
          allowFullScreen
          className="block h-[calc(100svh-72px-64px)] min-h-[560px] w-full border-y border-line bg-black"
        />
      ) : (
        <div className="container-x border-t border-line py-32">
          <h1 className="font-display text-4xl font-extralight md:text-5xl">Accesorios</h1>
          <p className="mt-6 max-w-xl text-fg-soft">Estamos preparando el catálogo de accesorios. Muy pronto vas a poder verlo acá.</p>
        </div>
      )}
    </section>
  );
}
