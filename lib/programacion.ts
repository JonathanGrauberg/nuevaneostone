import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { escribirJson, leerJson, leerJsonFresco } from "./blobJson";

/**
 * /programacion: semana de fabricación de los pedidos, para distribuidores.
 *
 * Cuentas: se guardan en Vercel Blob con la contraseña cifrada (scrypt) y casa central
 * las administra desde la página. La primera vez se cargan de la variable de entorno
 * PROGRAMACION_CUENTAS (JSON { "usuario": { "clave": "...", "nombre": "..." } }); desde el
 * primer cambio hecho en la página, manda lo guardado en Blob.
 * Los usuarios de EDITORES pueden cambiar la fecha y las cuentas.
 *
 * Además del hash, cada clave se guarda cifrada (AES-256-GCM) para que casa central pueda
 * exportar el listado de usuarios y contraseñas. La llave sale de PROGRAMACION_CLAVE_LISTADO
 * o, si no está, de PROGRAMACION_CUENTAS: si se cambia esa variable, las claves cifradas
 * dejan de poder leerse (se recuperan volviendo a cargarlas desde la página).
 */
export const EDITORES = ["neostone"];
const COOKIE = "neostone-programacion";
const P_FECHA = "programacion/fecha";
const P_CUENTAS = "programacion/cuentas";

type Cuenta = { nombre: string; sal: string; hash: string; cifrada?: string };
type Cuentas = Record<string, Cuenta>;

const cifrar = (clave: string, sal: string) => scryptSync(clave, sal, 32).toString("hex");
const normalizar = (usuario: string) => usuario.trim().toLowerCase();

const llave = () =>
  createHash("sha256")
    .update(`programacion-listado:${process.env.PROGRAMACION_CLAVE_LISTADO ?? process.env.PROGRAMACION_CUENTAS ?? ""}`)
    .digest();

function encriptar(clave: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", llave(), iv);
  const datos = Buffer.concat([c.update(clave, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), datos].map((b) => b.toString("base64")).join(".");
}

function desencriptar(cifrada: string): string | null {
  try {
    const [iv, tag, datos] = cifrada.split(".").map((p) => Buffer.from(p, "base64"));
    const d = createDecipheriv("aes-256-gcm", llave(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(datos), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}
const iguales = (a: string, b: string) => {
  const [x, y] = [a, b].map((s) => createHash("sha256").update(s).digest());
  return timingSafeEqual(x, y);
};

/** Cuentas iniciales desde la variable de entorno. Sal fija por usuario, para que no cambie entre pedidos. */
function clavesIniciales() {
  return z.record(z.string(), z.object({ clave: z.string().min(1), nombre: z.string().default("") })).parse(JSON.parse(process.env.PROGRAMACION_CUENTAS ?? ""));
}

function cuentasIniciales(): Cuentas {
  try {
    const crudo = clavesIniciales();
    return Object.fromEntries(
      Object.entries(crudo).map(([u, c]) => {
        const sal = createHash("sha256").update(`programacion:${normalizar(u)}`).digest("hex").slice(0, 32);
        return [normalizar(u), { nombre: c.nombre, sal, hash: cifrar(c.clave, sal) }];
      }),
    );
  } catch {
    return {};
  }
}

export async function leerCuentas(): Promise<Cuentas> {
  try {
    const guardadas = await leerJson(P_CUENTAS);
    if (guardadas) return guardadas as Cuentas;
  } catch {}
  return cuentasIniciales();
}

/**
 * Para modificar y volver a guardar. Si Blob no responde tira error, en vez de partir de las
 * cuentas iniciales: guardarlas pisaría las altas, bajas y contraseñas cambiadas desde la página.
 */
const cuentasParaEditar = async () => ((await leerJsonFresco(P_CUENTAS)) as Cuentas | null) ?? cuentasIniciales();

export const hayCuentas = async () => Object.keys(await leerCuentas()).length > 0;

// Firma de la sesión con el hash de la cuenta: si se cambia la contraseña o se borra la cuenta, deja de valer
const firma = (usuario: string, cuenta: Cuenta) => createHmac("sha256", cuenta.hash).update(`programacion:${usuario}`).digest("hex");

export type Sesion = { usuario: string; nombre: string; editor: boolean };

export async function sesionActual(): Promise<Sesion | null> {
  const [usuario, sello] = (await cookies()).get(COOKIE)?.value?.split("|") ?? [];
  if (!usuario || !sello) return null;
  const cuenta = (await leerCuentas())[usuario];
  if (!cuenta || !iguales(sello, firma(usuario, cuenta))) return null;
  return { usuario, nombre: cuenta.nombre, editor: EDITORES.includes(usuario) };
}

/** Devuelve false si el usuario no existe o la contraseña no coincide. El usuario no distingue mayúsculas. */
export async function iniciarSesion(usuarioIngresado: string, clave: string) {
  const usuario = normalizar(usuarioIngresado);
  const cuenta = (await leerCuentas())[usuario];
  if (!cuenta || !iguales(cifrar(clave, cuenta.sal), cuenta.hash)) return false;
  (await cookies()).set(COOKIE, `${usuario}|${firma(usuario, cuenta)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/programacion",
    maxAge: 60 * 60 * 24 * 30,
  });
  return true;
}

export async function cerrarSesion() {
  (await cookies()).delete({ name: COOKIE, path: "/programacion" });
}

/** Alta o cambio de contraseña (si el usuario ya existe, se reemplaza su clave y nombre). */
export async function guardarCuenta(usuarioIngresado: string, nombre: string, clave: string) {
  const usuario = normalizar(usuarioIngresado);
  const cuentas = await cuentasParaEditar();
  const sal = randomBytes(16).toString("hex");
  cuentas[usuario] = { nombre: nombre.trim() || cuentas[usuario]?.nombre || "", sal, hash: cifrar(clave, sal), cifrada: encriptar(clave) };
  await escribirJson(P_CUENTAS, cuentas);
  return usuario;
}

export async function borrarCuenta(usuario: string) {
  const cuentas = await cuentasParaEditar();
  delete cuentas[usuario];
  await escribirJson(P_CUENTAS, cuentas);
}

/** Fecha guardada (AAAA-MM-DD) o null si todavía no se cargó ninguna. */
export async function leerFecha(): Promise<string | null> {
  try {
    const datos = (await leerJson(P_FECHA)) as { fecha?: unknown } | null;
    return typeof datos?.fecha === "string" ? datos.fecha : null;
  } catch {
    return null;
  }
}

export async function guardarFecha(fecha: string, usuario: string) {
  await escribirJson(P_FECHA, { fecha, usuario, cambiada: new Date().toISOString() });
}

export type FilaListado = { usuario: string; nombre: string; clave: string | null; editor: boolean };

/**
 * Usuarios con su contraseña, para exportar (solo casa central).
 * clave = null si no se puede recuperar: cuentas dadas de alta antes de que existiera el listado.
 */
export async function listadoConClaves(): Promise<FilaListado[]> {
  const cuentas = await leerCuentas();
  let iniciales: Record<string, { clave: string }> = {};
  try {
    iniciales = Object.fromEntries(Object.entries(clavesIniciales()).map(([u, c]) => [normalizar(u), c]));
  } catch {}
  return Object.entries(cuentas)
    .map(([usuario, c]) => {
      let clave = c.cifrada ? desencriptar(c.cifrada) : null;
      // Cuentas que siguen con la clave de la variable de entorno (no se cambió desde la página)
      const inicial = iniciales[usuario]?.clave;
      if (clave === null && inicial && iguales(cifrar(inicial, c.sal), c.hash)) clave = inicial;
      return { usuario, nombre: c.nombre, clave, editor: EDITORES.includes(usuario) };
    })
    .sort((a, b) => Number(b.editor) - Number(a.editor) || (a.nombre || a.usuario).localeCompare(b.nombre || b.usuario, "es"));
}
