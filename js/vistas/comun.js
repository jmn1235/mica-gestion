/* Piezas compartidas entre pantallas. */
import { app, fijarCtx } from "../contexto.js";
import * as M from "../modelo.js";
import { $, $$, esc, cabecera, ICONOS, modal, cerrarModal, confirmar2, toast, fmtFecha } from "../ui.js";
import { reabrirProyecto } from "../cierreProyecto.js";

/* Para pantallas que son de un proyecto: si arriba está elegido MICA o Magna, se pide elegir uno. */
export function pedirProyecto(el, titulo, sub) {
  const ps = M.proyectosOrdenados();
  el.innerHTML = cabecera("", titulo, sub) + `<section class="panel"><div class="panel-cab"><div><h2>Elegí un proyecto</h2><p class="panel-sub">Esta pantalla es de un proyecto. También podés cambiarlo en el selector de arriba.</p></div></div>
    ${ps.length ? `<div class="lista-proy">${ps.map(p => `<button class="btn btn-sec" data-p="${esc(p.id)}"><b>${esc(p.nombre)}</b><span class="mute">${esc(p.cliente || "")}</span></button>`).join("")}</div>` : `<div class="vacio">No hay proyectos. Creá uno en Ajustes.</div>`}</section>`;
  $$("[data-p]", el).forEach(b => b.addEventListener("click", () => {
    fijarCtx({ tipo: "proyecto", id: b.dataset.p });
    $$(".sel-ctx").forEach(s => { s.value = "p:" + b.dataset.p; });
    app.refrescar();
  }));
}

/* Letra de columna de Excel: 0 → A, 26 → AA. */
export function letraColumna(i) {
  let s = "";
  i++;
  while (i > 0) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); }
  return s;
}

/* Proyecto cerrado (desde la v20): la pantalla queda de solo lectura.
   Pone el aviso debajo del título, saca los botones que cambian algo (quitar)
   y desactiva los campos, salvo los que sirven para mirar (libres). */
export function soloLecturaCerrado(el, p, { quitar = "", libres = "" } = {}) {
  if (!p || p.estado !== "cerrado") return false;
  if (quitar) $$(quitar, el).forEach(x => x.remove());
  $$("input, select, textarea", el).forEach(i => { if (!(libres && i.matches(libres))) i.disabled = true; });
  const cab = el.querySelector(".cab");
  if (cab && !el.querySelector(".aviso-cerrado")) cab.insertAdjacentHTML("afterend", avisoCerradoHtml(p));
  return true;
}
export const avisoCerradoHtml = p => `<div class="aviso aviso-cerrado">${ICONOS.alerta}<div><b>${esc(p.nombre)} está cerrado.</b> Se puede mirar y exportar, pero no cargar, cambiar ni borrar nada. Para cambiar algo, reabrilo desde Ajustes → Proyectos.</div></div>`;
export function panelCerrado(el, p, titulo, volver) {
  el.innerHTML = cabecera(p.codigo || "Proyecto", titulo, esc(p.nombre)) + avisoCerradoHtml(p) + (volver ? `<div class="form-pie"><a class="btn btn-sec" href="${volver}">Volver</a></div>` : "");
}

/* Reabrir un proyecto cerrado, con doble confirmación: la ventana que explica y el doble toque. */
export function modalReabrir(p, alListo) {
  const md = modal(`Reabrir ${p.nombre}`, `<p style="margin-top:0">${esc(p.nombre)} se cerró${p.fechaCierre ? ` el ${esc(fmtFecha(p.fechaCierre, true))}` : ""}. Si lo reabrís:</p>
    <ul style="margin:0 0 12px;padding-left:20px">
      <li>Se vuelven a poder cargar, cambiar y borrar sus movimientos, certificados, avance y presupuesto.</li>
      <li>Sus costos salen de la base de costos hasta que se vuelva a cerrar.</li>
      <li>El resumen del cierre se borra: al volver a cerrarlo se calcula de nuevo.</li>
      <li>Queda registrado que lo reabriste vos y cuándo.</li>
    </ul>
    <div class="aviso" style="margin:0">${ICONOS.alerta}<div>Reabrilo solo si hace falta corregir algo. Después, cerralo de nuevo desde «Cierre de proyecto».</div></div>
    <div class="form-pie"><button class="btn btn-peligro" id="rb-ok">Reabrir el proyecto</button><button class="btn btn-sec" data-cerrar>Cancelar</button></div>`, { ancho: 560 });
  $("#rb-ok", md).addEventListener("click", e => confirmar2(e.currentTarget, () => {
    reabrirProyecto(p, app.usuario.socio);
    cerrarModal();
    toast(`${p.nombre} reabierto. Sus costos salieron de la base hasta que se vuelva a cerrar.`);
    if (alListo) alListo();
  }, "Tocá otra vez para reabrir"));
}
