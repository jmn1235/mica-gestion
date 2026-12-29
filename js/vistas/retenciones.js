/* =========================================================
   Libro de retenciones y percepciones (desde la v22).
   Muestra lo del nivel elegido arriba («Viendo»): un proyecto, MICA
   (obras y Estructura) o Magna (todo; Río Colorado solo lo ve el
   administrador). El estado lo calcula la app en js/retenciones.js.
   ========================================================= */
import { S, guardar, mandarAPapelera } from "../db.js";
import { app, fijarCtx } from "../contexto.js";
import * as M from "../modelo.js";
import * as PER from "../permisos.js";
import * as R from "../retenciones.js";
import { cobroDe } from "../banco.js";
import { hayDatos } from "../rioColorado.js";
import { datosFiscales } from "../contadora.js";
import { cotizacionMEP } from "../mep.js";
import { nuevoLibro, guardarLibro, hojaTabla } from "../excel.js";
import { lineaHtml, leerLinea, verLinea, limpiarLinea } from "./cobro.js";
import { $, $$, esc, num, fmtARS, fmtFecha, fmtMiles, parseMonto, hoyISO, mesLabel, toast, modal, cerrarModal, confirmar2, cabecera, ICONOS } from "../ui.js";

const filtro = { ctx: "", texto: "", desde: "", hasta: "", imp: "", origen: "", tipo: "", estado: "" };
const a = v => num(v, fmtARS);
const f2 = v => fmtARS(v, 2);
const kpi = (rot, val, sub = "") => `<div class="kpi"><div class="kpi-rot">${rot}</div><div class="kpi-val">${val}</div>${sub ? `<div class="kpi-sub">${sub}</div>` : ""}</div>`;
export const conRC = () => PER.esAdmin() && hayDatos();
const CLASE_EST = { descontada: "tag-ok", parte: "tag-alerta", favor: "tag-alerta", resta: "tag-borde", aparte: "tag-borde" };

export function render(el) {
  const ctx = app.ctx, clave = ctx.tipo + ":" + (ctx.id || "");
  if (filtro.ctx !== clave) Object.assign(filtro, { ctx: clave, origen: "", desde: "", hasta: "" });
  const filas = R.conEstado(R.delNivel(R.todas(conRC()), ctx), conRC());
  const p = ctx.tipo === "proyecto" ? M.proyecto(ctx.id) : null;
  const nivel = p ? p.nombre : ctx.tipo === "mica" ? "MICA: las obras y Estructura" : `Magna: todo${conRC() ? ", con Río Colorado" : ""}`;
  const faltan = filas.filter(f => f.faltaCert && !f.cerrado);
  const origenes = Array.from(new Set(filas.map(f => f.origen)));
  const opt = (v, t, s) => `<option value="${esc(v)}"${v === s ? " selected" : ""}>${esc(t)}</option>`;
  let h = cabecera("Impuestos", "Retenciones y percepciones", `${esc(nivel)}. Son pagos a cuenta: no son un gasto ni bajan el resultado.`,
    `${PER.esAdmin() ? `<button class="btn btn-pri" id="rt-suelta">${ICONOS.cargar}Retención del banco</button>` : ""}<button class="btn btn-sec" id="rt-excel">${ICONOS.descargar}Excel</button>`);
  if (faltan.length) h += `<div class="aviso">${ICONOS.alerta}<div><b>${faltan.length === 1 ? "Falta el certificado de una retención" : `Faltan los certificados de ${faltan.length} retenciones`}.</b> Pedíselo${faltan.length === 1 ? "" : "s"} al cliente: la contadora los necesita. <button type="button" class="btn-texto" id="rt-faltan" style="padding:0">Ver cuáles</button></div></div>`;
  h += `<div class="filtros filtros-ret">
    <div class="buscar">${ICONOS.buscar}<input class="input" id="rt-texto" type="search" placeholder="Buscar quién retuvo, CUIT, certificado, factura…" aria-label="Buscar" value="${esc(filtro.texto)}"></div>
    <label class="rt-mes">Desde <input class="input" type="month" id="rt-desde" value="${esc(filtro.desde)}"></label>
    <label class="rt-mes">Hasta <input class="input" type="month" id="rt-hasta" value="${esc(filtro.hasta)}"></label>
    <select id="rt-imp" aria-label="Impuesto">${opt("", "Todos los impuestos", filtro.imp)}${R.IMPUESTOS.map(x => opt(x.id, x.nombre, filtro.imp)).join("")}</select>
    ${ctx.tipo !== "proyecto" ? `<select id="rt-origen" aria-label="Origen">${opt("", "Todos los orígenes", filtro.origen)}${origenes.map(o => opt(o, R.nombreOrigen(o), filtro.origen)).join("")}</select>` : ""}
    <select id="rt-tipo" aria-label="Tipo">${opt("", "Retenciones y percepciones", filtro.tipo)}${opt("retencion", "Retenciones de clientes", filtro.tipo)}${opt("percepcion", "Percepciones de compras", filtro.tipo)}${opt("suelta", "Retenciones del banco", filtro.tipo)}</select>
    <select id="rt-estado" aria-label="Estado">${opt("", "Todos los estados", filtro.estado)}${opt("descontada", "Ya descontadas", filtro.estado)}${opt("afavor", "Con algo a favor", filtro.estado)}${opt("sincert", "Sin certificado", filtro.estado)}</select>
  </div><div id="rt-lista"></div>`;
  el.innerHTML = h;

  const visibles = () => {
    const t = filtro.texto.trim().toLowerCase(), td = t.replace(/\D/g, "");
    return filas.filter(f => (!filtro.desde || f.mes >= filtro.desde) && (!filtro.hasta || f.mes <= filtro.hasta) && (!filtro.imp || f.imp === filtro.imp) && (!filtro.origen || f.origen === filtro.origen) && (!filtro.tipo || f.tipo === filtro.tipo)
      && (!filtro.estado || (filtro.estado === "afavor" ? ["favor", "parte"].includes(f.estado) : filtro.estado === "sincert" ? f.faltaCert : f.estado === filtro.estado))
      && (!t || [f.agente, f.cuit, f.certificado, f.documento, f.ordenPago, f.jurisdiccion, f.origenNombre].join(" ").toLowerCase().includes(t) || (td.length > 5 && f.cuit.replace(/\D/g, "").includes(td))));
  };
  const pintar = () => {
    const ls = visibles(), sum = (x, k = "importe") => x.reduce((s, f) => s + f[k], 0);
    const de = id => ls.filter(f => f.imp === id);
    const tarjeta = (id, nombre) => { const x = de(id), q = sum(x, "queda"); return kpi(nombre, a(sum(x)), x.length ? (q > 0.5 ? `Queda a favor ${fmtARS(q)}` : "Todo descontado") : "Sin movimientos"); };
    const cont = $("#rt-lista", el);
    cont.innerHTML = `<div class="grid-kpi">${tarjeta("iva", "IVA")}${tarjeta("iibb", "Ingresos Brutos")}${tarjeta("gan", "Ganancias")}${kpi("SUSS y otras", a(sum(ls.filter(f => f.estado === "aparte"))), "No se descuentan de ningún impuesto")}</div>
      <section class="panel" style="margin-top:16px">${ls.length ? `<div class="tabla-env"><table class="tabla tabla-compacta tabla-ret"><thead><tr><th class="ocultar-movil">Fecha</th><th>Impuesto</th><th>Quién retuvo o cobró</th><th class="ocultar-movil">Certificado o factura</th>${ctx.tipo !== "proyecto" ? `<th class="ocultar-movil">Origen</th>` : ""}<th class="n">Importe</th><th class="ocultar-movil">Estado</th></tr></thead><tbody>
      ${ls.slice().reverse().map(f => `<tr class="clic" data-k="${esc(f.key)}" tabindex="0"><td class="ocultar-movil">${fmtFecha(f.fechaMov)}</td>
        <td><b>${esc(f.imp === "suss" ? "SUSS" : R.nombreImp(f.imp))}</b><small class="mute" style="display:block"><span class="solo-movil">${fmtFecha(f.fechaMov)} · </span>${esc(R.TIPOS[f.tipo])}${f.jurisdiccion ? " · " + esc(f.jurisdiccion) : ""}</small></td>
        <td>${esc(f.agente || "—")}<small class="solo-movil" style="display:block">${etiqueta(f)}</small></td>
        <td class="ocultar-movil">${f.tipo === "retencion" ? (f.certificado ? "Cert. " + esc(f.certificado) : `<span class="tag tag-alerta">Certificado a completar</span>`) : esc(f.certificado || f.documento || "—")}${f.tipo === "retencion" && f.documento ? `<small class="mute" style="display:block">Factura ${esc(f.documento)}</small>` : ""}</td>
        ${ctx.tipo !== "proyecto" ? `<td class="ocultar-movil">${esc(f.origenNombre)}</td>` : ""}<td class="n">${a(f.importe)}</td><td class="ocultar-movil">${etiqueta(f)}${f.usadoEn ? `<small class="mute" style="display:block">${esc(f.usadoEn)}</small>` : ""}</td></tr>`).join("")}
      <tr class="total"><td class="ocultar-movil">Total</td><td><span class="solo-movil">Total</span></td><td></td><td class="ocultar-movil"></td>${ctx.tipo !== "proyecto" ? `<td class="ocultar-movil"></td>` : ""}<td class="n">${a(sum(ls))}</td><td class="ocultar-movil"></td></tr>
      </tbody></table></div>` : `<div class="vacio"><b>${filas.length ? "Nada coincide con el filtro" : "Todavía no hay retenciones ni percepciones"}</b>${filas.length ? "Probá con otro período o borrá la búsqueda." : "Las retenciones se cargan en cada cobro y las percepciones, en cada compra."}</div>`}
      <p class="panel-sub" style="margin-top:12px">El estado lo calcula la app: cada retención se descuenta de su propio impuesto en Magna, empezando por la más vieja, y lo que sobra pasa al período siguiente. Es una estimación: la declaración la hace la contadora.</p></section>`;
    $$("tr[data-k]", cont).forEach(tr => { const ab = () => detalle(filas.find(f => f.key === tr.dataset.k)); tr.addEventListener("click", ab); tr.addEventListener("keydown", e => { if (e.key === "Enter") ab(); }); });
  };
  [["texto", "input"], ["desde"], ["hasta"], ["imp"], ["origen"], ["tipo"], ["estado"]].forEach(([k, ev]) => { const i = $("#rt-" + k, el); if (i) i.addEventListener(ev || "change", () => { filtro[k] = i.value; pintar(); }); });
  const bf = $("#rt-faltan", el);
  if (bf) bf.addEventListener("click", () => { filtro.estado = "sincert"; $("#rt-estado", el).value = "sincert"; pintar(); });
  const bs = $("#rt-suelta", el);
  if (bs) bs.addEventListener("click", () => modalSuelta(null));
  $("#rt-excel", el).addEventListener("click", async e => {
    const b = e.currentTarget; b.disabled = true;
    try { await exportar(visibles(), nivel); toast("Libro descargado"); } catch (err) { toast("No se pudo armar el Excel: " + err.message, "error"); } finally { b.disabled = false; }
  });
  pintar();
}
const etiqueta = f => `<span class="tag ${CLASE_EST[f.estado]}">${esc(R.ESTADOS[f.estado])}</span>`;

/* ---------- detalle de una fila ---------- */
function detalle(f) {
  if (!f) return;
  const m = S.movimientos.find(x => x.id === f.mov);
  const dl = [["Tipo", R.TIPOS[f.tipo]], ["Importe", f2(f.importe)], ["Quién retuvo o cobró", f.agente], ["CUIT", f.cuit], ["N° de certificado", f.certificado || (f.faltaCert ? "A completar" : "")], ["Fecha del certificado", f.certificado ? fmtFecha(f.fecha) : ""], ["Provincia", f.jurisdiccion], ["Régimen", f.regimen],
    ["Base de cálculo", f.base ? f2(f.base) : ""], ["Alícuota", f.alicuota ? String(f.alicuota).replace(".", ",") + " %" : ""], [f.tipo === "suelta" ? "Documento" : "Factura", f.documento], ["Orden de pago", f.ordenPago], ["Transferencia", f.transferencia], ["Origen", f.origenNombre],
    ["Estado", R.ESTADOS[f.estado] + (f.usadoEn ? ` (${f.usadoEn})` : "")], ["Queda a favor", ["parte", "favor"].includes(f.estado) ? f2(f.queda) : ""]].filter(x => x[1]);
  const delCobro = !!f.cobroVinculado, suelta = f.tipo === "suelta" && !delCobro, admin = PER.esAdmin();
  const md = modal(`${f.imp === "suss" ? "SUSS" : R.nombreImp(f.imp)} · ${fmtFecha(f.fechaMov)}`, `<dl class="ret-dl">${dl.map(([t, x]) => `<dt>${esc(t)}</dt><dd>${esc(x)}</dd>`).join("")}</dl>
    ${f.faltaCert && f.cerrado ? `<p class="hint">El proyecto está cerrado: para completar el certificado hay que reabrirlo.</p>` : ""}${f.origen === "RC" ? `<p class="hint">Se lee de la app de Río Colorado: se corrige allá.</p>` : ""}
    <div class="form-pie">${m && suelta && admin ? `<button class="btn btn-pri" id="rd-ed">Editar</button><button class="btn btn-peligro" id="rd-x">${ICONOS.borrar}Borrar</button>` : m && !suelta ? `<button class="btn btn-pri" id="rd-ir">${f.tipo === "percepcion" ? "Abrir la compra" : "Abrir el cobro"}</button>` : ""}<button class="btn btn-sec" data-cerrar>Cerrar</button></div>`, { ancho: 520 });
  const on = (id, fn) => { const b = $(id, md); if (b) b.addEventListener("click", fn); };
  on("#rd-ed", () => modalSuelta(m));
  on("#rd-x", e => confirmar2(e.currentTarget, () => { mandarAPapelera("movimientos", m, app.usuario.socio); cerrarModal(); toast("Retención enviada a la papelera"); }));
  on("#rd-ir", () => {
    cerrarModal();
    const cv = delCobro ? cobroDe(m) : null, cert = cv ? cv.certificado : f.certMov;
    if (cert) { const c = S.certificados.find(x => x.id === cert); if (c) { fijarCtx({ tipo: "proyecto", id: c.proyecto }); $$(".sel-ctx").forEach(x => { x.value = "p:" + c.proyecto; }); return app.ir("certificados/" + encodeURIComponent(c.id)); } }
    app.ir("cargar/" + encodeURIComponent(m.id));
  });
}

/* ---------- retención que descuenta el banco, sin cobro ni compra ---------- */
export function modalSuelta(m0) {
  const l = R.nuevaLinea(m0 ? Object.assign({}, m0.retenciones[0]) : { imp: "iibb", jurisdiccion: "Catamarca" });
  l.importeManual = !!m0;
  const md = modal(m0 ? "Editar retención del banco" : "Retención del banco", `<form class="form" id="frs" novalidate>
    <p class="mute" style="margin:0">Para lo que el banco descuenta solo a cuenta de un impuesto, sin un cobro ni una compra. Lo que descuenta por un cobro se carga en ese cobro. Sale de Magna · Reserva fiscal y no cuenta como gasto. <b>El impuesto al cheque no va acá:</b> el de un cobro va en el cobro; el resto se carga como gasto de la Reserva fiscal, con la categoría «Impuesto al cheque».</p>
    <div class="fila fila-movil-2">
      <div class="campo"><label for="rs-fecha">Fecha del descuento</label><input id="rs-fecha" type="date" value="${esc(m0 ? m0.fecha : hoyISO())}"></div>
      <div class="campo"><label for="rs-origen">De quién es</label><select id="rs-origen"><option value="MAGNA">Magna</option><option value="ESTRUCTURA"${m0 && m0.origenRet === "ESTRUCTURA" ? " selected" : ""}>MICA · Estructura</option></select></div>
      <div class="campo"><label for="rs-mep">Dólar MEP del día</label><input id="rs-mep" inputmode="decimal" value="${m0 ? fmtMiles(m0.cotizacion) : ""}"><div class="hint" id="rs-hint"></div></div>
    </div>
    ${lineaHtml(l, { quitar: false, abierta: true })}
    <div class="campo"><label for="rs-notas">Notas <span class="opc">(opcional)</span></label><input id="rs-notas" value="${esc(m0 ? m0.notas || "" : "")}"></div>
    <div class="form-pie"><button class="btn btn-pri" type="submit">Guardar</button><button class="btn btn-sec" type="button" data-cerrar>Cancelar</button></div></form>`, { ancho: 720 });
  const q = id => $("#rs-" + id, md), caja = $(".ret-linea", md);
  verLinea(caja, l);
  $('[data-k="certificado"]', caja).placeholder = "Si tiene";
  let mepManual = !!m0, fuente = m0 ? m0.cotizacionFuente : "";
  const buscar = async () => { if (mepManual) return; const r = await cotizacionMEP(q("fecha").value); if (!md.isConnected || mepManual) return; if (r) { q("mep").value = fmtMiles(r.valor); fuente = r.aproximada ? "aprox" : "api"; } q("hint").textContent = r ? (r.aproximada ? "Sin dato para esa fecha: se usó la de hoy." : "MEP venta de esa fecha.") : "No se pudo consultar. Cargalo a mano."; };
  buscar();
  q("fecha").addEventListener("change", buscar);
  md.addEventListener("input", e => { if (e.target.id === "rs-mep") { mepManual = true; fuente = "manual"; } if (e.target.dataset.k) leerLinea(caja, l, e.target.dataset.k); });
  $("#frs", md).addEventListener("submit", e => {
    e.preventDefault();
    const mep = parseMonto(q("mep").value) || 0;
    if (!q("fecha").value) return toast("Falta la fecha.", "error");
    if (!(l.importe > 0)) return toast("Cargá el importe en pesos.", "error");
    if (!(mep > 0)) return toast("Falta el dólar MEP del día para congelar el valor.", "error");
    const linea = limpiarLinea(l);
    if (!m0) linea.fecha = q("fecha").value;
    const d = R.movimientoSuelta(m0, { fecha: q("fecha").value, cotizacion: mep, cotizacionFuente: fuente || "manual", origenRet: q("origen").value, linea, notas: q("notas").value.trim() });
    if (!m0) { d.creadoPor = app.usuario.socio; d.creadoEl = new Date().toISOString(); } else d.modificadoPor = app.usuario.socio;
    if (!guardar("movimientos", d)) return;
    cerrarModal(); toast(`Retención guardada · ${fmtARS(d.montoARS)}`);
  });
}

/* ---------- Excel ---------- */
async function exportar(ls, nivel) {
  const wb = await nuevoLibro(), fis = datosFiscales();
  const per = `${filtro.desde ? "desde " + mesLabel(filtro.desde).toLowerCase() : "desde el comienzo"} ${filtro.hasta ? "hasta " + mesLabel(filtro.hasta).toLowerCase() : "hasta hoy"}`;
  const sub = `${nivel} · ${per} · en pesos · generado el ${fmtFecha(hoyISO())}`;
  hojaTabla(wb, "Retenciones y percepciones", [
    { t: "Fecha", k: "fechaMov", f: "fecha", w: 11 }, { t: "Tipo", k: "tipoTxt", f: "texto", w: 17 }, { t: "Impuesto", k: "impTxt", f: "texto", w: 18 }, { t: "Provincia", k: "jurisdiccion", f: "texto", w: 13 }, { t: "Régimen", k: "regimen", f: "texto", w: 14 },
    { t: "Agente", k: "agente", f: "texto", w: 28 }, { t: "CUIT", k: "cuit", f: "texto", w: 15 }, { t: "N° de certificado", k: "certificado", f: "texto", w: 14 }, { t: "Fecha del certificado", k: "fechaCert", f: "fecha", w: 12 },
    { t: "Base de cálculo", k: "base", f: "ars", w: 16 }, { t: "Alícuota", k: "alicuota", f: "pct", w: 9 }, { t: "Importe", k: "importe", f: "ars", w: 16, total: true }, { t: "Factura o documento", k: "documento", f: "texto", w: 18 }, { t: "Orden de pago", k: "ordenPago", f: "texto", w: 12 }, { t: "Transferencia", k: "transferencia", f: "texto", w: 14 },
    { t: "Origen", k: "origenNombre", f: "texto", w: 22 }, { t: "Estado", k: "estadoTxt", f: "texto", w: 18 }, { t: "Se descontó en", k: "usadoEn", f: "texto", w: 28 }, { t: "Queda a favor", k: "aFavor", f: "ars", w: 15, total: true }
  ], ls.map(f => Object.assign({}, f, { tipoTxt: R.TIPOS[f.tipo], impTxt: R.nombreImp(f.imp), certificado: f.certificado || (f.faltaCert ? "A completar" : ""), fechaCert: f.certificado ? f.fecha : "", estadoTxt: R.ESTADOS[f.estado], aFavor: ["favor", "parte"].includes(f.estado) ? f.queda : 0 })),
  { titulo: `${fis.razonSocial} · Retenciones y percepciones`, subtitulo: sub, totales: true, congelarCol: 3, notas: ["Son pagos a cuenta de impuestos de Magna: no son un gasto. El estado es una estimación de la app; la declaración la hace la contadora."] });
  const g = {};
  ls.forEach(f => { const k = f.imp + "|" + f.origen, x = (g[k] = g[k] || { impTxt: R.nombreImp(f.imp), origen: f.origenNombre, ret: 0, perc: 0, total: 0, favor: 0 }); x[f.tipo === "percepcion" ? "perc" : "ret"] += f.importe; x.total += f.importe; if (["favor", "parte"].includes(f.estado)) x.favor += f.queda; });
  hojaTabla(wb, "Por impuesto y origen", [{ t: "Impuesto", k: "impTxt", f: "texto", w: 24 }, { t: "Origen", k: "origen", f: "texto", w: 28 }, { t: "Retenciones", k: "ret", f: "ars", w: 16, total: true }, { t: "Percepciones", k: "perc", f: "ars", w: 16, total: true },
    { t: "Total", k: "total", f: "ars", w: 16, total: true, formula: (r, c, col) => `${col("ret")}${r}+${col("perc")}${r}` }, { t: "Queda a favor", k: "favor", f: "ars", w: 16, total: true }],
  Object.values(g).sort((x, y) => x.impTxt.localeCompare(y.impTxt)), { titulo: `${fis.razonSocial} · Por impuesto y origen`, subtitulo: sub, totales: true });
  await guardarLibro(wb, `MICA_retenciones_${hoyISO()}.xlsx`);
}
