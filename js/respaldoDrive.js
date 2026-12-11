/* =========================================================
   Respaldo en Google Drive (desde la versión 17). Solo el administrador.
   - Sube el mismo respaldo .json que «Descargar respaldo» (todas las
     colecciones y la configuración) a la carpeta «MICA Gestión respaldos».
   - Deja solo las últimas N copias: las más viejas van a la papelera de Drive.
   - Anota el último respaldo en config/backup; como la app escucha toda la
     colección config, el aviso se actualiza en todos los dispositivos.
   - Usa la API REST de Drive v3 con fetch y el permiso drive.file
     (la app solo ve los archivos que ella misma crea).
   ========================================================= */
import { S, estado, respaldo, guardarConfig } from "./db.js";
import { FIREBASE } from "./config.js";
import { permisoDrive, olvidarTokenDrive } from "./auth.js";
import * as PER from "./permisos.js";
import { esc, toast, modal, ICONOS } from "./ui.js";

const API = "https://www.googleapis.com/drive/v3/files";
const SUBIDA = "https://www.googleapis.com/upload/drive/v3/files";
const CARPETA = "MICA Gestión respaldos";
const TIPO_CARPETA = "application/vnd.google-apps.folder";
export const FRECUENCIA = 7;   // días entre avisos, si no se cambió
export const COPIAS = 10;      // copias que se conservan, si no se cambió

/* ---------- estado del respaldo ---------- */
export function config() {
  const b = S.config.backup || {};
  const n = (v, def) => (v === undefined || v === null || v === "" || isNaN(Number(v)) ? def : Math.max(0, Math.round(Number(v))));
  return { ultimo: b.ultimo || "", archivo: b.archivo || "", tam: Number(b.tam) || 0, carpetaId: b.carpetaId || "",
    frecuencia: n(b.frecuencia, FRECUENCIA), copias: Math.max(1, n(b.copias, COPIAS)) };
}

/* Días enteros desde el último respaldo (null si nunca se hizo). */
export function diasDesde(iso = config().ultimo) {
  const t = Date.parse(iso || "");
  return isNaN(t) ? null : Math.max(0, Math.floor((Date.now() - t) / 86400000));
}

export const textoHace = d => (d === null ? "nunca" : d === 0 ? "hoy" : d === 1 ? "ayer" : `hace ${d} días`);
export const disponible = () => estado.modo === "nube" && PER.esAdmin();
export const hayDatos = () => S.proyectos.length + S.movimientos.length > 0;

/* ¿Corresponde mostrar el aviso? Solo al administrador, en la nube, con datos cargados. */
export function vencido() {
  if (!disponible() || !estado.listo || !hayDatos()) return false;
  const c = config();
  if (!c.frecuencia) return false;
  const d = diasDesde(c.ultimo);
  return d === null || d >= c.frecuencia;
}

export const urlCarpeta = id => "https://drive.google.com/drive/folders/" + encodeURIComponent(id);
export function fmtTam(b) {
  if (!b) return "—";
  if (b < 1024) return b + " B";
  if (b < 1024 * 1024) return (b / 1024).toLocaleString("es-AR", { maximumFractionDigits: 0 }) + " KB";
  return (b / 1024 / 1024).toLocaleString("es-AR", { maximumFractionDigits: 1 }) + " MB";
}

/* ---------- errores en castellano ---------- */
const urlActivarApi = () => `https://console.cloud.google.com/apis/library/drive.googleapis.com?project=${encodeURIComponent(FIREBASE.projectId || "")}`;
function errorMica(mensaje, extra = {}) { return Object.assign(new Error(mensaje), { mica: true }, extra); }

async function errorDeDrive(r) {
  let d = {};
  try { d = await r.json(); } catch (e) { /* sin cuerpo */ }
  const err = d.error || {};
  const razones = (err.errors || []).map(x => x.reason).concat((err.details || []).map(x => x.reason)).filter(Boolean).join(" ");
  const texto = (err.message || "") + " " + razones;
  if (r.status === 401) { olvidarTokenDrive(); return errorMica("El permiso de Google venció. Volvé a tocar Respaldar."); }
  if (/accessNotConfigured|SERVICE_DISABLED|has not been used|is disabled/i.test(texto))
    return errorMica("La API de Google Drive no está activada en el proyecto de Google Cloud de la app.", { link: urlActivarApi(), linkTexto: "Activar la API de Drive" });
  if (/storageQuotaExceeded|quotaExceeded|storage quota/i.test(texto)) return errorMica("Tu Google Drive no tiene espacio. Liberá lugar (o vaciá la papelera de Drive) y volvé a probar.");
  if (/insufficient|ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficientPermissions/i.test(texto)) {
    olvidarTokenDrive();
    return errorMica("No diste permiso para guardar en Drive. Volvé a tocar Respaldar y, en la ventana de Google, marcá la casilla de Google Drive.");
  }
  return errorMica("Google Drive respondió con un error (" + r.status + "): " + (err.message || r.statusText || "sin detalle"));
}

function errorDePermiso(e) {
  const c = (e && e.code) || "";
  if (e && e.mica) return e;
  if (/popup-closed|cancelled-popup|user-cancelled/.test(c)) return errorMica("No aceptaste el permiso de Google. Sin ese permiso la app no puede guardar en Drive.");
  if (/user-mismatch/.test(c)) return errorMica("Elegiste otra cuenta de Google. Usá la misma con la que entraste a la app.");
  if (/network-request-failed/.test(c)) return errorMica("Sin conexión. Revisá internet y volvé a tocar Respaldar.");
  if (/popup-blocked/.test(c)) return errorMica("El navegador bloqueó la ventana de Google. Permití ventanas emergentes para esta página y volvé a tocar Respaldar.");
  if (/requires-recent-login|user-token-expired|invalid-credential/.test(c)) return errorMica("La sesión venció. Salí y volvé a entrar a la app, y después tocá Respaldar.");
  return errorMica("No se pudo pedir el permiso de Google: " + ((e && e.message) || e));
}

/* fetch a Drive con el permiso; traduce «sin conexión» y los errores de Drive. */
async function drive(token, url, opciones = {}) {
  if (!navigator.onLine) throw errorMica("Sin conexión. Revisá internet y volvé a tocar Respaldar.");
  let r;
  try {
    r = await fetch(url, Object.assign({}, opciones, { headers: Object.assign({ Authorization: "Bearer " + token }, opciones.headers || {}) }));
  } catch (e) { throw errorMica("Sin conexión con Google Drive. Revisá internet y volvé a tocar Respaldar."); }
  if (!r.ok) throw await errorDeDrive(r);
  return r.status === 204 ? {} : r.json();
}

const consulta = (q, campos, extra = "") => `${API}?q=${encodeURIComponent(q)}&fields=${encodeURIComponent(campos)}&spaces=drive${extra}`;
const comillas = s => String(s).replace(/\\/g, "\\\\").replace(/'/g, "\\'");

/* ---------- pasos ---------- */
/* La carpeta guardada, si todavía existe y no está en la papelera; si no, la busca o la crea de nuevo. */
async function carpeta(token, id) {
  if (id) {
    try {
      const f = await drive(token, `${API}/${encodeURIComponent(id)}?fields=id,trashed`);
      if (f && f.id && !f.trashed) return f.id;
    } catch (e) {
      if (!/\(404\)/.test(e.message)) throw e;   // la borraron del todo: se crea otra
    }
  }
  const r = await drive(token, consulta(`name='${comillas(CARPETA)}' and mimeType='${TIPO_CARPETA}' and trashed=false`, "files(id)", "&pageSize=1"));
  if (r.files && r.files.length) return r.files[0].id;
  const nueva = await drive(token, `${API}?fields=id`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: CARPETA, mimeType: TIPO_CARPETA }) });
  return nueva.id;
}

function nombreArchivo(f = new Date()) {
  const d = n => String(n).padStart(2, "0");
  return `MICA_respaldo_${f.getFullYear()}-${d(f.getMonth() + 1)}-${d(f.getDate())}_${d(f.getHours())}${d(f.getMinutes())}.json`;
}

async function subir(token, carpetaId, nombre, texto) {
  const corte = "mica" + Math.random().toString(36).slice(2);
  const cuerpo = `--${corte}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    JSON.stringify({ name: nombre, parents: [carpetaId], mimeType: "application/json" }) +
    `\r\n--${corte}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` + texto + `\r\n--${corte}--`;
  return drive(token, `${SUBIDA}?uploadType=multipart&fields=id,name,size`, { method: "POST", headers: { "Content-Type": "multipart/related; boundary=" + corte }, body: cuerpo });
}

/* Deja las últimas N copias; las demás van a la papelera de Drive (no se borran del todo). */
async function limpiar(token, carpetaId, copias) {
  const r = await drive(token, consulta(`'${comillas(carpetaId)}' in parents and trashed=false and name contains 'MICA_respaldo_'`, "files(id,name,createdTime)", "&orderBy=createdTime%20desc&pageSize=200"));
  const viejas = (r.files || []).slice(copias);
  for (const f of viejas) {
    await drive(token, `${API}/${encodeURIComponent(f.id)}?fields=id`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ trashed: true }) });
  }
  return viejas.length;
}

/* Hace el respaldo completo. Devuelve null si se fue a pedir permiso por redirección. */
export async function respaldarEnDrive() {
  if (!disponible()) throw errorMica("El respaldo en Drive es solo para el administrador, con la app en la nube.");
  let token;
  try { token = await permisoDrive(); } catch (e) { throw errorDePermiso(e); }
  if (!token) return null;
  const c = config();
  const carpetaId = await carpeta(token, c.carpetaId);
  const nombre = nombreArchivo();
  const texto = JSON.stringify(respaldo(), null, 1);
  const f = await subir(token, carpetaId, nombre, texto);
  const tam = Number(f.size) || new Blob([texto]).size;
  guardarConfig("backup", { ultimo: new Date().toISOString(), archivo: f.name || nombre, tam, carpetaId });
  let limpiadas = 0, errorLimpieza = null;
  try { limpiadas = await limpiar(token, carpetaId, c.copias); } catch (e) { errorLimpieza = e; console.warn("No se pudieron limpiar las copias viejas", e); }
  return { archivo: f.name || nombre, tam, carpetaId, limpiadas, errorLimpieza };
}

/* ---------- para los botones ---------- */
let enCurso = false;
export async function respaldarAhora(btn) {
  if (enCurso) return;
  enCurso = true;
  const original = btn ? btn.innerHTML : "";
  if (btn) { btn.disabled = true; btn.textContent = "Respaldando…"; }
  try {
    const r = await respaldarEnDrive();
    if (!r) return;   // se fue a Google por redirección; al volver sigue solo
    toast(`Respaldo guardado en Drive · ${r.archivo} (${fmtTam(r.tam)})` + (r.errorLimpieza ? ". No se pudieron mandar a la papelera las copias viejas; se intenta de nuevo la próxima vez." : ""));
  } catch (e) {
    if (!(e && e.mica)) console.error(e);   // los errores conocidos ya tienen su mensaje
    mostrarError(e);
  } finally {
    enCurso = false;
    if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = original; }
  }
}

export function mostrarError(e) {
  const msg = (e && e.mica ? e.message : "No se pudo hacer el respaldo: " + ((e && e.message) || e));
  if (e && e.link) {
    modal("No se pudo respaldar", `<div class="aviso">${ICONOS.alerta}<div>${esc(msg)}</div></div>
      <p style="margin-top:0">Es un paso único: abrí el enlace con la cuenta de Google dueña de Firebase, tocá <b>Habilitar</b>, esperá un par de minutos y volvé a tocar Respaldar.</p>
      <div class="form-pie"><a class="btn btn-pri" href="${esc(e.link)}" target="_blank" rel="noopener">${esc(e.linkTexto || "Abrir")}</a><button class="btn btn-sec" data-cerrar>Cerrar</button></div>`);
  } else toast(msg, "error");
}
