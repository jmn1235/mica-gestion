/* =========================================================
   Magna · IVA y contadora (solo el administrador).
   Junta el IVA de toda Magna Desarrollos SRL: las obras de MICA,
   Estructura, las compras propias de Magna y Río Colorado (que
   se lee de su propia base). Muestra el IVA hoy, el simulador
   «¿Me conviene facturar?», el IVA mes a mes y por origen, la
   compraventa de IVA entre cuentas al 50 %, el crédito de Magna
   por quién lo puso (con su pago) y baja la planilla completa.
   ========================================================= */
import { S, guardar } from "../db.js";
import { app } from "../contexto.js";
import * as M from "../modelo.js";
import * as PER from "../permisos.js";
import * as RC from "../rioColorado.js";
import * as MI from "../magnaIva.js";
import * as I from "../impuestos.js";
import * as CE from "../cerrado.js";
import * as CT from "../contadora.js";
import { cotizacionMEP } from "../mep.js";
import { $, $$, esc, num, fmtARS, fmtUSD, fmtFechaHora, fmtMiles, parseMonto, hoyISO, mesLabel, toast, modal, cerrarModal, cabecera, ICONOS } from "../ui.js";

const est = { desde: "", hasta: "", intento: false, cargando: false, sim: { proyecto: "", neto: "", alicuota: 21 } };
const a = v => num(v, fmtARS);
const kpi = (rot, val, sub = "") => `<div class="kpi"><div class="kpi-rot">${rot}</div><div class="kpi-val">${val}</div>${sub ? `<div class="kpi-sub">${sub}</div>` : ""}</div>`;
const mesActual = () => hoyISO().slice(0, 7);

export function render(el) {
  if (!PER.esAdmin()) {
    el.innerHTML = cabecera("Magna", "IVA y contadora") + `<div class="panel vacio"><b>Esta sección es solo para el administrador</b>Junta el IVA de toda Magna Desarrollos, incluido Río Colorado.</div>`;
    return;
  }
  const men = MI.mensual();
  if (!est.hasta) est.hasta = mesActual();
  if (!est.desde) est.desde = men.meses.find(m => m >= est.hasta.slice(0, 4) + "-01") || est.hasta;
  // La primera vez en la sesión se actualiza Río Colorado en silencio (si ya se había conectado).
  if (!est.intento && RC.RC.fuente === "nube") { est.intento = true; actualizarSilencioso(); }

  const filas = men.filas.filter(f => f.mes >= est.desde && f.mes <= est.hasta);
  const ult = men.filas.filter(f => f.mes <= est.hasta).pop();
  const sum = k => filas.reduce((x, f) => x + f[k], 0);
  const fis = CT.datosFiscales();

  let h = cabecera("Magna", "IVA y contadora", `${esc(fis.razonSocial)}${fis.cuit ? " · CUIT " + esc(fis.cuit) : ""} · todo el IVA de Magna: obras de MICA, Río Colorado y compras propias. Esta sección la ves solo vos.`);
  h += panelHoy();
  h += panelRC();
  h += `<section class="panel"><div class="fila fila-movil-2" style="grid-template-columns:repeat(2,minmax(0,220px));gap:12px">
      <div class="campo"><label for="mi-desde">Desde</label><input type="month" id="mi-desde" value="${esc(est.desde)}"></div>
      <div class="campo"><label for="mi-hasta">Hasta</label><input type="month" id="mi-hasta" value="${esc(est.hasta)}"></div>
    </div></section>`;
  h += `<div class="grid-kpi" style="margin-bottom:16px">
    ${kpi(`IVA a pagar · ${esc(mesLabel(est.hasta))}`, ult && ult.mes === est.hasta ? a(ult.pagar) : a(0), "Estimado de la declaración de Magna")}
    ${kpi("IVA a favor de Magna", a(ult ? ult.favorTec + ult.favorLibre : 0), ult ? `Técnico ${fmtARS(ult.favorTec)} · libre disponibilidad ${fmtARS(ult.favorLibre)}` : "Sin datos")}
    ${kpi("IVA débito del período", a(sum("debito")), "Facturas emitidas")}
    ${kpi("IVA crédito del período", a(sum("credito")), "Compras con factura A")}
  </div>`;
  h += panelMensual(filas);
  h += panelOrigen();
  h += panelCompraventa();
  h += panelQuien();
  h += panelPlanilla();
  el.innerHTML = h;
  cablear(el);
}

/* ---------- IVA hoy y «¿Me conviene facturar?» ---------- */
function panelHoy() {
  const h = MI.ivaHoy();
  const proys = M.proyectosOrdenados().filter(p => p.estado !== "cerrado");
  if (!est.sim.proyecto || !proys.some(p => p.id === est.sim.proyecto)) est.sim.proyecto = (proys.find(p => p.estado === "activo") || proys[0] || {}).id || "";
  return `<section class="panel panel-hoy"><div class="panel-cab"><div><h2>IVA hoy · ${esc(mesLabel(h.mes))}</h2><p class="panel-sub">Con lo facturado y comprado hasta hoy en toda Magna (obras de MICA, Magna y Río Colorado) y lo que quedó a favor del mes anterior. Es una estimación: la declaración la hace la contadora.</p></div></div>
    <div class="grid-kpi grid-kpi-3" style="margin-bottom:0">
      ${kpi("Si el mes cerrara hoy, pagás", a(h.pagar), h.pagar > 0.5 ? "IVA de Magna de este mes" : "No hay IVA a pagar")}
      ${kpi("Podés facturar sin pagar IVA", h.netoSinPagar > 0.5 ? a(h.netoSinPagar) : a(0), h.netoSinPagar > 0.5 ? "Neto, más el 21 % de IVA: lo cubre lo que queda a favor" : "Lo que se facture este mes paga IVA")}
      ${kpi("Queda a favor de Magna", a(h.favor), `Técnico ${fmtARS(h.favorTec)} · libre disponibilidad ${fmtARS(h.favorLibre)}`)}
    </div>
    <div class="simulador" id="sim">
      <h3>¿Me conviene facturar?</h3>
      ${proys.length ? `<div class="fila sim-fila">
        <div class="campo"><label for="sim-p">Proyecto</label><select id="sim-p">${proys.map(p => `<option value="${esc(p.id)}"${p.id === est.sim.proyecto ? " selected" : ""}>${esc(p.nombre)}</option>`).join("")}</select></div>
        <div class="campo"><label for="sim-n">Neto a facturar, en pesos</label><input id="sim-n" class="monto" inputmode="decimal" placeholder="0" value="${esc(est.sim.neto)}"><div class="hint">Si es en dólares, pasalo a pesos.</div></div>
        <div class="campo"><label for="sim-a">IVA</label><select id="sim-a">${[21, 10.5, 27].map(x => `<option value="${x}"${x === Number(est.sim.alicuota) ? " selected" : ""}>${String(x).replace(".", ",")} %</option>`).join("")}</select></div>
      </div>
      <div id="sim-res">${resultadoSim()}</div>` : `<div class="vacio">No hay proyectos abiertos.</div>`}
    </div></section>`;
}

function resultadoSim() {
  const neto = parseMonto(est.sim.neto);
  if (!(neto > 0) || !est.sim.proyecto) return `<p class="panel-sub" style="margin:8px 0 0">Elegí el proyecto y el neto: la app te dice cuánto IVA se paga a ARCA, cuánto cubre el crédito a favor y cuánto le cuesta de verdad al proyecto, este mes o el que viene. No guarda nada.</p>`;
  const opc = { proyecto: est.sim.proyecto, neto, alicuota: Number(est.sim.alicuota) };
  const e = MI.simular(Object.assign({}, opc, { cuando: "este" })), x = MI.simular(Object.assign({}, opc, { cuando: "proximo" }));
  const col = (t, r) => `<div class="sim-col"><b>${t}</b><dl>
      <dt>IVA de la factura</dt><dd>${a(r.D)}</dd>
      ${r.R ? `<dt>Te retiene el cliente (pago a cuenta)</dt><dd>${a(-r.R)}</dd>` : ""}
      <dt>Lo cubre el crédito de MICA</dt><dd>${a(-r.deMica)}</dd>
      <dt>Lo cubre crédito de Magna o Río Colorado</dt><dd>${a(-r.deOtras)}</dd>
      <dt>Se paga a ARCA</dt><dd><b>${a(r.arca)}</b></dd>
      ${r.compra ? `<dt>Se le paga a la otra cuenta (50 %)</dt><dd><b>${a(r.compra)}</b></dd>` : ""}
      <dt class="sim-total">Le cuesta al proyecto</dt><dd class="sim-total"><b>${a(r.sale)}</b></dd></dl>
      <div class="mute" style="font-size:12px">De cada $ 100 de IVA facturado salen $ ${esc(String(Math.round(r.cadaCien)))}. Va en la declaración de ${esc(mesLabel(r.mes))}.</div></div>`;
  const dif = Math.round((x.sale - e.sale) * 100) / 100;
  const concl = e.sale < 1 ? "Conviene facturar este mes: el IVA de esta factura lo cubre el crédito a favor de MICA y no se paga nada."
    : e.arca < 1 && e.compra > 0 ? `Este mes el IVA no va a ARCA: se cubre con crédito de otra cuenta, que se paga a mitad de precio (${fmtARS(e.compra)}).`
    : Math.abs(dif) < 1 ? "Da lo mismo este mes que el que viene. Si esperás, el IVA se paga un mes más tarde."
    : dif > 0 ? `Conviene facturar este mes: el mes que viene costaría ${fmtARS(dif)} más.` : `Conviene esperar al mes que viene: costaría ${fmtARS(-dif)} menos.`;
  return `<div class="aviso aviso-info" style="margin:12px 0">${ICONOS.alerta}<div><b>${esc(concl)}</b></div></div>
    <div class="sim-cols">${col("Si facturás este mes", e)}${col("Si facturás el mes que viene", x)}</div>`;
}

/* ---------- Río Colorado ---------- */
function panelRC() {
  const r = RC.RC;
  const demo = !!window.MICA_DEMO;
  let cuerpo;
  if (RC.hayDatos()) {
    const cs = RC.comprasRC();
    const fA = cs.filter(c => c.letra === "A");
    const falt = RC.faltantesRC();
    const fuente = r.fuente === "nube" ? `de la base de Río Colorado${r.correo ? ` (${esc(r.correo)})` : ""}` : r.fuente === "respaldo" ? "de un respaldo .json" : "de los datos de ejemplo";
    cuerpo = `<p class="panel-sub" style="margin:0">Leído ${fuente} el ${esc(fmtFechaHora(r.leidoEl))}: ${cs.length} compras, ${fA.length} con factura A (crédito fiscal ${esc(fmtARS(fA.reduce((x, c) => x + c.iva, 0)))})${falt.notasCredito ? `, incluidas ${falt.notasCredito} nota${falt.notasCredito === 1 ? "" : "s"} de crédito que restan` : ""}.</p>
      ${falt.sinNumero || falt.sinCuit ? `<div class="aviso" style="margin:10px 0 0">${ICONOS.alerta}<div>En Río Colorado hay facturas A ${[falt.sinNumero ? `${falt.sinNumero} sin número de comprobante` : "", falt.sinCuit ? `${falt.sinCuit} sin CUIT del proveedor` : ""].filter(Boolean).join(" y ")}. La contadora los necesita: completalos en esa app.</div></div>` : ""}
      ${falt.ncSinAsociar ? `<div class="aviso" style="margin:10px 0 0">${ICONOS.alerta}<div>En Río Colorado hay ${falt.ncSinAsociar === 1 ? "una nota de crédito" : falt.ncSinAsociar + " notas de crédito"} sin la factura a la que corrige${falt.ncSinAsociar === 1 ? "" : "n"}. Completalo en esa app: la contadora lo necesita.</div></div>` : ""}
      ${r.error ? `<div class="aviso" style="margin:10px 0 0">${ICONOS.alerta}<div>${esc(r.error)} Se usa lo último leído.</div></div>` : ""}`;
  } else {
    cuerpo = `<p class="panel-sub" style="margin:0">Todavía no se leyó Río Colorado. Conectate con tu cuenta de Google (la misma de esa app) o cargá el respaldo .json que baja Río Colorado en «Datos y configuración».</p>
      ${r.error ? `<div class="aviso" style="margin:10px 0 0">${ICONOS.alerta}<div>${esc(r.error)}</div></div>` : ""}`;
  }
  return `<section class="panel"><div class="panel-cab"><div><h2>Río Colorado</h2><p class="panel-sub">Solo lectura: la app de los dúplex sigue igual. Lo leído queda guardado en este dispositivo.</p></div>
      <div class="cab-acciones">
        <button class="btn ${RC.hayDatos() ? "btn-sec" : "btn-pri"} btn-chico" id="rc-conectar"${est.cargando ? " disabled" : ""}>${est.cargando ? "Leyendo…" : RC.hayDatos() && r.fuente === "nube" ? "Actualizar" : "Conectar con Río Colorado"}</button>
        <label class="btn btn-sec btn-chico" for="rc-archivo">${ICONOS.subir}Cargar respaldo</label><input type="file" id="rc-archivo" accept=".json,application/json" hidden>
        ${demo && r.fuente !== "ejemplo" ? `<button class="btn btn-fant btn-chico" id="rc-ejemplo">Datos de ejemplo</button>` : ""}
        ${RC.hayDatos() ? `<button class="btn btn-fant btn-chico" id="rc-olvidar">Desconectar</button>` : ""}
      </div></div>${cuerpo}</section>`;
}

async function actualizarSilencioso() {
  try { if (await RC.conectar(false)) app.refrescar(); } catch (e) { app.refrescar(); }
}

/* ---------- IVA mes a mes ---------- */
function panelMensual(filas) {
  const t = k => filas.reduce((x, f) => x + f[k], 0);
  return `<section class="panel"><div class="panel-cab"><div><h2>IVA de Magna mes a mes</h2><p class="panel-sub">En pesos. Es una estimación para controlar con la contadora: la declaración la hace ella. Lo que queda a favor en un mes se usa en el siguiente.</p></div></div>
    ${filas.length ? `<div class="tabla-env"><table class="tabla tabla-compacta"><thead><tr><th>Mes</th><th class="n">Débito</th><th class="n">Crédito</th><th class="n ocultar-movil">Ret. y percep.</th><th class="n ocultar-movil">A favor del mes anterior</th><th class="n">A pagar</th><th class="n">Queda a favor</th></tr></thead><tbody>
      ${filas.map(f => `<tr><td>${esc(mesLabel(f.mes))}</td><td class="n">${a(f.debito)}</td><td class="n">${a(-f.credito)}</td><td class="n ocultar-movil">${a(-f.ret)}</td><td class="n ocultar-movil">${a(-(f.tecAnt + f.libreAnt))}</td><td class="n"><b>${a(f.pagar)}</b></td><td class="n">${a(f.favorTec + f.favorLibre)}</td></tr>`).join("")}
      <tr class="total"><td>Total</td><td class="n">${a(t("debito"))}</td><td class="n">${a(-t("credito"))}</td><td class="n ocultar-movil">${a(-t("ret"))}</td><td class="n ocultar-movil"></td><td class="n">${a(t("pagar"))}</td><td class="n"></td></tr>
    </tbody></table></div>` : `<div class="vacio">No hay IVA en esos meses.</div>`}</section>`;
}

/* ---------- por origen ---------- */
function panelOrigen() {
  const os = MI.totalesPorOrigen(est.desde, est.hasta).filter(o => o.debito || o.credito || o.ret || o.iibb || o.gan);
  const t = k => os.reduce((x, o) => x + o[k], 0);
  return `<section class="panel"><div class="panel-cab"><div><h2>Por origen</h2><p class="panel-sub">De ${esc(mesLabel(est.desde))} a ${esc(mesLabel(est.hasta))}, en pesos. Saldo positivo: esa parte genera IVA a pagar. Negativo: aporta crédito fiscal. IIBB y Ganancias: percepciones de las compras y retenciones de los cobros, que son pagos a cuenta.</p></div></div>
    ${os.length ? `<div class="tabla-env"><table class="tabla tabla-compacta"><thead><tr><th>Origen</th><th class="n">Débito</th><th class="n">Crédito</th><th class="n ocultar-movil">Ret. y percep. IVA</th><th class="n">Saldo IVA</th><th class="n ocultar-movil">A cuenta IIBB</th><th class="n ocultar-movil">A cuenta Ganancias</th></tr></thead><tbody>
      ${os.map(o => `<tr><td><b>${esc(o.nombre)}</b>${o.tipo === "magna" ? `<small class="mute" style="display:block">Compras propias de Magna (combustible, corralón)</small>` : ""}</td><td class="n">${a(o.debito)}</td><td class="n">${a(-o.credito)}</td><td class="n ocultar-movil">${a(-o.ret)}</td><td class="n"><b>${a(o.saldo)}</b></td><td class="n ocultar-movil">${a(o.iibb)}</td><td class="n ocultar-movil">${a(o.gan)}</td></tr>`).join("")}
      <tr class="total"><td>Magna</td><td class="n">${a(t("debito"))}</td><td class="n">${a(-t("credito"))}</td><td class="n ocultar-movil">${a(-t("ret"))}</td><td class="n">${a(t("saldo"))}</td><td class="n ocultar-movil">${a(t("iibb"))}</td><td class="n ocultar-movil">${a(t("gan"))}</td></tr>
    </tbody></table></div>` : `<div class="vacio">No hay movimientos con IVA en esos meses.</div>`}</section>`;
}

/* ---------- crédito de Magna: cuánto puso cada uno ---------- */
function panelQuien() {
  const cm = MI.creditoMagnaPorQuien(est.hasta);
  if (!cm.filas.length) return "";
  const t = k => cm.filas.reduce((x, f) => x + f[k], 0);
  return `<section class="panel"><div class="panel-cab"><div><h2>Crédito de Magna: cuánto puso cada uno</h2><p class="panel-sub">Hasta ${esc(mesLabel(est.hasta))}, en pesos. El crédito fiscal de Magna sale de sus compras (combustible, corralón y otras): las que pagó un socio con su plata, sin reintegro, o la cuenta de Magna. Lo que Magna vendió se reparte en proporción a lo que puso cada uno, y a cada socio le toca el 50 % de su parte. Lo de la cuenta queda en Magna.</p></div></div>
    <div class="tabla-env"><table class="tabla tabla-compacta"><thead><tr><th>Quién</th><th class="n">Crédito aportado</th><th class="n ocultar-movil">Vendido</th><th class="n">Le toca (50 %)</th><th class="n ocultar-movil">Pagado</th><th class="n">Falta</th><th><span class="sr">Acción</span></th></tr></thead><tbody>
      ${cm.filas.map((f, i) => `<tr><td><b>${esc(f.nombre)}</b><small class="mute" style="display:block">${f.sinReintegro ? "Con su plata, sin reintegro" : "Queda en Magna"}</small></td>
        <td class="n">${a(f.credito)}</td><td class="n ocultar-movil">${a(f.vendido)}</td><td class="n">${a(f.corresponde)}</td><td class="n ocultar-movil">${f.sinReintegro ? a(f.pagado) : "—"}</td>
        <td class="n"><b>${!f.sinReintegro ? "—" : f.falta > 0.5 ? a(f.falta) : f.corresponde > 0.5 ? `<span class="tag tag-ok">Saldado</span>` : a(0)}</b></td>
        <td class="n">${f.sinReintegro && f.falta > 0.5 ? `<button class="btn btn-sec btn-chico" data-pagar="${i}">Pagar</button>` : ""}</td></tr>`).join("")}
      <tr class="total"><td>Total</td><td class="n">${a(t("credito"))}</td><td class="n ocultar-movil">${a(t("vendido"))}</td><td class="n">${a(t("corresponde"))}</td><td class="n ocultar-movil">${a(t("pagado"))}</td><td class="n">${a(t("falta"))}</td><td></td></tr>
    </tbody></table></div></section>`;
}

/* ---------- compraventa de IVA entre cuentas (al 50 %) ---------- */
function panelCompraventa() {
  const c = MI.compraventa(est.hasta);
  const pares = c.pares.filter(p => Math.abs(p.corresponde) > 1 || Math.abs(p.hecho) > 1);
  const ivRC = RC.hayDatos() ? RC.movimientosIvaRC() : [];
  const vendRC = ivRC.filter(m => m.tipo === "vendido").reduce((x, m) => x + (Number(m.ivaARS) || 0), 0);
  return `<section class="panel"><div class="panel-cab"><div><h2>Compraventa de IVA entre cuentas</h2><p class="panel-sub">Hasta ${esc(mesLabel(est.hasta))}, mes a mes. Magna paga un solo IVA. Cada cuenta cubre su IVA primero con su propio crédito; si le falta y usa el crédito a favor de otra, se lo compra al <b>50 %</b>. Las cuentas son MICA (sus obras y Estructura, que comparten la Reserva fiscal), Magna y Río Colorado. El crédito que no se usa queda a favor de su cuenta.</p></div></div>
    <div class="tabla-env"><table class="tabla tabla-compacta"><thead><tr><th>Cuenta</th><th class="n">Crédito que compró</th><th class="n">Crédito que vendió</th><th class="n">Le queda a favor</th></tr></thead><tbody>
      ${c.saldos.map(x => `<tr><td><b>${esc(x.nombre)}</b></td><td class="n">${a(x.compro)}</td><td class="n">${a(x.vendio)}</td><td class="n">${a(x.favor)}</td></tr>`).join("")}
    </tbody></table></div>
    ${pares.length ? `<div class="tabla-env" style="margin-top:12px"><table class="tabla tabla-compacta"><thead><tr><th>Compra</th><th>Vende</th><th class="n">Crédito usado</th><th class="n ocultar-movil">Ya registrado</th><th class="n ocultar-movil">Falta</th><th class="n">Paga (50 %)</th><th><span class="sr">Acción</span></th></tr></thead><tbody>
      ${pares.map((p, i) => `<tr><td>${esc(p.deNombre)}${p.origenes && p.origenes.length ? `<small class="mute" style="display:block">Usó: ${p.origenes.map(o => `${esc(o.nombre)} ${esc(fmtARS(o.corresponde))}`).join(" · ")}</small>` : ""}</td><td>${esc(p.aNombre)}</td><td class="n">${a(p.corresponde)}</td><td class="n ocultar-movil">${a(p.hecho)}</td><td class="n ocultar-movil">${p.falta < -1 ? `<span class="tag">${esc(fmtARS(-p.falta))} de más</span>` : a(Math.max(0, p.falta))}</td><td class="n"><b>${a(p.precio)}</b></td>
        <td class="n">${p.falta > 1 ? `<button class="btn btn-sec btn-chico" data-comp="${i}">Registrar</button>` : `<span class="tag tag-ok">Al día</span>`}</td></tr>`).join("")}
    </tbody></table></div>` : `<div class="vacio" style="margin-top:12px">Hasta ${esc(mesLabel(est.hasta))} ninguna cuenta usó crédito de otra: cada una cubrió su IVA con lo suyo${c.saldos.some(x => x.favor > 1) ? ", y el crédito que sobra queda a favor" : ""}.</div>`}
    <p class="panel-sub" style="margin-top:10px">Al registrar, la cuenta que compra le paga a la que vende el 50 % del crédito que usó. Cuando compra MICA, paga cada obra que usó el crédito, en principio de lo que reservó para IVA: su IVA a pagar baja, el otro 50 % vuelve a su bolsillo y suma en su resultado como «Ahorro por IVA comprado». Magna paga desde su bolsillo. Si compra o vende Río Colorado, la plata sale o entra de su fondo: cargalo también en esa app («Movimiento de IVA»).${ivRC.length ? ` En Río Colorado hay ${ivRC.length} movimiento${ivRC.length === 1 ? "" : "s"} de IVA cargado${ivRC.length === 1 ? "" : "s"}, con ${esc(fmtARS(vendRC))} de IVA vendido.` : ""}</p>
  </section>`;
}

function modalCompraventa(par) {
  if (par.de === "MICA" && par.origenes && par.origenes.some(o => o.falta > 0.5)) return modalCompraMica(par);
  const lugar = c => (c === "MICA" ? "Magna · Reserva fiscal" : c === "MAGNA" ? "el bolsillo de Magna" : "el fondo de Río Colorado");
  const md = modal("Registrar compra de IVA", `<form class="form" id="cp-f" novalidate>
    <p class="mute" style="margin:0"><b>${esc(par.deNombre)}</b> usó crédito fiscal de <b>${esc(par.aNombre)}</b> y le paga el 50 %. Sale de ${esc(lugar(par.de))} y va a ${esc(lugar(par.a))}.</p>
    <div class="fila fila-movil-2">
      <div class="campo"><label for="cp-fecha">Fecha</label><input type="date" id="cp-fecha" value="${hoyISO()}"></div>
      <div class="campo"><label for="cp-credito">Crédito usado, en pesos</label><input id="cp-credito" class="monto" inputmode="decimal" value="${esc(fmtMiles(Math.max(0, par.falta)))}"></div>
      <div class="campo"><label>Se paga (50 %)</label><div class="equivalencia"><b id="cp-precio">${esc(fmtARS(Math.max(0, par.falta) * MI.PRECIO))}</b></div></div>
      <div class="campo"><label for="cp-mep">Dólar MEP del día</label><input id="cp-mep" inputmode="decimal"><div class="hint" id="cp-mep-hint">Buscando…</div></div>
    </div>
    ${par.de === "MICA" && M.saldoBolsillo("RESERVA").ars < par.precio - 1 ? `<div class="aviso" style="margin:0">${ICONOS.alerta}<div>Magna · Reserva fiscal tiene ${esc(fmtARS(M.saldoBolsillo("RESERVA").ars))}: no alcanza. Primero reservá el IVA de las obras desde Impuestos.</div></div>` : ""}
    ${par.a === "RC" || par.de === "RC" ? `<div class="aviso aviso-info" style="margin:0">${ICONOS.alerta}<div>Después cargalo en la app de Río Colorado: Movimiento de IVA → «${par.a === "RC" ? "Vendido a otro proyecto" : "Comprado a otro proyecto"}», con el mismo crédito.</div></div>` : ""}
    <div class="form-pie"><button class="btn btn-pri" type="submit">Registrar</button><button class="btn btn-sec" type="button" data-cerrar>Cancelar</button></div>
  </form>`, { ancho: 700 });
  $("#cp-credito", md).addEventListener("input", () => { $("#cp-precio", md).textContent = fmtARS((parseMonto($("#cp-credito", md).value) || 0) * MI.PRECIO); });
  mepEn(md, "cp");
  $("#cp-f", md).addEventListener("submit", e => {
    e.preventDefault();
    const fecha = $("#cp-fecha", md).value, credito = parseMonto($("#cp-credito", md).value), cot = parseMonto($("#cp-mep", md).value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return toast("Falta la fecha.", "error");
    if (!(credito > 0)) return toast("Cargá el crédito usado.", "error");
    if (!(cot > 0)) return toast("Falta el dólar MEP del día.", "error");
    const m = MI.movimientoCompraventa(par, { fecha, credito, cotizacion: cot });
    m.creadoPor = app.usuario.socio; m.creadoEl = new Date().toISOString();
    if (!guardar("movimientos", m)) return;
    cerrarModal();
    toast(`Compra de IVA registrada · ${fmtARS(m.montoARS)} por ${fmtARS(credito)} de crédito`);
  });
}

/* Compra de MICA (v21): cada obra que usó el crédito paga su parte, desde su reserva de IVA, su bolsillo o Estructura. */
function modalCompraMica(par) {
  const filas = par.origenes.filter(o => o.falta > 0.5).map(o => {
    const p = M.proyecto(o.origen);
    return { ...o, fuente: MI.fuentesDe(o)[0], reservado: p && !o.cerrado ? I.reservaProyecto(p).reservado : 0 };
  });
  const lugar = par.a === "MAGNA" ? "al bolsillo de Magna" : "al fondo de Río Colorado";
  const md = modal("Registrar compra de IVA", `<form class="form" id="cp-f" novalidate>
    <p class="mute" style="margin:0">MICA usó crédito fiscal de <b>${esc(par.aNombre)}</b> y le paga el 50 % ${esc(lugar)}. Paga cada obra que usó el crédito: su IVA a pagar baja por todo el crédito y lo que no paga (el otro 50 %) es su ahorro.</p>
    <div class="tabla-env"><table class="tabla tabla-compacta tabla-reparto"><thead><tr><th>Usó el crédito</th><th class="n">Crédito, en pesos</th><th>Paga desde</th><th class="n">Paga (50 %)</th></tr></thead><tbody>
      ${filas.map((f, i) => `<tr><td>${esc(f.nombre)}${f.cerrado ? `<small class="mute" style="display:block">Cerrado: no se le imputa.</small>` : ""}</td>
        <td class="n"><input class="input monto" inputmode="decimal" data-rc="${i}" aria-label="Crédito que usó ${esc(f.nombre)}" value="${esc(fmtMiles(f.falta))}"></td>
        <td><select class="input" data-rf="${i}" aria-label="De dónde paga ${esc(f.nombre)}">${MI.fuentesDe(f).map(k => `<option value="${k}"${k === f.fuente ? " selected" : ""}>${esc(MI.FUENTES[k])}</option>`).join("")}</select><div class="hint" data-rh="${i}"></div></td>
        <td class="n"><b data-rp="${i}"></b></td></tr>`).join("")}
      <tr class="total"><td>Total</td><td class="n" id="cp-tcred"></td><td></td><td class="n" id="cp-tpaga"></td></tr>
    </tbody></table></div>
    <div class="fila fila-movil-2">
      <div class="campo"><label for="cp-fecha">Fecha</label><input type="date" id="cp-fecha" value="${hoyISO()}"></div>
      <div class="campo"><label for="cp-mep">Dólar MEP del día</label><input id="cp-mep" inputmode="decimal"><div class="hint" id="cp-mep-hint">Buscando…</div></div>
    </div>
    <div id="cp-avisos"></div>
    ${par.a === "RC" ? `<div class="aviso aviso-info" style="margin:0">${ICONOS.alerta}<div>Después cargalo en la app de Río Colorado: Movimiento de IVA → «Vendido a otro proyecto», con el crédito total.</div></div>` : ""}
    <div class="form-pie"><button class="btn btn-pri" type="submit">Registrar</button><button class="btn btn-sec" type="button" data-cerrar>Cancelar</button></div>
  </form>`, { ancho: 820 });
  const leer = () => filas.map((f, i) => ({ ...f, credito: parseMonto($(`[data-rc="${i}"]`, md).value) || 0, fuente: $(`[data-rf="${i}"]`, md).value }));
  const pinta = () => {
    const rs = leer();
    let tc = 0, tp = 0, deReserva = 0;
    const avisos = [];
    rs.forEach((f, i) => {
      const paga = f.credito * MI.PRECIO;
      tc += f.credito; tp += paga;
      $(`[data-rp="${i}"]`, md).textContent = fmtARS(paga);
      const h = { reserva: "El otro 50 % vuelve a su bolsillo.", bolsillo: "Su reserva de IVA queda con sobrante.", estructura: "La obra ahorra todo el crédito.", general: "No cambia los números de la obra." }[f.fuente] || "";
      $(`[data-rh="${i}"]`, md).textContent = h;
      if (f.fuente === "reserva" || f.fuente === "general") deReserva += f.fuente === "reserva" ? f.credito : paga;
      if (f.fuente === "reserva" && f.reservado < f.credito - 1) avisos.push(`<b>${esc(f.nombre)}</b> tiene reservado ${esc(fmtARS(f.reservado))} y con su reserva se mueven ${esc(fmtARS(f.credito))} (el pago y el ahorro). Reservá primero desde Impuestos o elegí «Bolsillo de la obra».`);
      if (f.fuente === "bolsillo") { const sb = M.saldoBolsillo(f.origen).ars; if (sb < paga - 1) avisos.push(`El bolsillo de <b>${esc(f.nombre)}</b> tiene ${esc(fmtARS(sb))}.`); }
    });
    const sr = M.saldoBolsillo("RESERVA").ars;
    if (deReserva > sr + 1) avisos.push(`Magna · Reserva fiscal tiene ${esc(fmtARS(sr))} y salen ${esc(fmtARS(deReserva))}.`);
    $("#cp-tcred", md).innerHTML = `<b>${esc(fmtARS(tc))}</b>`;
    $("#cp-tpaga", md).innerHTML = `<b>${esc(fmtARS(tp))}</b>`;
    $("#cp-avisos", md).innerHTML = avisos.length ? `<div class="aviso" style="margin:0">${ICONOS.alerta}<div>${avisos.join("<br>")}</div></div>` : "";
    return rs;
  };
  md.addEventListener("input", pinta);
  md.addEventListener("change", pinta);
  pinta();
  mepEn(md, "cp");
  $("#cp-f", md).addEventListener("submit", e => {
    e.preventDefault();
    const rs = pinta();
    const fecha = $("#cp-fecha", md).value, cot = parseMonto($("#cp-mep", md).value);
    const total = rs.reduce((x, f) => x + f.credito, 0);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return toast("Falta la fecha.", "error");
    if (!(total > 0)) return toast("Cargá el crédito que usó cada obra.", "error");
    if (total > par.falta + 1) return toast(`Es más de lo que falta registrar (${fmtARS(par.falta)}).`, "error");
    if (!(cot > 0)) return toast("Falta el dólar MEP del día.", "error");
    const movs = MI.movimientosCompraMica(par, { fecha, cotizacion: cot, reparto: rs });
    const bloq = movs.map(m => CE.cerradoQueToca("movimientos", m)).find(Boolean);
    if (bloq) return toast(CE.mensaje(bloq), "error");
    const quien = app.usuario.socio, cuando = new Date().toISOString();
    for (const m of movs) { m.creadoPor = quien; m.creadoEl = cuando; if (!guardar("movimientos", m)) return; }
    cerrarModal();
    toast(`Compra de IVA registrada · ${fmtARS(total * MI.PRECIO)} por ${fmtARS(total)} de crédito`);
  });
}

/* Dólar MEP de la fecha del formulario (prefijo de los ids: cp, pg). */
function mepEn(md, pre) {
  const buscar = async () => {
    const r = await cotizacionMEP($(`#${pre}-fecha`, md).value);
    if (r) { $(`#${pre}-mep`, md).value = fmtMiles(r.valor); $(`#${pre}-mep-hint`, md).textContent = r.aproximada ? "Sin dato para esa fecha: se usó la de hoy." : "MEP de esa fecha."; }
    else $(`#${pre}-mep-hint`, md).textContent = "No se pudo consultar. Cargala a mano.";
  };
  $(`#${pre}-fecha`, md).addEventListener("change", buscar);
  buscar();
}

function modalPagoIva(f) {
  const md = modal(`Pagarle a ${f.nombre}`, `<form class="form" id="pg-f" novalidate>
    <p class="mute" style="margin:0">${esc(f.nombre)} aportó ${esc(fmtARS(f.credito))} de crédito fiscal en compras de Magna que pagó con su plata. Magna vendió ${esc(fmtARS(f.vendido))} de ese crédito y le toca el 50 %. Sale del bolsillo de Magna y queda saldado.</p>
    <div class="fila fila-movil-2">
      <div class="campo"><label for="pg-fecha">Fecha</label><input type="date" id="pg-fecha" value="${hoyISO()}"></div>
      <div class="campo"><label for="pg-monto">Monto en pesos</label><input id="pg-monto" class="monto" inputmode="decimal" value="${esc(fmtMiles(f.falta))}"></div>
      <div class="campo"><label for="pg-mep">Dólar MEP del día</label><input id="pg-mep" inputmode="decimal"><div class="hint" id="pg-mep-hint">Buscando…</div></div>
    </div>
    ${M.saldoBolsillo("MAGNA").ars < f.falta - 1 ? `<div class="aviso" style="margin:0">${ICONOS.alerta}<div>El bolsillo de Magna tiene ${esc(fmtARS(M.saldoBolsillo("MAGNA").ars))}.</div></div>` : ""}
    <div class="form-pie"><button class="btn btn-pri" type="submit">Pagar</button><button class="btn btn-sec" type="button" data-cerrar>Cancelar</button></div>
  </form>`, { ancho: 620 });
  mepEn(md, "pg");
  $("#pg-f", md).addEventListener("submit", e => {
    e.preventDefault();
    const fecha = $("#pg-fecha", md).value, monto = parseMonto($("#pg-monto", md).value), cot = parseMonto($("#pg-mep", md).value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return toast("Falta la fecha.", "error");
    if (!(monto > 0)) return toast("Cargá el monto.", "error");
    if (!(cot > 0)) return toast("Falta el dólar MEP del día.", "error");
    const m = MI.movimientoPagoIva(f.quien, { fecha, montoARS: monto, cotizacion: cot });
    m.creadoPor = app.usuario.socio; m.creadoEl = new Date().toISOString();
    if (!guardar("movimientos", m)) return;
    cerrarModal();
    toast(`Pago a ${f.nombre} registrado · ${fmtARS(monto)}`);
  });
}

/* ---------- planilla completa ---------- */
function panelPlanilla() {
  return `<section class="panel"><div class="panel-cab"><div><h2>Planilla completa para la contadora</h2><p class="panel-sub">Lo mismo que la planilla de siempre, pero de toda Magna: suma las compras de Río Colorado${RC.hayDatos() ? "" : " (todavía sin leer)"} y las compras propias, con una columna «Origen» y una hoja de IVA por origen. Usa los meses elegidos arriba.</p></div>
    <div class="cab-acciones"><button class="btn btn-pri btn-chico" id="mi-planilla">${ICONOS.descargar}Descargar planilla</button></div></div></section>`;
}

/* ---------- eventos ---------- */
function cablear(el) {
  const cambiaMes = () => {
    const d = $("#mi-desde", el).value, h = $("#mi-hasta", el).value;
    if (!/^\d{4}-\d{2}$/.test(d) || !/^\d{4}-\d{2}$/.test(h)) return;
    if (d > h) return toast("El mes «desde» tiene que ser anterior o igual al «hasta».", "error");
    est.desde = d; est.hasta = h; app.refrescar();
  };
  $("#mi-desde", el).addEventListener("change", cambiaMes);
  $("#mi-hasta", el).addEventListener("change", cambiaMes);
  $("#rc-conectar", el).addEventListener("click", async () => {
    est.cargando = true; app.refrescar();
    try { await RC.conectar(true); toast("Río Colorado actualizado"); }
    catch (e) { toast(e.message, "error"); }
    finally { est.cargando = false; app.refrescar(); }
  });
  $("#rc-archivo", el).addEventListener("change", async e => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    try { RC.desdeRespaldo(await f.text()); toast("Respaldo de Río Colorado cargado"); app.refrescar(); }
    catch (err) { toast(err.message || "No se pudo leer el archivo.", "error"); }
  });
  const be = $("#rc-ejemplo", el);
  if (be) be.addEventListener("click", () => { RC.ejemplo(); app.refrescar(); });
  const bo = $("#rc-olvidar", el);
  if (bo) bo.addEventListener("click", async () => { await RC.salirRC(); toast("Se borró lo leído de Río Colorado en este dispositivo"); app.refrescar(); });
  const pares = MI.compraventa(est.hasta).pares.filter(p => Math.abs(p.corresponde) > 1 || Math.abs(p.hecho) > 1);
  $$("[data-comp]", el).forEach(b => b.addEventListener("click", () => modalCompraventa(pares[Number(b.dataset.comp)])));
  const cm = MI.creditoMagnaPorQuien(est.hasta);
  $$("[data-pagar]", el).forEach(b => b.addEventListener("click", () => modalPagoIva(cm.filas[Number(b.dataset.pagar)])));
  // Simulador: se recalcula sin redibujar la pantalla.
  const sim = () => { const r = $("#sim-res", el); if (r) r.innerHTML = resultadoSim(); };
  const sp = $("#sim-p", el), sn = $("#sim-n", el), sa = $("#sim-a", el);
  if (sp) {
    sp.addEventListener("change", () => { est.sim.proyecto = sp.value; sim(); });
    sa.addEventListener("change", () => { est.sim.alicuota = Number(sa.value); sim(); });
    sn.addEventListener("input", () => { est.sim.neto = sn.value; sim(); });
    sn.addEventListener("blur", () => { const v = parseMonto(sn.value); if (v > 0) { sn.value = fmtMiles(v); est.sim.neto = sn.value; } });
  }
  $("#mi-planilla", el).addEventListener("click", async ev => {
    if (M.mesesEntre(est.desde, est.hasta).length > 24) return toast("Elegí hasta 24 meses por planilla.", "error");
    const b = ev.currentTarget; b.disabled = true;
    try {
      const r = await CT.exportarContadora(est.desde, est.hasta, M.socioNombre(app.usuario.socio), { rc: RC.hayDatos() ? RC.comprasRC() : [], porOrigen: MI.filasPorOrigen(est.desde, est.hasta) });
      toast(`Planilla descargada · ${r.compras} compras con factura, ${r.ventas} ventas, ${r.sinFactura} sin factura`);
    } catch (err) { console.error(err); toast("No se pudo generar la planilla. Revisá la conexión.", "error"); }
    finally { b.disabled = false; }
  });
}
