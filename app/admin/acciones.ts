"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cerrarSesion, estaLogueado, iniciarSesion } from "@/lib/admin";
import { escribirCatalogo, esUrlDeCatalogo, type Catalogo } from "@/lib/catalogo";
import { escribirPromo } from "@/lib/promo";
import { promoSchema } from "@/lib/promoSchema";

export async function entrar(_: string | null, form: FormData) {
  const ok = await iniciarSesion(String(form.get("clave") ?? ""));
  if (!ok) return "Contraseña incorrecta.";
  redirect("/admin");
}

export async function salir() {
  await cerrarSesion();
  redirect("/admin");
}

export async function guardarPromo(datos: unknown) {
  if (!(await estaLogueado())) return { error: "Sesión vencida: volvé a entrar al panel." };
  const promo = promoSchema.safeParse({ ...(datos as object), id: Date.now().toString(36) });
  if (!promo.success) return { error: "Falta la imagen principal." };
  await escribirPromo(promo.data);
  return { promo: promo.data };
}

/** Publica el catálogo de accesorios recién subido (url = archivo en Vercel Blob), o lo saca con null. */
export async function guardarCatalogo(url: string | null, nombre = "") {
  if (!(await estaLogueado())) return { error: "Sesión vencida: volvé a entrar al panel." };
  if (url !== null && !esUrlDeCatalogo(url)) return { error: "El archivo no se subió bien. Probá de nuevo." };
  const catalogo: Catalogo | null = url ? { url, nombre: nombre.slice(0, 200), subido: new Date().toISOString(), id: Date.now().toString(36) } : null;
  try {
    await escribirCatalogo(catalogo);
  } catch {
    return { error: "No se pudo guardar: el almacenamiento no responde. No se cambió nada." };
  }
  // Colecciones (el acceso a accesorios) y la página del catálogo
  revalidatePath("/colecciones", "layout");
  return { catalogo };
}
