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

const sesion = {
  get() { try { return sessionStorage.getItem("adviento-token"); } catch (e) { return null; } },
  set(t) { try { sessionStorage.setItem("adviento-token", t); } catch (e) {} },
  borrar() { try { sessionStorage.removeItem("adviento-token"); } catch (e) {} },
};

const errores = {
  incorrecto: "Usuario o contraseña incorrectos.",
  ya_configurado: "El usuario y la contraseña ya se crearon y no se pueden volver a crear.",
  datos_cortos: "El usuario necesita al menos 3 letras y la contraseña al menos 6.",
  sin_sesion: "Tu sesión ha caducado. Vuelve a entrar.",
  foto_grande: "La foto es demasiado grande.",
};
const textoError = (e) => errores[e.message] || "Algo ha fallado. Revisa tu conexión e inténtalo de nuevo.";
