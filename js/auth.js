/* =========================================================
   Login.
   - Con Firebase configurado: Google, y solo los correos de
     USUARIOS (la base además lo controla en firestore.rules).
   - Sin Firebase: modo local, se elige el socio en pantalla.
   ========================================================= */
import { FIREBASE, USUARIOS, SOCIOS } from "./config.js";

const V = "10.12.5";
const URL = m => `https://www.gstatic.com/firebasejs/${V}/firebase-${m}.js`;
const LS_LOCAL = "mica_usuario_local";

export const hayFirebase = () => !!(FIREBASE.apiKey && FIREBASE.projectId);

let fb = null;

/* Carga los módulos de Firebase solo cuando hacen falta. */
export async function cargarFirebase() {
  if (fb) return fb;
  const [appMod, authMod, f] = await Promise.all([import(URL("app")), import(URL("auth")), import(URL("firestore"))]);
  const app = appMod.initializeApp(FIREBASE);
  const auth = authMod.getAuth(app);
  await authMod.setPersistence(auth, authMod.browserLocalPersistence);
  let db;
  try {
    // Caché local: la app abre rápido y sigue funcionando sin señal.
    db = f.initializeFirestore(app, { localCache: f.persistentLocalCache({ tabManager: f.persistentMultipleTabManager() }) });
  } catch (e) {
    db = f.getFirestore(app);
  }
  fb = { app, auth, authMod, db, f };
  return fb;
}

/* Devuelve el usuario autorizado o null. */
export function usuarioDeCorreo(email) {
  const e = String(email || "").toLowerCase();
  const u = USUARIOS.find(x => x.email.toLowerCase() === e);
  if (!u) return null;
  const s = SOCIOS.find(x => x.id === u.socio);
  return { email: e, socio: u.socio, nombre: s ? s.nombre : e };
}

/* Escucha el estado del login de Google. cb(usuario|null, motivo) */
export async function escucharLogin(cb) {
  const { auth, authMod } = await cargarFirebase();
  try {
    const r = await authMod.getRedirectResult(auth);
    // Volvimos de pedir permiso para Drive por redirección: se guarda el permiso y el respaldo sigue solo.
    if (r && marcaDrive()) guardarTokenDrive(authMod, r);
  } catch (e) {
    if (marcaDrive()) { borrarMarcaDrive(); errorRedirDrive = e; }
  }
  authMod.onAuthStateChanged(auth, async user => {
    if (!user) return cb(null, "");
    const u = usuarioDeCorreo(user.email);
    if (!u || !user.emailVerified) {
      await authMod.signOut(auth);
      return cb(null, `La cuenta ${user.email} no está autorizada para usar la app.`);
    }
    cb(Object.assign(u, { foto: user.photoURL || "" }), "");
  });
}

export async function entrarConGoogle() {
  const { auth, authMod } = await cargarFirebase();
  const prov = new authMod.GoogleAuthProvider();
  prov.setCustomParameters({ prompt: "select_account" });
  try {
    await authMod.signInWithPopup(auth, prov);
  } catch (e) {
    // Si el navegador bloquea la ventana emergente, se usa redirección.
    if (e && /popup-blocked|operation-not-supported/.test(e.code || "")) return authMod.signInWithRedirect(auth, prov);
    if (e && /popup-closed|cancelled-popup/.test(e.code || "")) return;
    throw e;
  }
}

export async function salir() {
  if (hayFirebase()) {
    const { auth, authMod } = await cargarFirebase();
    return authMod.signOut(auth);
  }
  try { localStorage.removeItem(LS_LOCAL); } catch (e) { /* nada */ }
}

/* ---------- permiso de Google Drive (para el respaldo) ----------
   Se pide sobre la sesión ya abierta, solo con el permiso drive.file:
   la app ve únicamente los archivos que ella misma crea.
   El permiso dura una hora; se guarda en memoria 50 minutos. */
const SCOPE_DRIVE = "https://www.googleapis.com/auth/drive.file";
const MARCA_DRIVE = "mica_respaldo_redir";
const VIDA_TOKEN = 50 * 60 * 1000;
let tokenDrive = null;           // { valor, vence }
let errorRedirDrive = null;      // error al volver de la redirección
let respaldoPendiente = false;   // volvimos de la redirección con permiso: falta subir el respaldo

const marcaDrive = () => { try { return sessionStorage.getItem(MARCA_DRIVE) === "1"; } catch (e) { return false; } };
const borrarMarcaDrive = () => { try { sessionStorage.removeItem(MARCA_DRIVE); } catch (e) { /* nada */ } };

function guardarTokenDrive(authMod, resultado) {
  const cred = authMod.GoogleAuthProvider.credentialFromResult(resultado);
  if (marcaDrive()) { borrarMarcaDrive(); respaldoPendiente = !!(cred && cred.accessToken); }
  if (!cred || !cred.accessToken) return null;
  tokenDrive = { valor: cred.accessToken, vence: Date.now() + VIDA_TOKEN };
  return tokenDrive.valor;
}

/* Al volver de la redirección: dice si hay que seguir con el respaldo (una sola vez) o si falló. */
export function tomarRespaldoPendiente() {
  const r = { seguir: respaldoPendiente, error: errorRedirDrive };
  respaldoPendiente = false; errorRedirDrive = null;
  return r;
}

/* El permiso venció o Drive lo rechazó: la próxima vez se vuelve a pedir. */
export function olvidarTokenDrive() { tokenDrive = null; }

/* Devuelve el permiso para Drive. Si hace falta, abre la ventana de Google.
   Si el navegador la bloquea, se va por redirección y devuelve null (la app se recarga). */
export async function permisoDrive() {
  if (tokenDrive && tokenDrive.vence > Date.now()) return tokenDrive.valor;
  const { auth, authMod } = await cargarFirebase();
  const user = auth.currentUser;
  if (!user) throw Object.assign(new Error("Tenés que entrar con Google para respaldar en Drive."), { code: "mica/sin-sesion" });
  const prov = new authMod.GoogleAuthProvider();
  prov.addScope(SCOPE_DRIVE);
  prov.setCustomParameters({ login_hint: user.email || "" });
  try {
    const r = await authMod.reauthenticateWithPopup(user, prov);
    const t = guardarTokenDrive(authMod, r);
    if (!t) throw Object.assign(new Error("Google no devolvió el permiso para Drive."), { code: "mica/sin-permiso" });
    return t;
  } catch (e) {
    if (e && /popup-blocked|operation-not-supported/.test(e.code || "")) {
      try { sessionStorage.setItem(MARCA_DRIVE, "1"); } catch (x) { /* nada */ }
      await authMod.reauthenticateWithRedirect(user, prov);
      return null;
    }
    throw e;
  }
}

/* ---------- modo local ---------- */
export function usuarioLocal() {
  try {
    const id = localStorage.getItem(LS_LOCAL);
    const s = SOCIOS.find(x => x.id === id);
    return s ? { email: "", socio: s.id, nombre: s.nombre, local: true } : null;
  } catch (e) { return null; }
}
export function entrarLocal(socioId) {
  try { localStorage.setItem(LS_LOCAL, socioId); } catch (e) { /* nada */ }
  const s = SOCIOS.find(x => x.id === socioId);
  return { email: "", socio: s.id, nombre: s.nombre, local: true };
}
