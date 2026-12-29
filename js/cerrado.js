/* =========================================================
   Proyectos cerrados (desde la versión 20).
   Un proyecto cerrado queda totalmente cerrado: no se le puede
   cargar, cambiar ni borrar nada (movimientos, certificados,
   avance, presupuesto, datos del proyecto ni pedidos de los
   operativos). Para cambiar algo hay que reabrirlo desde
   Ajustes → Proyectos (con doble confirmación).
   La guardia se instala en db.js, así ninguna pantalla se la saltea.
   ========================================================= */
import { S, ponerGuardia } from "./db.js";

const proy = id => S.proyectos.find(p => p.id === id);
export const esCerrado = id => { const p = proy(id); return !!(p && p.estado === "cerrado"); };

/* Proyectos que toca un registro de una colección. */
function proyectosDe(col, o) {
  if (!o) return [];
  if (col === "movimientos") return [o.bolsillo, o.destino, o.compiva && o.compiva.proyecto, o.proyectoBanco].filter(Boolean);
  if (col === "certificados" || col === "avances") return [o.proyecto].filter(Boolean);
  if (col === "solicitudes") return proyectosDe(o.coleccion, o.datos).concat(proyectosDe(o.coleccion, o.anterior));
  return [];
}

/* Primer proyecto cerrado que toca un registro (como queda y como estaba). */
export function cerradoQueToca(col, o) {
  const antes = o && o.id && S[col] && Array.isArray(S[col]) ? S[col].find(x => x.id === o.id) : null;
  const ids = proyectosDe(col, o).concat(proyectosDe(col, antes));
  return ids.map(proy).find(p => p && p.estado === "cerrado") || null;
}

export const mensaje = p => `«${p.nombre}» está cerrado: no se le puede cargar, cambiar ni borrar nada. Si hace falta, reabrilo desde Ajustes → Proyectos.`;

/* Movimiento que toca un proyecto cerrado (para esconder Editar y Borrar). */
export const movBloqueado = m => !!cerradoQueToca("movimientos", m);

/* La guardia: devuelve el motivo si no se puede escribir, o "". */
function guardia(col, o) {
  if (!o) return "";
  if (col === "proyectos") {
    const antes = proy(o.id);
    return antes && antes.estado === "cerrado" ? mensaje(antes) : "";
  }
  // Rechazar o cancelar un pedido viejo de un proyecto cerrado sí se puede; crearlo o aprobarlo, no.
  if (col === "solicitudes" && o.estado !== "pendiente" && o.estado !== "aprobada") return "";
  const p = cerradoQueToca(col, o);
  return p ? mensaje(p) : "";
}

export function instalar() { ponerGuardia(guardia); }
