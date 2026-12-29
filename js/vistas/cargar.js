/* =========================================================
   Cargar: alta y edición de gastos, ingresos y pases entre
   bolsillos. Todo se carga en pesos y se congela al dólar MEP
   de la fecha del movimiento.
   ========================================================= */
import { S, guardar } from "../db.js";
import { app } from "../contexto.js";
import { TITULAR_MAGNA, SOCIOS } from "../config.js";
import * as M from "../modelo.js";
import { cotizacionMEP } from "../mep.js";
import { tomarPrefill, barraIAHtml, enlazarBarraIA, recordarHabitual } from "./cargarIA.js";
import * as PER from "../permisos.js";
import * as GS from "../gastoSocio.js";
import * as NC from "../notaCredito.js";
import * as CE from "../cerrado.js";
import { cobroDe } from "../banco.js";
import { opcionesProvincia } from "../retenciones.js";
import { modalSuelta } from "./retenciones.js";
import { $, $$, esc, fmtUSD, fmtARS, fmtFecha, fmtFechaHora, fmtMiles, parseMonto, hoyISO, toast, confirmar2, cabecera, ICONOS } from "../ui.js";

let sucio = false;
/* El formulario no se redibuja solo cuando llegan datos nuevos de otro dispositivo:
   así no se pierde lo que se está escribiendo ni lo que queda para "cargar otro". */
export const fija = () => true;

// Si se cierra la pestaña con un formulario a medio cargar, el navegador pregunta antes.
window.addEventListener("beforeunload", e => { if (sucio && location.hash.startsWith("#cargar")) { e.preventDefault(); e.returnValue = ""; } });

const CLASE_INICIAL = { egreso: "gasto", ingreso: "cobro", pase: "prestamo" };
/* Tipos de comprobante de un gasto. Las notas de crédito son comprobantes A o B con notaCredito: true. */
const COMPROBANTES = [
  { k: "A", fiscal: "A", nc: false, nombre: "Factura A" },
  { k: "NA", fiscal: "A", nc: true, nombre: "Nota de crédito A" },
  { k: "B", fiscal: "B", nc: false, nombre: "B o C" },
  { k: "NB", fiscal: "B", nc: true, nombre: "Nota de crédito B o C" },
  { k: "S", fiscal: "S", nc: false, nombre: "Sueldo o tasa" },
  { k: "X", fiscal: "X", nc: false, nombre: "Sin factura" }
];

export function render(el, params) {
  sucio = false;
  const admin = PER.esAdmin();
  if (!admin && !PER.esOperativo()) {
    el.innerHTML = cabecera("", "Cargar") + `<div class="panel vacio"><b>Tu usuario es de consulta</b>Podés ver y exportar toda la información, pero no cargar ni modificar datos.<div style="margin-top:14px"><a class="btn btn-sec" href="#movimientos">Ver movimientos</a></div></div>`;
    return;
  }
  if (!admin && !PER.bolsillosPermitidos().length) {
    el.innerHTML = cabecera("", "Cargar") + `<div class="panel vacio"><b>No tenés nada habilitado para cargar</b>Pedile a Julio que te habilite un proyecto, Estructura o Magna para proponer gastos.</div>`;
    return;
  }
  // Pedido pendiente que el operativo está corrigiendo (#cargar/sol/<id>).
  const sol0 = params[0] === "sol" ? S.solicitudes.find(x => x.id === params[1] && x.estado === "pendiente" && x.autor === app.usuario.socio && x.coleccion === "movimientos") : null;
  if (params[0] === "sol" && !sol0) {
    el.innerHTML = cabecera("", "Pedido no disponible") + `<div class="panel vacio"><b>Ese pedido ya no está pendiente</b>Puede que Julio ya lo haya resuelto. Mirá el estado en «Mis cargas».<div style="margin-top:14px"><a class="btn btn-sec" href="#aprobaciones">Mis cargas</a></div></div>`;
    return;
  }
  // Julio corrige un pedido antes de aprobarlo (#cargar/revisar/<id>).
  const solR = admin && params[0] === "revisar" ? S.solicitudes.find(x => x.id === params[1] && x.estado === "pendiente" && x.coleccion === "movimientos" && x.accion !== "baja") : null;
  if (params[0] === "revisar" && !solR) {
    el.innerHTML = cabecera("", "Pedido no disponible") + `<div class="panel vacio"><b>Ese pedido ya no está pendiente</b><div style="margin-top:14px"><a class="btn btn-sec" href="#aprobaciones">Volver a aprobaciones</a></div></div>`;
    return;
  }
  // Pedido rechazado que el operativo vuelve a mandar corregido (#cargar/reenviar/<id>).
  const solX = params[0] === "reenviar" ? S.solicitudes.find(x => x.id === params[1] && x.autor === app.usuario.socio && x.coleccion === "movimientos" && x.datos) : null;
  const especial = ["nuevo", "sol", "revisar", "reenviar"].includes(params[0]);
  const editId = params[0] && !especial ? params[0] : sol0 && sol0.accion !== "alta" ? sol0.docId : solR && solR.accion !== "alta" ? solR.docId : null;
  const m0 = editId ? S.movimientos.find(x => x.id === editId) : null;
  if (editId && !m0) {
    el.innerHTML = cabecera("", "Movimiento no encontrado") + `<div class="panel vacio"><b>Ese movimiento no existe</b>Puede que lo hayan borrado: revisá la papelera en Ajustes → Datos.<div style="margin-top:14px"><a class="btn btn-sec" href="#movimientos">Volver a movimientos</a></div></div>`;
    return;
  }
  if (m0 && m0.certificado) {
    const c = S.certificados.find(x => x.id === m0.certificado);
    el.innerHTML = cabecera("", "Cobro de un certificado", `${esc(m0.concepto || "")} · ${fmtFecha(m0.fecha, true)}`) + `<div class="panel" style="max-width:640px">
      <p style="margin-top:0">Este ingreso está vinculado ${c ? `a <b>${esc(c.tipo === "certificado" ? "el certificado N° " + c.numero : c.tipo === "anticipo" ? "la factura de anticipo" : "la devolución del fondo de reparo")}</b>` : "a un certificado que ya no existe"}. Se edita desde Certificados y cobranza, así las retenciones y el saldo de la factura quedan bien.</p>
      <div class="form-pie">${c ? `<button class="btn btn-pri" id="ir-cert">Abrir el certificado</button>` : ""}<a class="btn btn-sec" href="#movimientos">Volver</a></div></div>`;
    const b = $("#ir-cert", el);
    if (b) b.addEventListener("click", () => {
      app.ctx = { tipo: "proyecto", id: c.proyecto }; try { localStorage.setItem("mica_ctx", "p:" + c.proyecto); } catch (e) { /* nada */ }
      $$(".sel-ctx").forEach(s => { s.value = "p:" + c.proyecto; });
      app.ir("certificados/" + encodeURIComponent(c.id));
    });
    return;
  }
  if (m0 && m0.cobroVinculado) {
    const co = cobroDe(m0);
    el.innerHTML = cabecera("", "Descuento del banco por un cobro", fmtFecha(m0.fecha, true)) + `<div class="panel" style="max-width:640px">
      <p style="margin-top:0"><b>${esc(m0.concepto || "")}</b> · ${esc(fmtARS(m0.montoARS, 2))}. La app lo registró con el cobro: se corrige o se borra desde ahí.</p>
      <div class="form-pie">${co ? `<a class="btn btn-pri" href="#cargar/${encodeURIComponent(co.id)}">Ir al cobro</a>` : ""}<a class="btn btn-sec" href="#movimientos">Volver</a></div></div>`;
    return;
  }
  if (m0 && m0.clase === "retsuelta") {
    el.innerHTML = cabecera("", "Retención del banco", `${esc(m0.concepto || "")} · ${fmtFecha(m0.fecha, true)}`) + `<div class="panel" style="max-width:640px">
      <p style="margin-top:0">El banco descontó <b>${esc(fmtARS(m0.montoARS, 2))}</b> a cuenta de un impuesto. No es un gasto: baja lo que Magna tiene que pagar.</p>
      <div class="form-pie">${admin ? `<button class="btn btn-pri" id="ret-ed">Editar</button>` : ""}<a class="btn btn-sec" href="#retenciones">Ver el libro de retenciones</a><a class="btn btn-sec" href="#movimientos">Volver</a></div></div>`;
    const b = $("#ret-ed", el);
    if (b) b.addEventListener("click", () => modalSuelta(m0));
    return;
  }
  if (m0 && m0.operacion) {
    const n = S.movimientos.filter(x => x.operacion === m0.operacion).length;
    el.innerHTML = cabecera("", "Devolución de préstamos", `${esc(M.socioNombre(m0.socio))} · ${fmtFecha(m0.fecha, true)}`) + `<div class="panel" style="max-width:640px">
      <p style="margin-top:0">Esta devolución se registró desde la ficha de ${esc(M.socioNombre(m0.socio))}${n > 1 ? `, junto con otras ${n - 1} del mismo pago` : ""}, y dice qué préstamos cancela. Para corregirla, anulala desde la ficha y cargala de nuevo.</p>
      <div class="form-pie"><a class="btn btn-pri" href="#socio/${encodeURIComponent(m0.socio)}">Abrir la ficha</a><a class="btn btn-sec" href="#movimientos">Volver</a></div></div>`;
    return;
  }
  if (m0 && m0.gastoVinculado) {
    const g = GS.gastoDe(m0);
    el.innerHTML = cabecera("", "Préstamo por un gasto pagado por un socio", `${esc(M.socioNombre(m0.socio))} · ${fmtFecha(m0.fecha, true)}`) + `<div class="panel" style="max-width:640px">
      <p style="margin-top:0">${m0.rebaja ? `Esta rebaja de lo que se le debe a <b>${esc(M.socioNombre(m0.socio))}</b>, por <b>${esc(fmtARS(m0.montoARS))}</b>, la generó la app ${g ? `con la nota de crédito <b>${esc(M.tituloMov(g))}</b>` : "con una nota de crédito que ya no existe"}. Se edita o se borra desde la nota de crédito.` : `Este préstamo de <b>${esc(M.socioNombre(m0.socio))}</b> por <b>${esc(fmtARS(m0.montoARS))}</b> lo generó la app ${g ? `con el gasto <b>${esc(M.tituloMov(g))}</b>` : "con un gasto que ya no existe"}. Se edita o se borra desde el gasto, así los dos quedan iguales.`}</p>
      <p class="mute">Tasa: ${m0.tasa ? esc(String(m0.tasa).replace(".", ",")) + "% anual en dólares" : "sin interés"}.</p>
      <div class="form-pie">${g ? `<a class="btn btn-pri" href="#cargar/${encodeURIComponent(g.id)}">Abrir el gasto</a>` : ""}<a class="btn btn-sec" href="#movimientos">Volver</a></div></div>`;
    return;
  }
  // Movimiento (o pedido) de un proyecto cerrado: solo se mira.
  const pCerrado = m0 ? CE.cerradoQueToca("movimientos", m0) : (sol0 || solR) ? CE.cerradoQueToca("movimientos", (sol0 || solR).datos) : null;
  if (pCerrado) {
    const mm = m0 || (sol0 || solR).datos || {};
    el.innerHTML = cabecera("", "Movimiento", mm.fecha ? `${esc(M.TIPOS[mm.tipo] || "")} del ${fmtFecha(mm.fecha, true)}` : "") + `<div class="panel" style="max-width:640px">
      <p style="margin-top:0"><b>${esc(M.tituloMov(mm))}</b> · ${esc(fmtARS(mm.montoARS))} · ${esc(M.nombreBolsillo(mm.bolsillo))}</p>
      <div class="aviso" style="margin:0">${ICONOS.candado || ICONOS.alerta}<div>${esc(CE.mensaje(pCerrado))}</div></div>
      <div class="form-pie"><a class="btn btn-sec" href="#movimientos">Volver</a></div></div>`;
    return;
  }
  if (m0 && !admin && !PER.puedeProponerMov(m0)) {
    el.innerHTML = cabecera("", "Movimiento", `${esc(M.TIPOS[m0.tipo])} del ${fmtFecha(m0.fecha, true)}`) + `<div class="panel" style="max-width:640px">
      <p style="margin-top:0"><b>${esc(M.tituloMov(m0))}</b> · ${esc(fmtARS(m0.montoARS))} · ${esc(M.nombreBolsillo(m0.bolsillo))}</p>
      <p class="mute">Este movimiento lo modifica Julio. Como operativo podés proponer cambios en los gastos de los proyectos que tenés asignados.</p>
      <div class="form-pie"><a class="btn btn-sec" href="#movimientos">Volver</a></div></div>`;
    return;
  }
  // Si el operativo ya pidió un cambio sobre este movimiento, se sigue desde su pedido.
  const solPrev = solR || sol0 || (m0 && !admin ? PER.pendienteDe("movimientos", m0.id) : null);
  const ctx = app.ctx;
  const proyCtx = ctx.tipo === "proyecto" ? ctx.id : (M.proyectosOrdenados().find(p => p.estado === "activo") || M.proyectosOrdenados()[0] || {}).id || "";
  const permitidos = admin ? null : PER.bolsillosPermitidos();
  const bolCtx = ctx.tipo === "proyecto" ? ctx.id : ctx.tipo === "mica" ? "ESTRUCTURA" : "MAGNA";
  const bolDefecto = !admin ? (permitidos.includes(bolCtx) ? bolCtx : permitidos[0]) : bolCtx;
  // Datos propuestos por la IA (factura leída o gasto escrito), para revisar antes de guardar.
  const pre = solX ? Object.assign({}, solX.datos, { fecha: solX.datos.fecha }) : !m0 && !sol0 && !solR ? tomarPrefill() : null;
  const tipo0 = !admin ? "egreso" : m0 ? m0.tipo : pre ? pre.tipo : (["egreso", "ingreso", "pase"].includes(params[1]) ? params[1] : "egreso");
  const st = solPrev ? Object.assign({}, m0 || {}, solPrev.datos) : m0 ? Object.assign({}, m0) : Object.assign({
    tipo: tipo0, clase: !admin ? "gasto" : params[2] || CLASE_INICIAL[tipo0], fecha: hoyISO(), bolsillo: bolDefecto, destino: "",
    cuenta: (S.cuentas[0] || {}).id || "c_magna", fiscal: "A", alicuota: 21, recuperable: bolDefecto === "MAGNA"
  }, pre || {});
  // Parámetro extra en la dirección: un monto en pesos (#cargar/nuevo/pase/reserva/150000) o un bolsillo (#cargar/nuevo/egreso/gasto/RESERVA).
  let bolFijo = false;
  if (!admin) { st.tipo = "egreso"; st.clase = "gasto"; if (!permitidos.includes(st.bolsillo)) st.bolsillo = bolDefecto; }
  if (!m0 && admin && params[3]) {
    if (/^\d+(\.\d+)?$/.test(params[3])) st.montoARS = Number(params[3]);
    else if (M.bolsillos().some(b => b.id === params[3])) { st.bolsillo = params[3]; st.recuperable = params[3] === "MAGNA"; bolFijo = true; }
  }

  const editando = !!(m0 || sol0 || solR);
  const titulo = solR ? `Corregir y aprobar el pedido de ${esc(PER.socioNombre(solR.autor))}` : !admin ? (m0 ? "Proponer cambio en un gasto" : sol0 ? "Corregir pedido" : "Cargar gasto para aprobación") : m0 ? "Editar movimiento" : "Cargar movimiento";
  const sub = m0 ? `${esc(M.TIPOS[m0.tipo])} del ${fmtFecha(m0.fecha, true)}` : `Se guarda en pesos y en dólares MEP de la fecha. Estás en <b>${esc(ctx.tipo === "proyecto" ? (M.proyecto(ctx.id) || {}).nombre : ctx.tipo === "mica" ? "MICA" : "Magna")}</b>.`;
  // Arriba está elegido un proyecto cerrado: no se le puede cargar nada; el destino arranca vacío.
  const ctxCerrado = !editando && ctx.tipo === "proyecto" && CE.esCerrado(ctx.id) ? M.proyecto(ctx.id) : null;
  if (ctxCerrado && !bolFijo && st.bolsillo === ctxCerrado.id) st.bolsillo = "";
  const avisoCerrado = ctxCerrado ? `<div class="aviso" style="max-width:920px">${ICONOS.alerta}<div><b>${esc(ctxCerrado.nombre)} está cerrado:</b> no se le pueden cargar movimientos. Elegí otro destino en «Asignar costo a», o reabrilo desde Ajustes → Proyectos.</div></div>` : "";
  const multiCuenta = S.cuentas.length > 1;

  const avisoOperativo = admin ? "" : `<div class="aviso aviso-info" style="max-width:920px">${ICONOS.alerta}<div><b>${solPrev ? "Estás corrigiendo un pedido pendiente." : "Queda pendiente de aprobación."}</b> ${m0 ? "El cambio no se aplica hasta que Julio lo apruebe." : "El gasto no cuenta en los números hasta que Julio lo apruebe."} Podés seguir el estado en <a href="#aprobaciones">Mis cargas</a>.</div></div>`;
  const avisoRevision = solR ? `<div class="aviso aviso-info" style="max-width:920px">${ICONOS.alerta}<div>Corregí lo que haga falta y tocá <b>Aprobar con correcciones</b>. Queda registrado que lo cargó ${esc(PER.socioNombre(solR.autor))} y que lo aprobaste vos.</div></div>` : "";
  const otrasPartes = m0 && m0.reparto ? S.movimientos.filter(x => x.reparto && x.reparto.id === m0.reparto.id && x.id !== m0.id) : [];
  const avisoReparto = m0 && m0.reparto ? `<div class="aviso aviso-info" style="max-width:920px">${ICONOS.alerta}<div><b>Este gasto es la parte ${m0.reparto.parte} de ${m0.reparto.de} de un reparto</b> (${esc(String(m0.reparto.pct).replace(".", ","))}%). Las otras partes: ${otrasPartes.map(x => `${esc(M.nombreBolsillo(x.bolsillo))} ${esc(fmtARS(x.montoARS))}`).join(", ") || "ya no están"}. Lo que cambies acá vale solo para esta parte.</div></div>` : "";
  el.innerHTML = cabecera("", titulo, pre && !solX ? `${sub} <span class="tag tag-alerta">Propuesto por la IA: revisalo</span>` : sub) + avisoCerrado + avisoRevision + avisoOperativo + avisoReparto + (editando ? "" : barraIAHtml()) + `
  <form class="panel form" id="f" novalidate style="max-width:920px">
    <div class="seg seg-tipo" role="radiogroup" aria-label="Tipo de movimiento"${admin ? "" : " hidden"}>
      <button type="button" role="radio" data-tipo="egreso">Gasto</button>
      <button type="button" role="radio" data-tipo="ingreso">Ingreso</button>
      <button type="button" role="radio" data-tipo="pase">Pase<span class="ocultar-movil"> entre bolsillos</span></button>
    </div>

    <div class="fila fila-movil-2">
      <div class="campo"><label for="f-fecha">Fecha</label><input type="date" id="f-fecha" required></div>
      <div class="campo"><label for="f-clase" id="l-clase">Tipo</label><select id="f-clase"></select></div>
      <div class="campo" id="c-bolsillo"><label for="f-bolsillo" id="l-bolsillo">Bolsillo</label><select id="f-bolsillo"></select>
        <button type="button" class="btn-texto" id="f-repartir" data-ver="repartible">Repartir entre varios destinos</button></div>
      <div class="campo" data-ver="pase"><label for="f-destino">Va a</label><select id="f-destino"></select></div>
      <div class="campo"${multiCuenta ? "" : " hidden"}><label for="f-cuenta">Cuenta</label><select id="f-cuenta">${S.cuentas.map(c => `<option value="${esc(c.id)}">${esc(c.nombre)}</option>`).join("")}</select></div>
    </div>

    <div class="fila fila-movil-2">
      <div class="campo"><label for="f-monto" id="l-monto">Monto en pesos</label><input id="f-monto" class="monto" inputmode="decimal" autocomplete="off" placeholder="0"><div class="hint" id="f-monto-hint"></div></div>
      <div class="campo"><label for="f-cot">Dólar MEP del día</label>
        <div class="con-boton"><input id="f-cot" inputmode="decimal" autocomplete="off"><button type="button" class="btn btn-sec" id="f-buscar" title="Volver a buscar la cotización de la fecha" aria-label="Buscar cotización">${ICONOS.restaurar}</button></div>
        <div class="hint" id="f-cot-hint"></div></div>
      <div class="campo campo-ancho-movil"><span class="rotulo">Equivale a</span><div class="equiv" id="f-equiv"><b>—</b><span></span></div></div>
    </div>

    <div class="aviso aviso-info" id="hint-cert" hidden style="margin:0">${ICONOS.alerta}<div>Los cobros de certificados conviene registrarlos desde <a href="#certificados">Certificados y cobranza</a>: así quedan vinculados a la factura, con sus retenciones y su saldo.</div></div>
    <div class="fila" id="fila-detalle">
      <div class="campo" data-ver="gasto"><label for="f-proveedor">Proveedor</label><input id="f-proveedor" list="dl-prov" autocomplete="off" placeholder="Escribí o elegí"><datalist id="dl-prov">${S.proveedores.slice().sort((a, b) => a.nombre.localeCompare(b.nombre)).map(p => `<option value="${esc(p.nombre)}">`).join("")}</datalist></div>
      <div class="campo" data-ver="socio"><label for="f-socio">Socio</label><select id="f-socio"><option value="">Elegí el socio</option>${SOCIOS.map(s => `<option value="${s.id}">${esc(s.nombre)}</option>`).join("")}</select></div>
      <div class="campo" data-ver="tasa"><label for="f-tasa">Tasa anual en dólares <span class="opc">(%)</span></label><input id="f-tasa" inputmode="decimal" placeholder="Ej.: 8"></div>
      <div class="campo"><label for="f-concepto">Concepto</label><input id="f-concepto" autocomplete="off" placeholder="Qué es"></div>
    </div>

    <div class="reparto" data-ver="reparto">
      <div class="bloque-tit">Reparto del gasto <span class="mute" id="rp-suma" style="font-weight:400"></span></div>
      <div id="rp-lista" class="rp-lista"></div>
      <div class="rp-acc"><button type="button" class="btn btn-sec btn-chico" id="rp-add">Agregar destino</button><button type="button" class="btn btn-fant btn-chico" id="rp-uno">Volver a un solo destino</button></div>
      <p class="hint" style="margin:0">Cada parte se guarda como un gasto aparte, con el mismo comprobante. El IVA, las percepciones y los impuestos internos se reparten en el mismo porcentaje.</p>
    </div>

    <div class="fila" data-ver="impunica">
      <div class="campo"><label for="f-imp" id="l-imp">Imputación</label><select id="f-imp"></select></div>
      <div class="campo" data-ver="tipocosto"><label for="f-tipocosto">Categoría</label><select id="f-tipocosto"><option value="">Elegí la categoría</option>${M.TIPOS_COSTO.map(t => `<option value="${t}">${esc(M.nombreCategoria(t))}</option>`).join("")}</select></div>
      <div class="campo" data-ver="tipocosto"><label for="f-subcat">Subcategoría</label><select id="f-subcat"></select></div>
    </div>

    <div class="fila fila-comp" data-ver="comprobante">
      <div class="campo" data-ver="fiscal"><span class="rotulo">Comprobante</span>
        <div class="seg seg-chico seg-comp" id="f-fiscal" role="radiogroup" aria-label="Comprobante">${COMPROBANTES.map(c => `<button type="button" role="radio" data-fiscal="${c.fiscal}" data-nc="${c.nc ? 1 : ""}">${c.nombre}</button>`).join("")}</div></div>
      <div class="campo" data-ver="iva"><label for="f-alicuota">Alícuota de IVA</label><select id="f-alicuota">${M.ALICUOTAS.map(a => `<option value="${a}">${String(a).replace(".", ",")}%</option>`).join("")}<option value="varias">Varias</option></select></div>
      <div class="campo" data-ver="iva"><label for="f-iva" id="l-iva">IVA de la factura</label><input id="f-iva" inputmode="decimal" autocomplete="off"></div>
      <div class="campo"><label for="f-comprobante" id="l-comprobante">N° de comprobante <span class="opc">(opcional)</span></label><input id="f-comprobante" autocomplete="off"></div>
    </div>

    <div class="fila" data-ver="perc">
      <div class="campo"><label for="f-percIIBB">Percepción de IIBB <span class="opc">(si figura)</span></label><input id="f-percIIBB" inputmode="decimal" autocomplete="off" placeholder="0"></div>
      <div class="campo" data-ver="percIva"><label for="f-percIVA">Percepción de IVA <span class="opc">(si figura)</span></label><input id="f-percIVA" inputmode="decimal" autocomplete="off" placeholder="0"></div>
      <div class="campo"><label for="f-percGan">Percepción de Ganancias <span class="opc">(si figura)</span></label><input id="f-percGan" inputmode="decimal" autocomplete="off" placeholder="0"></div>
    </div>
    <div class="fila" data-ver="perc">
      <div class="campo"><label for="f-otrosTrib">Impuestos internos y otros tributos <span class="opc">(si figura)</span></label><input id="f-otrosTrib" inputmode="decimal" autocomplete="off" placeholder="0"><div class="hint">En el combustible: el impuesto a los combustibles. Es costo, no es IVA.</div></div>
      <div class="campo" data-ver="percIva"><label for="f-noGravado">No gravado o exento <span class="opc">(si figura)</span></label><input id="f-noGravado" inputmode="decimal" autocomplete="off" placeholder="0"></div>
      <div class="campo" data-ver="jur"><label for="f-percjur">Provincia de la percepción de IIBB <span class="opc">(opcional)</span></label><select id="f-percjur">${opcionesProvincia()}</select></div>
    </div>
    <div class="campo" data-ver="periodoimp" style="max-width:340px"><label for="f-periodoimp">Mes del impuesto que se paga <span class="opc">(opcional)</span></label><input type="month" id="f-periodoimp"><div class="hint">Si lo dejás vacío, la app toma el mes anterior al pago. En Ganancias cuenta el año: para el saldo anual, poné diciembre de ese año.</div></div>
    <div class="desglose" id="f-desglose" data-ver="desglose"></div>

    <div class="bloque-socio" data-ver="nc">
      <label class="check"><input type="checkbox" id="f-ncaplica"><span><b>Aplicar sobre una factura</b><br><span class="mute">Elegí la factura ya cargada que corrige esta nota de crédito. Se propone el mismo destino e imputación que esa factura.</span></span></label>
      <div class="campo" id="c-ncfactura"><label for="f-ncfactura">Factura</label><select id="f-ncfactura"></select><div class="hint" id="f-ncfactura-hint"></div></div>
    </div>

    <div class="bloque-socio" data-ver="pagosocio">
      <label class="check"><input type="checkbox" id="f-pagosocio"><span><b>Lo pagó un socio con su plata</b><br><span class="mute">El gasto cuenta como costo y la app registra un préstamo de ese socio al <span id="f-pago-bol">este bolsillo</span> por el mismo monto${M.tasaGastosSocios() ? `, al ${String(M.tasaGastosSocios()).replace(".", ",")}% anual en dólares` : ", sin interés"}.</span><span class="mute" id="f-pago-txt" style="display:block"></span></span></label>
      <div class="campo" id="c-pagadopor"><label for="f-pagadopor">Socio que lo pagó</label><select id="f-pagadopor"><option value="">Elegí el socio</option>${SOCIOS.map(s => `<option value="${s.id}">${esc(s.nombre)}</option>`).join("")}</select></div>
    </div>

    <div class="bloque-socio" data-ver="fueradecaja">
      <label class="check"><input type="checkbox" id="f-fueradecaja"><span><b>Lo pagó un socio con su plata, sin reintegro</b><br><span class="mute">La factura es de Magna y su IVA cuenta, pero no sale de la cuenta del banco ni queda a favor del socio. Queda registrado quién la pagó.</span></span></label>
      <div class="campo" id="c-sinreint"><label for="f-sinreint">Socio que la pagó</label><select id="f-sinreint">${SOCIOS.map(s => `<option value="${s.id}">${esc(s.nombre)}</option>`).join("")}</select></div>
    </div>

    <label class="check" data-ver="recuperable"><input type="checkbox" id="f-recuperable"><span><b>Gasto recuperable</b><br><span class="mute">Lo paga Magna por ser la razón social de MICA (contadora de la SRL, CASEMICA…). Queda a favor de Julio y se le reintegra.</span></span></label>

    <div class="campo"><label for="f-notas">Notas <span class="opc">(opcional)</span></label><textarea id="f-notas" rows="2"></textarea></div>

    <div class="form-pie">
      <button type="submit" class="btn btn-pri" id="f-guardar">Guardar</button>
      ${editando ? `<a class="btn btn-sec" href="${sol0 || solR ? "#aprobaciones" : "#movimientos"}">Cancelar</a>` : `<button type="button" class="btn btn-sec" id="f-otro">${admin ? "Guardar y cargar otro" : "Enviar y cargar otro"}</button>`}
      ${m0 && !solR ? `<button type="button" class="btn btn-peligro der" id="f-borrar">${ICONOS.borrar}${admin ? (m0.reparto ? "Borrar esta parte" : "Borrar") : "Pedir que se borre"}</button>` : ""}
      ${m0 && !solR && admin && m0.reparto ? `<button type="button" class="btn btn-peligro" id="f-borrar-rp">${ICONOS.borrar}Borrar todo el reparto</button>` : ""}
    </div>
    ${m0 ? `<p class="chico mute" style="margin:0">Cargado por ${esc(M.socioNombre(m0.creadoPor) || m0.creadoPor || "—")}${m0.creadoEl ? " el " + fmtFechaHora(m0.creadoEl) : ""}${m0.modificadoPor ? ` · última edición: ${esc(M.socioNombre(m0.modificadoPor))} el ${fmtFechaHora(m0.modificado)}` : ""}${m0.aprobadoPor ? ` · aprobado por ${esc(M.socioNombre(m0.aprobadoPor))} el ${fmtFechaHora(m0.aprobadoEl)}` : ""}</p>` : ""}
  </form>`;

  const f = $("#f", el);
  const q = id => $("#f-" + id, f);
  let tipo = st.tipo, fiscal = st.fiscal || "A", nc = !!st.notaCredito && ["A", "B"].includes(st.fiscal || "A");
  // En una nota de crédito los importes se ven y se guardan en negativo; se calcula con su valor absoluto.
  const sg = v => (nc ? -Math.abs(v) : v);
  const leer = id => { const v = parseMonto(q(id).value); return isNaN(v) ? NaN : nc ? Math.abs(v) : v; };
  let ivaManual = false, cotManual = !!m0 || !!solPrev || !!(pre && pre.cotizacion), bolManual = !!m0 || !!solPrev || bolFijo || !!(pre && pre.bolsillo), fuente = st.cotizacionFuente || "";
  let pedidoCot = 0;

  /* ----- opciones dependientes ----- */
  function opcionesBolsillo(sel, valor) {
    const grupos = {};
    M.bolsillos().forEach(b => {
      if (permitidos && !permitidos.includes(b.id)) return;
      // Los proyectos cerrados no aparecen: no se les puede cargar nada.
      if (b.proyecto && b.estado === "cerrado") return;
      (grupos[b.grupo] = grupos[b.grupo] || []).push(b);
    });
    const hay = Object.values(grupos).some(g => g.some(b => b.id === valor));
    sel.innerHTML = (hay ? "" : `<option value="">Elegí a dónde va</option>`) + ["Proyectos", "MICA", "Magna"].filter(g => grupos[g]).map(g => `<optgroup label="${g}">${grupos[g].map(b => `<option value="${esc(b.id)}">${esc(b.nombre)}</option>`).join("")}</optgroup>`).join("");
    sel.value = hay ? valor : "";
  }
  function opcionesClase() {
    const actual = q("clase").value || st.clase;
    q("clase").innerHTML = M.CLASES[tipo].filter(c => c.id !== "retsuelta" && (admin || c.id === "gasto")).map(c => `<option value="${c.id}">${esc(c.nombre)}</option>`).join("");
    q("clase").value = M.CLASES[tipo].some(c => c.id === actual) ? actual : CLASE_INICIAL[tipo];
  }
  /* Opciones de imputación de un bolsillo: ítems, rubros y general (proyecto) o categorías. */
  function htmlImp(bol, actual = "") {
    const p = M.proyecto(bol);
    let h = "";
    if (p) {
      h = `<option value="">Elegí a qué se imputa</option>`;
      const items = p.items || [];
      if (items.length) h += `<optgroup label="Ítems de la cotización">${items.map(it => `<option value="i:${esc(it.id)}">Ítem ${esc(it.numero)} · ${esc(corta(it.descripcion, 70))}</option>`).join("")}</optgroup>`;
      const rubros = M.rubrosDe(p);
      if (rubros.length) h += `<optgroup label="Rubros (varios ítems)">${rubros.map(r => `<option value="r:${esc(r)}">${esc(r)}</option>`).join("")}</optgroup>`;
      h += `<optgroup label="Sin ítem"><option value="g">General de obra</option></optgroup>`;
    } else {
      const cats = M.categoriasDe(bol);
      h = `<option value="">Elegí la categoría</option>` + cats.map(c => `<option value="c:${esc(c)}">${esc(c)}</option>`).join("");
      if (actual.startsWith("c:") && !cats.includes(actual.slice(2))) h += `<option value="${esc(actual)}">${esc(actual.slice(2))}</option>`;
    }
    return h;
  }
  function opcionesImputacion() {
    const bol = q("bolsillo").value;
    const actual = q("imp").value || st.imputacion || "";
    $("#l-imp", f).textContent = M.proyecto(bol) ? "Imputación" : "Categoría";
    q("imp").innerHTML = htmlImp(bol, actual);
    q("imp").value = actual;
    if (q("imp").value !== actual) q("imp").value = "";
  }
  const corta = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1) + "…" : String(s));
  function opcionesSubcat(valor) {
    const t = q("tipocosto").value;
    const lista = t ? M.subcategoriasDe(t) : [];
    const v = valor != null ? valor : q("subcat").value;
    let h = t ? `<option value="">${lista.length ? "Elegí la subcategoría" : "Sin subcategorías"}</option>` : `<option value="">Primero la categoría</option>`;
    h += lista.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join("");
    if (v && !lista.includes(v)) h += `<option value="${esc(v)}">${esc(v)}</option>`;
    q("subcat").innerHTML = h;
    q("subcat").value = v || "";
    q("subcat").disabled = !t;
  }

  /* ----- reparto de un gasto entre varios destinos ----- */
  const rp = { activo: false, filas: [] };
  const bolsRep = () => M.bolsillos().filter(b => b.id !== "RESERVA" && !(b.proyecto && b.estado === "cerrado") && (!permitidos || permitidos.includes(b.id)));
  const htmlSub = (t, v) => `<option value="">${t ? "Subcategoría" : "Primero la categoría"}</option>` + (t ? M.subcategoriasDe(t) : []).map(x => `<option value="${esc(x)}"${x === v ? " selected" : ""}>${esc(x)}</option>`).join("");
  const fmtPctTxt = v => String(Math.round((Number(v) || 0) * 100) / 100).replace(".", ",");
  function filaRp(r, i) {
    const esP = M.esBolsilloProyecto(r.bol);
    return `<div class="rp-fila" data-i="${i}">
      <select class="input" data-rp="bol" aria-label="Destino">${bolsRep().map(b => `<option value="${esc(b.id)}"${b.id === r.bol ? " selected" : ""}>${esc(b.nombre)}</option>`).join("")}</select>
      <div class="rp-pct"><input class="input" data-rp="pct" inputmode="decimal" value="${r.pct ? esc(fmtPctTxt(r.pct)) : ""}" aria-label="Porcentaje"><span>%</span></div>
      <span class="rp-monto" data-rp="monto"></span>
      <select class="input" data-rp="imp" aria-label="${esP ? "Imputación" : "Categoría"}">${htmlImp(r.bol, r.imp)}</select>
      ${esP ? `<select class="input" data-rp="tipo" aria-label="Categoría"><option value="">Categoría</option>${M.TIPOS_COSTO.map(t => `<option value="${t}"${t === r.tipo ? " selected" : ""}>${esc(M.nombreCategoria(t))}</option>`).join("")}</select>
      <select class="input" data-rp="sub" aria-label="Subcategoría"${r.tipo ? "" : " disabled"}>${htmlSub(r.tipo, r.sub)}</select>` : `<span class="rp-vacio"></span><span class="rp-vacio"></span>`}
      <button type="button" class="btn-icono" data-rp-x aria-label="Quitar destino">${ICONOS.cerrar}</button></div>`;
  }
  function pintarRp() {
    const lista = $("#rp-lista", f);
    lista.innerHTML = rp.filas.map(filaRp).join("");
    $$(".rp-fila", lista).forEach(fila => {
      const r = rp.filas[Number(fila.dataset.i)];
      const sel = k => $(`[data-rp="${k}"]`, fila);
      sel("imp").value = r.imp || "";
      if (sel("imp").value !== (r.imp || "")) r.imp = "";
      sel("bol").addEventListener("change", () => { r.bol = sel("bol").value; r.imp = ""; r.tipo = ""; r.sub = ""; pintarRp(); actualizar(); });
      sel("imp").addEventListener("change", () => { r.imp = sel("imp").value; });
      if (sel("tipo")) sel("tipo").addEventListener("change", () => { r.tipo = sel("tipo").value; r.sub = ""; sel("sub").innerHTML = htmlSub(r.tipo, ""); sel("sub").disabled = !r.tipo; });
      if (sel("sub")) sel("sub").addEventListener("change", () => { r.sub = sel("sub").value; });
      sel("pct").addEventListener("input", () => { r.pct = parseMonto(sel("pct").value) || 0; sumaRp(); });
      $("[data-rp-x]", fila).addEventListener("click", () => {
        if (rp.filas.length <= 2) return toast("Para repartir hacen falta al menos dos destinos. Para uno solo, tocá «Volver a un solo destino».", "error");
        rp.filas.splice(Number(fila.dataset.i), 1); pintarRp(); actualizar();
      });
    });
    sumaRp();
  }
  /* Montos de cada parte y control de que los porcentajes sumen 100. */
  function sumaRp() {
    if (!rp.activo) return;
    const monto = leer("monto") || 0;
    $$(".rp-fila", f).forEach(fila => { const r = rp.filas[Number(fila.dataset.i)]; $('[data-rp="monto"]', fila).textContent = monto > 0 && r.pct > 0 ? fmtARS(sg(monto * r.pct / 100), 2) : "—"; });
    const suma = rp.filas.reduce((a, r) => a + (Number(r.pct) || 0), 0);
    const el = $("#rp-suma", f);
    el.textContent = Math.abs(suma - 100) <= 0.01 ? "· suman 100% ✓" : `· suman ${fmtPctTxt(suma)}%: tienen que sumar 100%`;
    el.classList.toggle("rp-mal", Math.abs(suma - 100) > 0.01);
  }
  function activarRp(filas) {
    rp.activo = true;
    if (filas) rp.filas = filas;
    else {
      const actual = q("bolsillo").value;
      const otro = bolsRep().find(b => b.id !== actual);
      rp.filas = [
        { bol: actual, pct: 50, imp: q("imp").value, tipo: q("tipocosto").value, sub: q("subcat").value },
        { bol: otro ? otro.id : actual, pct: 50, imp: "", tipo: "", sub: "" }
      ];
    }
    pintarRp(); actualizar();
  }

  /* ----- valores por defecto de cada tipo de pase ----- */
  function defectosPase(clase) {
    if (bolManual || m0) return;
    const P = proyCtx;
    const d = {
      prestamo: ["MAGNA", P], devolucion: [P, "MAGNA"], aporte: ["MAGNA", P], reserva: [P, "RESERVA"],
      reintegro: ["ESTRUCTURA", "MAGNA"], distribucion: [P, "MAGNA"], honorario: [P, "MAGNA"], devaporte: [P, "MAGNA"], estructura: [P, "ESTRUCTURA"]
    }[clase];
    if (d) { q("bolsillo").value = d[0]; q("destino").value = d[1]; }
    if (["aporte", "distribucion", "prestamo", "devolucion", "devaporte", "honorario"].includes(clase) && (q("bolsillo").value === "MAGNA" || q("destino").value === "MAGNA")) q("socio").value = TITULAR_MAGNA;
  }

  /* ----- mostrar u ocultar campos ----- */
  function actualizar() {
    const clase = q("clase").value;
    const bol = q("bolsillo").value;
    const esGasto = tipo === "egreso" && clase === "gasto";
    const esVentaC = tipo === "ingreso" && (clase === "cobro" || clase === "anticipo");
    const repartido = esGasto && rp.activo;
    // Con reparto, los bloques de pago dependen de todos los destinos.
    const bols = repartido ? rp.filas.map(r => r.bol) : [bol];
    const ver = {
      pase: tipo === "pase", gasto: esGasto, socio: M.pideSocio(tipo, clase), tasa: M.pideTasa(tipo, clase),
      tipocosto: esGasto && M.esBolsilloProyecto(bol), comprobante: esGasto || esVentaC, fiscal: esGasto,
      iva: (esGasto && fiscal === "A") || esVentaC, recuperable: esGasto && bols.includes("MAGNA") && !q("fueradecaja").checked,
      fueradecaja: esGasto && bols.includes("MAGNA"),
      perc: esGasto && (fiscal === "A" || fiscal === "B"), jur: esGasto && (fiscal === "A" || fiscal === "B") && !!(parseMonto(q("percIIBB").value) || q("percjur").value), periodoimp: esGasto && !repartido && bol === "RESERVA", percIva: esGasto && fiscal === "A",
      desglose: esGasto || esVentaC, pagosocio: esGasto && bols.some(M.admitePrestamoSocio),
      repartible: esGasto && !editando && !rp.activo && (admin || (permitidos || []).length > 1),
      reparto: repartido, impunica: esGasto && !repartido, nc: esGasto && nc
    };
    $$("[data-ver]", f).forEach(n => { n.hidden = !ver[n.dataset.ver]; });
    $$(".seg-tipo button", f).forEach(b => { const a = b.dataset.tipo === tipo; b.classList.toggle("activo", a); b.setAttribute("aria-checked", a); });
    $$("#f-fiscal button", f).forEach(b => { const a = b.dataset.fiscal === fiscal && !!b.dataset.nc === nc; b.classList.toggle("activo", a); b.setAttribute("aria-checked", a); });
    $("#c-ncfactura", f).hidden = !q("ncaplica").checked;
    $("#l-clase", f).textContent = { egreso: "Tipo de egreso", ingreso: "Tipo de ingreso", pase: "Tipo de pase" }[tipo];
    $("#c-bolsillo", f).classList.toggle("campo-ancho-movil", tipo !== "pase");
    $("#c-bolsillo", f).hidden = repartido;
    $("#l-bolsillo", f).textContent = tipo === "pase" ? "Sale de" : tipo === "ingreso" ? "Entra a" : esGasto ? "Asignar costo a" : "Sale de";
    $("#l-monto", f).textContent = esGasto ? (nc ? "Total de la nota de crédito, en pesos" : "Monto total en pesos") : esVentaC ? "Monto cobrado en pesos" : "Monto en pesos";
    q("monto-hint").textContent = esGasto ? (nc ? "En negativo, con IVA y percepciones incluidos. Si lo escribís en positivo, la app lo pasa a negativo." : fiscal === "A" || fiscal === "B" ? "Total de la factura: IVA, percepciones e impuestos internos incluidos." : "Lo que se pagó, total.") : esVentaC ? "Con IVA incluido." : "";
    $("#f-pago-txt", f).textContent = nc ? "La nota de crédito baja lo que se le debe a ese socio por el gasto: queda como una rebaja de su préstamo desde esta fecha." : "";
    $("#f-pago-bol", f).textContent = repartido ? "proyecto o a Estructura (en las partes que van ahí)" : M.esBolsilloProyecto(bol) ? "proyecto" : "bolsillo de Estructura";
    $("#c-pagadopor", f).hidden = !q("pagosocio").checked;
    $("#c-sinreint", f).hidden = !q("fueradecaja").checked;
    const hc = $("#hint-cert", f);
    if (hc) hc.hidden = !(esVentaC && !m0);
    $("#l-comprobante", f).innerHTML = esVentaC ? 'N° de factura <span class="opc">(opcional)</span>' : 'N° de comprobante <span class="opc">(opcional)</span>';
    q("concepto").placeholder = esGasto ? "Qué se compró o contrató" : esVentaC ? "Ej.: Certificado 1, agosto" : "Detalle";
    q("guardar").textContent = solR ? "Aprobar con correcciones" : !admin ? (m0 ? "Enviar cambio para aprobación" : sol0 ? "Guardar corrección del pedido" : repartido ? `Enviar ${rp.filas.length} partes para aprobación` : "Enviar para aprobación") : m0 ? "Guardar cambios" : repartido ? `Guardar gasto repartido (${rp.filas.length} partes)` : esGasto ? "Guardar gasto" : tipo === "pase" ? "Guardar pase" : "Guardar ingreso";
    calcularIva();
  }

  const varias = () => q("alicuota").value === "varias";
  /* Percepciones cargadas (solo las que se ven según el comprobante). */
  function leerPerc() {
    const o = { percIIBB: 0, percIVA: 0, percGan: 0 };
    if (q("percIIBB").closest("[data-ver]").hidden) return o;
    o.percIIBB = leer("percIIBB") || 0;
    o.percGan = leer("percGan") || 0;
    if (!q("percIVA").closest("[data-ver]").hidden) o.percIVA = leer("percIVA") || 0;
    return o;
  }
  /* Impuestos internos y no gravado: dentro del total, sin IVA. */
  function leerOtros() {
    const o = { otrosTribARS: 0, noGravadoARS: 0 };
    if (q("otrosTrib").closest("[data-ver]").hidden) return o;
    o.otrosTribARS = leer("otrosTrib") || 0;
    if (!q("noGravado").closest("[data-ver]").hidden) o.noGravadoARS = leer("noGravado") || 0;
    return o;
  }
  function calcularIva() {
    const clase = q("clase").value;
    const esVentaC = tipo === "ingreso" && (clase === "cobro" || clase === "anticipo");
    const aplica = (tipo === "egreso" && clase === "gasto" && fiscal === "A") || esVentaC;
    $("#l-iva", f).textContent = varias() ? "IVA total de la factura" : "IVA de la factura";
    if (!ivaManual && !varias()) {
      // El IVA se calcula sobre el total sin percepciones, impuestos internos ni lo no gravado (no llevan IVA).
      const pc = leerPerc(), ot = leerOtros();
      const base = (leer("monto") || 0) - pc.percIIBB - pc.percIVA - pc.percGan - ot.otrosTribARS - ot.noGravadoARS;
      const a = Number(q("alicuota").value) || 0;
      const iva = aplica && a > 0 && base > 0 ? base - base / (1 + a / 100) : 0;
      q("iva").value = iva ? fmtMiles(sg(Math.round(iva * 100) / 100)) : "";
    }
    equivalencia();
  }

  function equivalencia() {
    const monto = leer("monto") || 0;
    const cot = parseMonto(q("cot").value) || 0;
    const iva = q("iva").closest("[data-ver]").hidden ? 0 : (leer("iva") || 0);
    const pc = leerPerc(), ot = leerOtros();
    const perc = pc.percIIBB + pc.percIVA + pc.percGan;
    const neto = monto - iva - perc;
    const gravado = neto - ot.otrosTribARS - ot.noGravadoARS;
    const eq = q("equiv");
    if (monto > 0 && cot > 0) {
      eq.querySelector("b").textContent = fmtUSD(sg(monto / cot), 2);
      eq.querySelector("span").textContent = iva > 0 || perc > 0 ? "Neto: " + fmtUSD(sg(neto / cot), 2) : "Al dólar MEP de la fecha";
    } else {
      eq.querySelector("b").textContent = "—";
      eq.querySelector("span").textContent = cot > 0 ? "" : "Falta la cotización";
    }
    sumaRp();
    const dg = q("desglose");
    if (!dg.hidden) {
      dg.innerHTML = monto > 0
        ? `${nc ? `<span class="tag tag-alerta">Nota de crédito: resta</span>` : ""}<span>${ot.otrosTribARS || ot.noGravadoARS ? "Neto gravado" : "Neto"} <b>${fmtARS(sg(gravado), 2)}</b></span>${ot.noGravadoARS ? `<span>No gravado <b>${fmtARS(sg(ot.noGravadoARS), 2)}</b></span>` : ""}<span>IVA <b>${fmtARS(sg(iva), 2)}</b></span>${ot.otrosTribARS ? `<span>Imp. internos <b>${fmtARS(sg(ot.otrosTribARS), 2)}</b></span>` : ""}${perc > 0 ? `<span>Percepciones <b>${fmtARS(sg(perc), 2)}</b></span>` : ""}<span class="desglose-total">Total <b>${fmtARS(sg(monto), 2)}</b></span>${gravado < 0 ? `<span class="desglose-error">El IVA, las percepciones y los impuestos internos superan el total</span>` : ""}`
        : `<span class="mute">Cargá el total para ver el neto, el IVA y las percepciones.</span>`;
    }
  }

  async function buscarCot(forzar) {
    const fecha = q("fecha").value;
    if (!fecha || (cotManual && !forzar)) return;
    const n = ++pedidoCot;
    const hint = q("cot-hint");
    hint.className = "hint"; hint.textContent = "Buscando cotización…";
    const r = await cotizacionMEP(fecha);
    if (n !== pedidoCot) return;
    if (r) {
      q("cot").value = fmtMiles(r.valor);
      cotManual = false; fuente = r.aproximada ? "aprox" : "api";
      hint.className = "hint" + (r.aproximada ? " warn" : "");
      hint.textContent = r.aproximada ? "No hay dato para esa fecha: se usó la de hoy. Revisala." : (r.fecha === fecha ? "MEP venta de esa fecha." : "MEP del " + fmtFecha(r.fecha) + " (último día hábil).");
    } else {
      hint.className = "hint warn"; hint.textContent = "No se pudo consultar. Cargala a mano.";
    }
    equivalencia();
  }

  /* ----- cargar valores ----- */
  q("fecha").value = st.fecha || hoyISO();
  opcionesBolsillo(q("bolsillo"), st.bolsillo);
  opcionesBolsillo(q("destino"), st.destino || "");
  if (S.cuentas.length) q("cuenta").value = st.cuenta || S.cuentas[0].id;
  opcionesClase();
  q("clase").value = st.clase || CLASE_INICIAL[tipo];
  opcionesImputacion();
  q("monto").value = st.montoARS ? fmtMiles(st.montoARS) : "";
  q("cot").value = st.cotizacion ? fmtMiles(st.cotizacion) : "";
  q("proveedor").value = st.proveedor || "";
  q("socio").value = st.socio || "";
  q("tasa").value = st.tasa != null ? String(st.tasa).replace(".", ",") : "";
  q("concepto").value = st.concepto || "";
  q("tipocosto").value = st.tipoCosto || "";
  opcionesSubcat(st.subcategoria || "");
  ["percIIBB", "percIVA", "percGan"].forEach(k => { q(k).value = Number(st[k]) ? fmtMiles(st[k]) : ""; });
  q("percjur").value = st.percIIBBjur || "";
  q("periodoimp").value = st.periodoImp || "";
  q("otrosTrib").value = Number(st.otrosTribARS) ? fmtMiles(st.otrosTribARS) : "";
  q("noGravado").value = Number(st.noGravadoARS) ? fmtMiles(st.noGravadoARS) : "";
  q("fueradecaja").checked = !!st.fueraDeCaja;
  q("sinreint").value = st.fueraDeCaja ? M.quienPagoSinReintegro(st) : app.usuario.socio;
  q("pagosocio").checked = !!st.pagadoPor || (!admin && !m0 && !solPrev && !!(pre && pre.pagadoPor));
  q("pagadopor").value = st.pagadoPor || (!admin ? app.usuario.socio : "");
  q("alicuota").value = String(st.alicuota != null && st.alicuota !== "" ? st.alicuota : 21);
  q("comprobante").value = st.comprobante || "";
  q("recuperable").checked = !!st.recuperable;
  q("notas").value = st.notas || "";
  // Nota de crédito: la factura sobre la que se aplica (si se eligió).
  let listaNC = [];
  function pintarFacturasNC(clave) {
    const actual = clave != null ? clave : q("ncfactura").value;
    listaNC = NC.facturasParaNC({ proveedor: q("proveedor").value, letra: fiscal });
    q("ncfactura").innerHTML = NC.opcionesFacturas(listaNC, actual, fmtARS, fmtFecha);
    q("ncfactura").value = listaNC.some(x => x.key === actual) ? actual : "";
    if (!listaNC.length) q("ncfactura-hint").textContent = "Todavía no hay facturas cargadas con número de comprobante.";
  }
  if (nc) {
    pintarFacturasNC("");
    if (st.ncFactura) {
      q("ncaplica").checked = true;
      const k = NC.claveDe(listaNC, st.ncFactura);
      if (k) q("ncfactura").value = k;
      else q("ncfactura-hint").textContent = `La factura ${st.ncFactura.numero || ""} ya no está cargada: elegí otra o destildá la casilla.`;
    }
  }
  if ((m0 || solPrev || (pre && pre.ivaARS)) && st.ivaARS) {
    q("iva").value = fmtMiles(st.ivaARS);
    const a = Number(st.alicuota) || 0;
    const base = (Number(st.montoARS) || 0) - M.percepciones(st) - M.otrosTributos(st) - M.noGravado(st);
    const calc = a ? base - base / (1 + a / 100) : 0;
    ivaManual = st.alicuota !== "varias" && Math.abs(calc - st.ivaARS) > 1;
  }
  if (!m0 && tipo === "pase") defectosPase(q("clase").value);
  if (pre && Array.isArray(pre.reparto) && pre.reparto.length > 1) activarRp(pre.reparto.map(r => ({ bol: r.bol || st.bolsillo, pct: Number(r.pct) || 0, imp: r.imp || "", tipo: r.tipo || "", sub: r.sub || "" })));
  actualizar();
  if (pre && pre.cotizacion) q("cot-hint").textContent = "Cotización tomada al leer la factura.";
  else if (solPrev && !m0) q("cot-hint").textContent = "Cotización del pedido.";
  else if (m0) {
    q("cot-hint").textContent = m0.cotizacionFuente === "manual" ? "Cotización cargada a mano." : "Cotización guardada con el movimiento.";
  } else buscarCot(true);

  /* ----- eventos ----- */
  f.addEventListener("input", () => { sucio = true; });
  f.addEventListener("change", () => { sucio = true; });
  $$(".seg-tipo button", f).forEach(b => b.addEventListener("click", () => {
    tipo = b.dataset.tipo;
    opcionesClase();
    if (tipo === "pase") { if (!q("destino").value || q("destino").value === q("bolsillo").value) bolManual = false; defectosPase(q("clase").value); }
    else if (!m0 && !bolManual) q("bolsillo").value = bolDefecto;
    opcionesImputacion();
    actualizar();
  }));
  // Al pasar de factura a nota de crédito (o al revés) los importes cambian de signo.
  const CAMPOS_PLATA = ["monto", "iva", "percIIBB", "percIVA", "percGan", "otrosTrib", "noGravado"];
  function voltearSignos() {
    CAMPOS_PLATA.forEach(id => { const v = parseMonto(q(id).value); if (!isNaN(v) && q(id).value.trim()) q(id).value = fmtMiles(nc ? -Math.abs(v) : Math.abs(v)); });
  }
  $$("#f-fiscal button", f).forEach(b => b.addEventListener("click", () => {
    const antes = nc;
    fiscal = b.dataset.fiscal; nc = !!b.dataset.nc; ivaManual = false;
    if (antes !== nc) voltearSignos();
    if (nc) pintarFacturasNC();
    actualizar();
  }));
  q("ncaplica").addEventListener("change", () => { if (q("ncaplica").checked) { pintarFacturasNC(); setTimeout(() => q("ncfactura").focus(), 0); } actualizar(); });
  q("proveedor").addEventListener("change", () => { if (nc) pintarFacturasNC(); });
  q("ncfactura").addEventListener("change", () => {
    const fx = listaNC.find(x => x.key === q("ncfactura").value);
    if (!fx) { q("ncfactura-hint").textContent = ""; return; }
    // Se propone el mismo destino, imputación y forma de pago que la factura; se pueden cambiar.
    if (!q("proveedor").value.trim()) q("proveedor").value = fx.proveedor;
    const partes = fx.partes.filter(x => !permitidos || permitidos.includes(x.bol));
    if (partes.length > 1 && !editando) activarRp(partes.map(x => ({ bol: x.bol, pct: x.pct, imp: x.imp, tipo: x.tipo, sub: x.sub })));
    else if (partes.length) {
      const x = partes[0];
      if (rp.activo) rp.activo = false;
      q("bolsillo").value = x.bol; bolManual = true; opcionesImputacion();
      q("imp").value = x.imp; q("tipocosto").value = x.tipo; opcionesSubcat(x.sub);
    }
    const pag = fx.partes.find(x => x.pagadoPor), fue = fx.partes.find(x => x.fueraDeCaja);
    if (pag) { q("pagosocio").checked = true; q("pagadopor").value = pag.pagadoPor; }
    if (fue) { q("fueradecaja").checked = true; q("sinreint").value = fue.pagoSinReintegro || q("sinreint").value; q("recuperable").checked = false; }
    else if (fx.partes.some(x => x.recuperable)) q("recuperable").checked = true;
    q("ncfactura-hint").textContent = `Se copiaron de la factura ${fx.numero} el destino, la imputación${pag || fue ? " y quién la pagó" : ""}${partes.length > 1 && !editando ? ` (repartida en ${partes.length} partes)` : ""}. Podés cambiarlos.`;
    actualizar();
  });
  q("clase").addEventListener("change", () => { if (tipo === "pase") defectosPase(q("clase").value); actualizar(); });
  q("bolsillo").addEventListener("change", () => {
    bolManual = true;
    opcionesImputacion();
    if (q("bolsillo").value === "MAGNA" && !m0) q("recuperable").checked = !q("fueradecaja").checked;
    actualizar();
  });
  q("destino").addEventListener("change", () => { bolManual = true; });
  q("repartir").addEventListener("click", () => activarRp());
  $("#rp-add", f).addEventListener("click", () => {
    const suma = rp.filas.reduce((a, r) => a + (Number(r.pct) || 0), 0);
    rp.filas.push({ bol: (bolsRep().find(b => !rp.filas.some(r => r.bol === b.id)) || bolsRep()[0]).id, pct: Math.max(0, Math.round((100 - suma) * 100) / 100), imp: "", tipo: "", sub: "" });
    pintarRp(); actualizar();
  });
  $("#rp-uno", f).addEventListener("click", () => {
    const r = rp.filas[0];
    rp.activo = false;
    if (r) { q("bolsillo").value = r.bol; opcionesImputacion(); q("imp").value = r.imp || ""; q("tipocosto").value = r.tipo || ""; opcionesSubcat(r.sub || ""); }
    actualizar();
  });
  q("fecha").addEventListener("change", () => buscarCot(false));
  q("buscar").addEventListener("click", () => buscarCot(true));
  q("cot").addEventListener("input", () => { cotManual = true; fuente = "manual"; q("cot-hint").className = "hint"; q("cot-hint").textContent = "Cotización cargada a mano."; equivalencia(); });
  q("monto").addEventListener("input", calcularIva);
  q("alicuota").addEventListener("change", () => { ivaManual = false; if (varias()) { q("iva").focus(); q("iva").select(); } calcularIva(); });
  q("iva").addEventListener("input", () => { ivaManual = true; equivalencia(); });
  ["percIIBB", "percIVA", "percGan", "otrosTrib", "noGravado"].forEach(k => q(k).addEventListener("input", calcularIva));
  q("percIIBB").addEventListener("input", () => { $('[data-ver="jur"]', f).hidden = !(parseMonto(q("percIIBB").value) || q("percjur").value); });
  q("fueradecaja").addEventListener("change", () => { if (q("fueradecaja").checked) q("recuperable").checked = false; actualizar(); });
  q("tipocosto").addEventListener("change", () => opcionesSubcat(""));
  q("pagosocio").addEventListener("change", () => { if (q("pagosocio").checked && !q("pagadopor").value && !admin) q("pagadopor").value = app.usuario.socio; actualizar(); });
  ["monto", "cot", "iva", "percIIBB", "percIVA", "percGan", "otrosTrib", "noGravado"].forEach(id => q(id).addEventListener("blur", () => {
    const v = parseMonto(q(id).value);
    if (isNaN(v) || !q(id).value.trim()) return;
    // En una nota de crédito los importes quedan en negativo aunque se escriban en positivo.
    const esp = id !== "cot" && nc && tipo === "egreso" && q("clase").value === "gasto";
    if (esp && v > 0) toast("En una nota de crédito los importes van en negativo: se pasó a negativo.");
    q(id).value = fmtMiles(esp ? -Math.abs(v) : v);
  }));
  // Enter en un campo no envía el formulario por accidente, salvo en el botón.
  f.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.tagName === "INPUT" && e.target.type !== "checkbox") { e.preventDefault(); } });

  f.addEventListener("submit", e => { e.preventDefault(); guardarForm(false); });
  if (!editando) enlazarBarraIA(el, () => q("bolsillo").value);
  if (q("otro")) q("otro").addEventListener("click", () => guardarForm(true));
  const brp = $("#f-borrar-rp", f);
  if (brp) brp.addEventListener("click", e => confirmar2(e.currentTarget, () => {
    sucio = false;
    [m0, ...otrasPartes].forEach(x => GS.borrarMovimiento(x, app.usuario.socio));
    toast(`Reparto enviado a la papelera (${otrasPartes.length + 1} partes)`);
    app.ir("movimientos");
  }, "Tocá otra vez para borrar todas las partes"));
  if (q("borrar")) q("borrar").addEventListener("click", e => confirmar2(e.currentTarget, () => {
    sucio = false;
    if (!admin) {
      PER.proponer({ coleccion: "movimientos", accion: "baja", docId: m0.id });
      toast("Pedido de baja enviado: Julio lo tiene que aprobar");
      return app.ir("aprobaciones");
    }
    const conPrestamo = !!GS.prestamoDe(m0);
    GS.borrarMovimiento(m0, app.usuario.socio);
    toast(conPrestamo ? "Gasto y préstamo enviados a la papelera" : "Movimiento enviado a la papelera");
    app.ir("movimientos");
  }, admin ? "Tocá otra vez para borrar" : "Tocá otra vez para pedir la baja"));

  function marcarError(id, msg) {
    $$(".error", f).forEach(n => n.classList.remove("error"));
    const n = q(id);
    if (n) { n.classList.add("error"); n.focus(); }
    toast(msg, "error");
    return false;
  }

  /* Un gasto repartido se guarda como una parte por destino, con el mismo comprobante y un mismo id de reparto.
     Monto, IVA, percepciones e impuestos internos se reparten por porcentaje; la última parte se lleva los centavos. */
  function guardarReparto(d, otro) {
    const n = rp.filas.length;
    const gid = "rp_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const r2 = v => Math.round(v * 100) / 100;
    const partes = rp.filas.map(() => ({}));
    ["montoARS", "ivaARS", "percIIBB", "percIVA", "percGan", "otrosTribARS", "noGravadoARS"].forEach(k => {
      let acum = 0;
      rp.filas.forEach((r, i) => { const v = i === n - 1 ? r2((Number(d[k]) || 0) - acum) : r2((Number(d[k]) || 0) * r.pct / 100); acum = r2(acum + v); partes[i][k] = v; });
    });
    const fueraSel = q("fueradecaja").checked, socioSR = q("sinreint").value;
    const pagSel = q("pagosocio").checked ? q("pagadopor").value : "";
    const ahora = new Date().toISOString();
    const movs = rp.filas.map((r, i) => {
      const esP = M.esBolsilloProyecto(r.bol), mag = r.bol === "MAGNA", fueraP = mag && fueraSel;
      const x = Object.assign({}, d, partes[i], {
        bolsillo: r.bol, imputacion: r.imp, tipoCosto: esP ? r.tipo : "", subcategoria: esP ? r.sub : "",
        montoUSD: r2(partes[i].montoARS / d.cotizacion), alicuota: partes[i].ivaARS !== 0 ? d.alicuota : 0,
        fueraDeCaja: fueraP, pagoSinReintegro: fueraP ? socioSR : "", pagadoPor: M.admitePrestamoSocio(r.bol) ? pagSel : "",
        recuperable: mag && !fueraP && q("recuperable").checked,
        reparto: { id: gid, parte: i + 1, de: n, pct: r2(r.pct) }
      });
      delete x.id; delete x.demo;
      return x;
    });
    if (!admin) {
      movs.forEach(x => PER.proponer({ coleccion: "movimientos", accion: "alta", docId: null, datos: x }));
      toast(`Gasto repartido en ${n} partes enviado para aprobación · ${fmtARS(d.montoARS)}`);
    } else {
      movs.forEach(x => {
        x.creadoPor = app.usuario.socio; x.creadoEl = ahora;
        const g = guardar("movimientos", x);
        if (g && g.pagadoPor) GS.sincronizarPrestamo(g, app.usuario.socio);
      });
      if (d.proveedor && !S.proveedores.some(p => p.nombre.toLowerCase() === d.proveedor.toLowerCase())) guardar("proveedores", { nombre: d.proveedor, cuit: "", rubro: "", notas: "", creadoPor: app.usuario.socio });
      toast(`Gasto repartido en ${n} partes · ${fmtARS(d.montoARS)} · ${fmtUSD(d.montoUSD)}`);
    }
    sucio = false;
    if (otro) {
      ["monto", "concepto", "comprobante", "iva", "notas", "percIIBB", "percIVA", "percGan", "otrosTrib", "noGravado"].forEach(id => { q(id).value = ""; });
      rp.activo = false; ivaManual = false; actualizar(); q("monto").focus(); window.scrollTo({ top: 0, behavior: "smooth" });
    } else app.ir(admin ? "movimientos" : "aprobaciones");
  }

  function guardarForm(otro) {
    const clase = q("clase").value;
    const esGasto = tipo === "egreso" && clase === "gasto";
    const esVentaC = tipo === "ingreso" && (clase === "cobro" || clase === "anticipo");
    const fecha = q("fecha").value;
    const bol = q("bolsillo").value;
    const dest = q("destino").value;
    const esNCg = esGasto && nc && (fiscal === "A" || fiscal === "B");
    const monto = esGasto ? leer("monto") : parseMonto(q("monto").value);
    const cot = parseMonto(q("cot").value);
    const iva = (esGasto && fiscal === "A") || esVentaC ? ((esGasto ? leer("iva") : parseMonto(q("iva").value)) || 0) : 0;
    const pc = esGasto ? leerPerc() : { percIIBB: 0, percIVA: 0, percGan: 0 };
    const perc = pc.percIIBB + pc.percIVA + pc.percGan;
    const ot = esGasto ? leerOtros() : { otrosTribARS: 0, noGravadoARS: 0 };
    const fuera = esGasto && bol === "MAGNA" && q("fueradecaja").checked;
    const pagado = esGasto && M.admitePrestamoSocio(bol) && q("pagosocio").checked ? q("pagadopor").value : "";
    if (!fecha) return marcarError("fecha", "Falta la fecha.");
    if (!bol) return marcarError("bolsillo", "Elegí a dónde va.");
    const pcx = CE.cerradoQueToca("movimientos", { bolsillo: bol, destino: tipo === "pase" ? dest : "" });
    if (pcx) return marcarError(tipo === "pase" && pcx.id === dest ? "destino" : "bolsillo", CE.mensaje(pcx));
    if (tipo === "pase" && (!dest || dest === bol)) return marcarError("destino", "El pase tiene que ir a otro bolsillo.");
    if (esGasto && !nc && monto < 0) return marcarError("monto", "El monto es negativo. Si es una nota de crédito, elegí «Nota de crédito» en Comprobante.");
    if (!(monto > 0)) return marcarError("monto", "Cargá el monto en pesos.");
    const fxNC = esNCg && q("ncaplica").checked ? listaNC.find(x => x.key === q("ncfactura").value) : null;
    if (esNCg && q("ncaplica").checked && !fxNC) return marcarError("ncfactura", "Elegí la factura sobre la que se aplica, o destildá «Aplicar sobre una factura».");
    if (!(cot > 0)) return marcarError("cot", "Falta la cotización del dólar para congelar el valor.");
    if (iva < 0 || iva >= monto) return marcarError("iva", "El IVA tiene que ser menor que el monto.");
    if (((esGasto && fiscal === "A") || esVentaC) && varias() && !(iva > 0)) return marcarError("iva", "Con varias alícuotas, cargá el IVA total de la factura.");
    if (Object.values(pc).some(v => v < 0)) return marcarError("percIIBB", "Las percepciones no pueden ser negativas.");
    if (iva + perc >= monto) return marcarError("percIIBB", "El IVA más las percepciones tiene que ser menor que el total.");
    if (ot.otrosTribARS < 0 || ot.noGravadoARS < 0) return marcarError("otrosTrib", "Los impuestos internos y lo no gravado no pueden ser negativos.");
    if (iva + perc + ot.otrosTribARS + ot.noGravadoARS >= monto) return marcarError("otrosTrib", "El IVA, las percepciones, los impuestos internos y lo no gravado tienen que sumar menos que el total.");
    if (esGasto && !q("proveedor").value.trim() && !q("concepto").value.trim()) return marcarError("concepto", "Poné el proveedor o el concepto.");
    const repartido = esGasto && rp.activo;
    if (repartido) {
      const errRp = msg => { toast(msg, "error"); $("#rp-lista", f).scrollIntoView({ block: "center", behavior: "smooth" }); return false; };
      if (rp.filas.length < 2) return errRp("Para repartir hacen falta al menos dos destinos.");
      if (rp.filas.some(r => !(r.pct > 0))) return errRp("Cada destino necesita un porcentaje mayor que cero.");
      const suma = rp.filas.reduce((a, r) => a + r.pct, 0);
      if (Math.abs(suma - 100) > 0.01) return errRp(`Los porcentajes suman ${fmtPctTxt(suma)}%: tienen que sumar 100%.`);
      for (const r of rp.filas) {
        const nom = M.nombreBolsillo(r.bol);
        if (!r.imp) return errRp(M.esBolsilloProyecto(r.bol) ? `Elegí a qué se imputa la parte de ${nom}.` : `Elegí la categoría de la parte de ${nom}.`);
        if (M.esBolsilloProyecto(r.bol) && !r.tipo) return errRp(`Elegí la categoría del costo de la parte de ${nom}.`);
        if (M.esBolsilloProyecto(r.bol) && !r.sub && M.subcategoriasDe(r.tipo).length) return errRp(`Elegí la subcategoría de la parte de ${nom}.`);
      }
      if (q("pagosocio").checked && rp.filas.some(r => M.admitePrestamoSocio(r.bol)) && !q("pagadopor").value) return marcarError("pagadopor", "Elegí qué socio lo pagó.");
    } else {
      if (esGasto && !q("imp").value) return marcarError("imp", M.esBolsilloProyecto(bol) ? "Elegí a qué ítem, rubro o general se imputa." : "Elegí la categoría.");
      if (esGasto && M.esBolsilloProyecto(bol) && !q("tipocosto").value) return marcarError("tipocosto", "Elegí la categoría del costo (mano de obra, materiales…).");
      if (esGasto && M.esBolsilloProyecto(bol) && !q("subcat").value && M.subcategoriasDe(q("tipocosto").value).length) return marcarError("subcat", "Elegí la subcategoría.");
      if (esGasto && q("pagosocio").checked && M.admitePrestamoSocio(bol) && !pagado) return marcarError("pagadopor", "Elegí qué socio lo pagó.");
    }
    if (M.pideSocio(tipo, clase) && !q("socio").value) return marcarError("socio", "Elegí el socio.");
    const tasa = M.pideTasa(tipo, clase) && q("tasa").value.trim() ? parseMonto(q("tasa").value) : null;
    if (tasa != null && (isNaN(tasa) || tasa < 0 || tasa > 200)) return marcarError("tasa", "Revisá la tasa: es un % anual en dólares.");

    const ahora = new Date().toISOString();
    // Nota de crédito: todo en negativo.
    const sgn = esNCg ? -1 : 1;
    const d = Object.assign({}, m0 || {}, {
      tipo, clase, fecha, bolsillo: bol, destino: tipo === "pase" ? dest : "",
      cuenta: q("cuenta").value || (S.cuentas[0] || {}).id || "c_magna",
      montoARS: sgn * Math.round(monto * 100) / 100, cotizacion: cot, cotizacionFuente: fuente || "manual",
      montoUSD: sgn * Math.round((monto / cot) * 100) / 100,
      concepto: q("concepto").value.trim(), notas: q("notas").value.trim(),
      proveedor: esGasto ? q("proveedor").value.trim() : "",
      imputacion: esGasto ? q("imp").value : "",
      tipoCosto: esGasto && M.esBolsilloProyecto(bol) ? q("tipocosto").value : "",
      subcategoria: esGasto && M.esBolsilloProyecto(bol) ? q("subcat").value : "",
      fiscal: esGasto ? fiscal : esVentaC ? "A" : "",
      alicuota: iva > 0 ? (varias() ? "varias" : Number(q("alicuota").value)) : 0,
      ivaARS: sgn * Math.round(iva * 100) / 100,
      percIIBB: sgn * Math.round(pc.percIIBB * 100) / 100, percIVA: sgn * Math.round(pc.percIVA * 100) / 100, percGan: sgn * Math.round(pc.percGan * 100) / 100,
      percIIBBjur: esGasto && pc.percIIBB ? q("percjur").value : "", periodoImp: esGasto && bol === "RESERVA" ? q("periodoimp").value : "",
      otrosTribARS: sgn * Math.round(ot.otrosTribARS * 100) / 100, noGravadoARS: sgn * Math.round(ot.noGravadoARS * 100) / 100,
      notaCredito: esNCg, ncFactura: esNCg ? NC.datosFactura(fxNC) : null,
      fueraDeCaja: fuera, pagoSinReintegro: fuera ? q("sinreint").value : "",
      pagadoPor: pagado,
      comprobante: esGasto || esVentaC ? q("comprobante").value.trim() : "",
      recuperable: esGasto && bol === "MAGNA" && !fuera ? q("recuperable").checked : false,
      socio: M.pideSocio(tipo, clase) ? q("socio").value : "",
      tasa
    });
    if (repartido) return guardarReparto(d, otro);
    if (solR) {
      ["creadoPor", "creadoEl", "modificadoPor", "aprobadoPor", "aprobadoEl", "solicitud", "id", "modificado"].forEach(k => { if (!m0) delete d[k]; });
      if (PER.aprobar(solR, d) === false) return;
      sucio = false;
      toast("Pedido aprobado con correcciones · " + `${fmtARS(d.montoARS)} · ${fmtUSD(d.montoUSD)}`);
      return app.ir("aprobaciones");
    }
    if (!admin) {
      // Operativo: el gasto viaja como pedido; Julio lo aplica al aprobarlo.
      ["creadoPor", "creadoEl", "modificadoPor", "aprobadoPor", "aprobadoEl", "solicitud"].forEach(k => { if (!m0) delete d[k]; });
      PER.proponer({ coleccion: "movimientos", accion: m0 ? "modificacion" : "alta", docId: m0 ? m0.id : sol0 ? sol0.docId : null, datos: d });
      toast((m0 ? "Cambio enviado" : sol0 ? "Pedido corregido" : "Gasto enviado") + " para aprobación · " + `${fmtARS(d.montoARS)} · ${fmtUSD(d.montoUSD)}`);
      sucio = false;
      if (otro) {
        ["monto", "concepto", "comprobante", "iva", "notas", "percIIBB", "percIVA", "percGan", "otrosTrib", "noGravado"].forEach(id => { q(id).value = ""; });
        ivaManual = false; equivalencia(); q("monto").focus(); window.scrollTo({ top: 0, behavior: "smooth" });
      } else app.ir("aprobaciones");
      return;
    }
    if (!m0) { d.creadoPor = app.usuario.socio; d.creadoEl = ahora; }
    else d.modificadoPor = app.usuario.socio;
    delete d.demo;
    const g = guardar("movimientos", d);
    // Gasto pagado por un socio: su préstamo se crea, actualiza o quita junto con el gasto.
    if (g && (g.pagadoPor || GS.prestamoDe(g))) GS.sincronizarPrestamo(g, app.usuario.socio);

    // Proveedor nuevo: queda en el maestro para la próxima.
    if (d.proveedor && !S.proveedores.some(p => p.nombre.toLowerCase() === d.proveedor.toLowerCase())) {
      guardar("proveedores", { nombre: d.proveedor, cuit: "", rubro: "", notas: "", creadoPor: app.usuario.socio });
    }
    if (esGasto && bol === "MAGNA") recordarHabitual(d);
    const resumen = `${fmtARS(d.montoARS)} · ${fmtUSD(d.montoUSD)}`;
    toast((m0 ? "Cambios guardados" : esNCg ? "Nota de crédito guardada" : esGasto ? "Gasto guardado" : tipo === "pase" ? "Pase guardado" : "Ingreso guardado") + " · " + resumen);
    sucio = false;
    if (otro) {
      $("#dl-prov", f).innerHTML = S.proveedores.concat(d.proveedor ? [{ nombre: d.proveedor }] : []).map(p => p.nombre).filter((v, i, a) => a.indexOf(v) === i).sort().map(n => `<option value="${esc(n)}">`).join("");
      ["monto", "concepto", "comprobante", "iva", "notas", "percIIBB", "percIVA", "percGan", "otrosTrib", "noGravado"].forEach(id => { q(id).value = ""; });
      ivaManual = false;
      equivalencia();
      q("monto").focus();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else app.ir("movimientos");
  }
}
