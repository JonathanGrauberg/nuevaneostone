import Link from "next/link";
import { leerCatalogo } from "@/lib/catalogo";

/** Acceso al catálogo de accesorios al pie de colecciones (solo si ya hay uno cargado). */
export async function AccesoAccesorios() {
  if (!(await leerCatalogo())) return null;
  return (
    <section className="pb-24">
      <div className="container-x">
        <Link
          href="/colecciones/accesorios"
          className="group flex flex-col items-start justify-between gap-6 border border-line p-8 transition-colors duration-500 hover:border-fg md:flex-row md:items-center md:p-12"
        >
          <div>
            <p className="eyebrow">Accesorios</p>
            <p className="mt-4 font-display text-2xl font-extralight md:text-4xl">
              Todo se desliza, gira, sube <span className="font-normal">y se ordena</span>
            </p>
            <p className="mt-3 max-w-xl text-fg-soft">Despensas extraíbles, rinconeros, cubierteros, zapateros y más, para cocina, vestidor y placard.</p>
          </div>
          <span className="link-line shrink-0">Ver catálogo →</span>
        </Link>
      </div>
    </section>
  );
}
