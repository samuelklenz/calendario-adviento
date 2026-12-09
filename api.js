// Conexión con la base de datos (Supabase). La clave es pública: los datos
// solo se pueden leer o cambiar con las funciones protegidas por contraseña.
const SB_URL = "https://wzftwyqpwjmfumaypank.supabase.co";
const SB_KEY = "sb_publishable_7kuC7WE3RB4gl6xQU2rvQw_S6IvVXsh";

async function rpc(fn, args = {}) {
  const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: SB_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  const txt = await r.text();
  let data = null;
  try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
  if (!r.ok) throw new Error((data && data.message) || "error");
  return data;
}

// Cada página guarda su propia sesión (admin y calendario por separado)
// persistente = se recuerda en este dispositivo aunque cierres el navegador
function crearSesion(clave, persistente) {
  const almacen = () => (persistente ? localStorage : sessionStorage);
  return {
    get() { try { return almacen().getItem(clave); } catch (e) { return null; } },
    set(t) { try { almacen().setItem(clave, t); } catch (e) {} },
    borrar() { try { almacen().removeItem(clave); } catch (e) {} },
  };
}

const errores = {
  incorrecto: "Usuario o contraseña incorrectos.",
  usuario_existe: "Ese usuario ya existe. Elige otro nombre de usuario.",
  usuario_malo: "El usuario debe tener de 3 a 30 letras o números, sin espacios.",
  datos_cortos: "El usuario necesita al menos 3 letras y la contraseña al menos 6.",
  sin_sesion: "Tu sesión ha caducado. Vuelve a entrar.",
  foto_grande: "La foto es demasiado grande.",
  no_proyecto: "No existe ningún calendario con ese nombre.",
  nombre_repetido: "Ya tienes un calendario con ese nombre.",
  nombre_corto: "El nombre necesita al menos 2 letras.",
};
const textoError = (e) => errores[e.message] || "Algo ha fallado. Revisa tu conexión e inténtalo de nuevo.";
