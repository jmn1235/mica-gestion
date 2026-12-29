/* =========================================================
   IVA de toda Magna Desarrollos SRL, por origen.
   Orígenes: cada proyecto de MICA, MICA · Estructura, Magna
   (propio, con la Reserva fiscal) y Río Colorado.
   - Mes a mes: débito, crédito, retenciones y percepciones de IVA
     (pagos a cuenta) y el saldo de Magna, con el saldo a favor que
     pasa al mes siguiente (técnico y de libre disponibilidad).
   - Pagos a cuenta de IIBB y de Ganancias que vienen en las
     facturas (percepciones) y en los cobros (retenciones).
   - Compraventa de IVA entre cuentas (desde la v20): MICA (todas
     sus obras y Estructura, que comparten la Reserva fiscal), Magna
     y Río Colorado. La cuenta que tiene IVA a pagar usa el crédito
     a favor de otra y se lo paga al 50 %.
   - IVA hoy y simulador «¿Me conviene facturar?».
   - Crédito de Magna por quién lo aportó: a cada uno le toca el 50 %
     de su crédito que se vendió; se le paga y queda saldado.
   Todo en pesos (el IVA es en pesos).
   ========================================================= */
import { S } from "./db.js";
import * as M from "./modelo.js";
import * as I from "./impuestos.js";
import { comprasRC, hayDatos } from "./rioColorado.js";
import { origenDe } from "./contadora.js";
import { mesLabel, hoyISO, fmtARS } from "./ui.js";

const n = v => Number(v) || 0;
const r2 = v => Math.round(n(v) * 100) / 100;

/* Orígenes, en orden. compensa: participa de la compensación entre proyectos. */
export function origenes(conRC = hayDatos()) {
  const out = M.proyectosOrdenados().map(p => ({ id: p.id, nombre: "MICA · " + p.nombre, tipo: "mica", compensa: true, estado: p.estado }));
  out.push({ id: "ESTRUCTURA", nombre: "MICA · Estructura", tipo: "estructura", compensa: true });
  out.push({ id: "MAGNA", nombre: "Magna (propio)", tipo: "magna", compensa: false });
  if (conRC) out.push({ id: "RC", nombre: "Río Colorado", tipo: "rc", compensa: true });
  return out;
}
export const nombreOrigen = id => (id === "RC" ? "Río Colorado" : origenDe(id));

const vacio = () => ({ debito: 0, credito: 0, ret: 0, iibb: 0, gan: 0 });

/* Mapa origen → mes → importes. */
export function porOrigenYMes(conRC = hayDatos()) {
  const out = {};
  const celda = (o, mes) => { if (!mes) return null; out[o] = out[o] || {}; return (out[o][mes] = out[o][mes] || vacio()); };
  // IVA de los proyectos: el mismo cálculo de la pantalla Impuestos.
  S.proyectos.forEach(p => {
    const iva = I.ivaProyecto(p);
    iva.meses.forEach(x => { const c = celda(p.id, x.mes); c.debito += x.debito; c.credito += x.credito; c.ret += x.ret; });
  });
  S.movimientos.forEach(m => {
    const mes = M.mesDe(m);
    // Retención suelta que descontó el banco (v22): pago a cuenta de su origen (una obra, Estructura o Magna).
    if (m.clase === "retsuelta") {
      const c = celda(m.origenRet === "ESTRUCTURA" || M.proyecto(m.origenRet) ? m.origenRet : "MAGNA", mes);
      (m.retenciones || []).forEach(l => { const k = { iva: "ret", iibb: "iibb", gan: "gan" }[l.imp]; if (k) c[k] += n(l.importe); });
      return;
    }
    const esProy = !!M.proyecto(m.bolsillo);
    const fijo = m.bolsillo === "ESTRUCTURA" ? "ESTRUCTURA" : (m.bolsillo === "MAGNA" || m.bolsillo === "RESERVA") ? "MAGNA" : null;
    const o = esProy ? m.bolsillo : fijo;
    if (!o) return;
    if (M.esCosto(m)) {
      const c = celda(o, mes);
      if (!esProy) {
        if (m.fiscal === "A") c.credito += n(m.ivaARS);
        c.ret += n(m.percIVA);
      }
      c.iibb += n(m.percIIBB); c.gan += n(m.percGan);
    }
    if (M.esVenta(m) && esProy) {
      const c = celda(o, mes);
      c.iibb += n(m.retIIBB); c.gan += n(m.retGan);
    }
  });
  if (conRC) comprasRC().forEach(cp => {
    const c = celda("RC", cp.fecha.slice(0, 7));
    if (cp.letra === "A") c.credito += cp.iva;
    c.ret += cp.percIVA; c.iibb += cp.percIIBB; c.gan += cp.percGan;
  });
  return out;
}

/* Meses con datos, ordenados. */
function mesesDe(mapa) {
  const s = new Set();
  Object.values(mapa).forEach(o => Object.keys(o).forEach(m => s.add(m)));
  return Array.from(s).sort();
}

/* IVA de Magna mes a mes, con los saldos a favor que pasan de un mes al otro.
   Saldo técnico: débito − crédito (si da negativo, queda a favor para el mes siguiente).
   Libre disponibilidad: retenciones y percepciones de IVA, que bajan lo que queda a pagar. */
export function mensual(conRC = hayDatos()) {
  const mapa = porOrigenYMes(conRC);
  const meses = mesesDe(mapa);
  const totales = {};
  meses.forEach(mes => {
    const t = vacio();
    Object.values(mapa).forEach(o => { const c = o[mes]; if (c) Object.keys(t).forEach(k => { t[k] += c[k]; }); });
    totales[mes] = t;
  });
  return { meses, filas: cadena(totales), mapa };
}

/* Cadena de saldos mes a mes a partir de los totales de cada mes (débito, crédito, retenciones). */
function cadena(totales) {
  const meses = Object.keys(totales).sort();
  let favorTec = 0, favorLibre = 0;
  return meses.map(mes => {
    const t = Object.assign(vacio(), totales[mes]);
    const tecAnt = favorTec, libreAnt = favorLibre;
    let tec = t.debito - t.credito - favorTec;
    favorTec = tec < 0 ? -tec : 0;
    tec = Math.max(0, tec);
    let pagar = tec - t.ret - favorLibre;
    favorLibre = pagar < 0 ? Math.min(-pagar, t.ret + libreAnt) : 0;
    pagar = Math.max(0, pagar);
    return { mes, ...t, tecAnt, libreAnt, saldoMes: t.debito - t.credito - t.ret, pagar: r2(pagar), favorTec: r2(favorTec), favorLibre: r2(favorLibre) };
  });
}

/* ---------- IVA hoy ----------
   Si el mes en curso cerrara hoy: lo que se pagaría, lo que queda a favor y cuánto
   se puede facturar todavía sin pagar IVA (lo que queda a favor, dividido por la alícuota). */
const mesSig = mes => { const [a, m] = mes.split("-").map(Number); return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`; };
export function ivaHoy(alicuota = 21, conRC = hayDatos()) {
  const men = mensual(conRC);
  const mes = hoyISO().slice(0, 7);
  const ant = men.filas.filter(f => f.mes < mes).pop();
  const f = men.filas.find(x => x.mes === mes) || { mes, debito: 0, credito: 0, ret: 0, pagar: 0, favorTec: ant ? ant.favorTec : 0, favorLibre: ant ? ant.favorLibre : 0, tecAnt: ant ? ant.favorTec : 0, libreAnt: ant ? ant.favorLibre : 0 };
  const favor = r2(f.favorTec + f.favorLibre);
  return { mes, ...f, favor, netoSinPagar: alicuota > 0 ? r2(favor / (alicuota / 100)) : 0 };
}

/* ---------- ¿Me conviene facturar? ----------
   Suma una factura de un proyecto (cuenta MICA) al mes elegido y vuelve a hacer el cálculo
   mes a mes por cuenta. La diferencia dice cuánto va a ARCA, cuánto cubre el crédito propio
   de MICA y cuánto el de otras cuentas (que se paga al 50 %). */
export function simular({ proyecto, neto, alicuota, cuando = "este" }, conRC = hayDatos()) {
  const p = M.proyecto(proyecto);
  const mapa = porOrigenYMes(conRC);
  const hoy = hoyISO().slice(0, 7);
  const mes = cuando === "proximo" ? mesSig(hoy) : hoy;
  const D = r2(n(neto) * n(alicuota) / 100);
  const R = r2(D * n(((p || {}).retenciones || {}).iva) / 100);
  const sin = motor(mapa), con = motor(mapa, null, { mes, cuenta: "MICA", debito: D, ret: R });
  const arca = r2(Math.max(0, con.arca - sin.arca));
  const propio = (con.propio.MICA || 0) - (sin.propio.MICA || 0);
  const deMica = r2(Math.max(0, propio - R));
  const deOtras = r2(Object.keys(con.pares).filter(k => k.startsWith("MICA>")).reduce((a, k) => a + con.pares[k] - (sin.pares[k] || 0), 0));
  const compra = r2(deOtras * PRECIO);
  return { proyecto: p, mes, D, R, arca, deMica, deOtras, compra, sale: r2(arca + compra), cadaCien: D > 0 ? r2((arca + compra) / D * 100) : 0 };
}
export const PRECIO = 0.5;

/* Totales por origen en un rango de meses. */
export function totalesPorOrigen(desde, hasta, conRC = hayDatos()) {
  const mapa = porOrigenYMes(conRC);
  return origenes(conRC).map(o => {
    const t = vacio();
    Object.entries(mapa[o.id] || {}).forEach(([mes, c]) => { if (mes >= desde && mes <= hasta) Object.keys(t).forEach(k => { t[k] += c[k]; }); });
    return { ...o, ...t, saldo: t.debito - t.credito - t.ret };
  });
}

/* Compras propias de Magna en un rango de meses, según quién las pagó:
   cada socio que pagó con su plata sin reintegro, o la cuenta de Magna.
   Sirve para ver cuánto crédito fiscal aportó cada uno. */
export function comprasMagnaPorQuien(desde, hasta) {
  const por = {};
  S.movimientos.forEach(m => {
    if (!M.esCosto(m) || m.bolsillo !== "MAGNA") return;
    const mes = M.mesDe(m);
    if (mes < desde || mes > hasta) return;
    const k = m.fueraDeCaja ? M.quienPagoSinReintegro(m) : "CUENTA";
    const x = (por[k] = por[k] || { quien: k, nombre: k === "CUENTA" ? "La cuenta de Magna" : M.socioNombre(k), sinReintegro: k !== "CUENTA", facturas: 0, total: 0, iva: 0, percIVA: 0 });
    x.facturas++;
    x.total += n(m.montoARS);
    if (m.fiscal === "A") x.iva += n(m.ivaARS);
    x.percIVA += n(m.percIVA);
  });
  return Object.values(por).map(x => ({ ...x, credito: x.iva + x.percIVA })).sort((a, b) => (a.quien === "CUENTA") - (b.quien === "CUENTA") || b.credito - a.credito);
}

/* Filas para la hoja «IVA por origen» de la planilla. */
export function filasPorOrigen(desde, hasta, conRC = hayDatos()) {
  const mapa = porOrigenYMes(conRC);
  const out = [];
  mesesDe(mapa).filter(m => m >= desde && m <= hasta).forEach(mes => origenes(conRC).forEach(o => {
    const c = (mapa[o.id] || {})[mes];
    if (!c || !(c.debito || c.credito || c.ret || c.iibb || c.gan)) return;
    out.push({ mesTxt: mesLabel(mes), origen: o.nombre, debito: r2(c.debito), credito: r2(c.credito), ret: r2(c.ret), saldo: r2(c.debito - c.credito - c.ret), iibb: r2(c.iibb), gan: r2(c.gan) });
  }));
  return out;
}

/* ---------- compraventa de IVA entre cuentas (al 50 %) ----------
   Cuentas: MICA (sus obras y Estructura, que comparten la Reserva fiscal), Magna y Río Colorado.
   Con el saldo acumulado hasta el mes elegido: las cuentas con IVA a pagar usaron el crédito de
   las que tienen saldo a favor. Lo usado se reparte en proporción y se paga al 50 %. */
export const CUENTAS = [{ id: "MICA", nombre: "MICA (obras y Estructura)" }, { id: "MAGNA", nombre: "Magna" }, { id: "RC", nombre: "Río Colorado" }];
export const cuentaDe = origen => (origen === "MAGNA" || origen === "RESERVA" ? "MAGNA" : origen === "RC" ? "RC" : "MICA");
export const nombreCuenta = id => (CUENTAS.find(c => c.id === id) || {}).nombre || id;

/* Cálculo mes a mes por cuenta. Cada mes, cada cuenta cubre su IVA débito primero con su propio
   crédito (compras, retenciones y percepciones, y lo que le quedó a favor). Lo que le falta lo cubre
   el crédito que les sobra a las otras, en proporción; lo que no alcanza se paga a ARCA. Lo que
   sobra queda a favor de cada cuenta para el mes siguiente. Así un crédito cuenta como usado
   recién cuando bajó de verdad un pago a ARCA.
   extra: una factura de prueba { mes, cuenta, debito, ret } (para el simulador). */
export function motor(mapa, hasta = null, extra = null) {
  const tot = {}, porO = {};
  const celda = (mes, c) => ((tot[mes] = tot[mes] || {})[c] = tot[mes][c] || { deb: 0, cred: 0 });
  const celdaO = (mes, c, o) => { const x = ((porO[mes] = porO[mes] || {})[c] = porO[mes][c] || {}); return (x[o] = x[o] || { deb: 0, cred: 0 }); };
  Object.entries(mapa).forEach(([o, meses]) => Object.entries(meses).forEach(([mes, x]) => {
    if (hasta && mes > hasta) return;
    const t = celda(mes, cuentaDe(o)); t.deb += x.debito; t.cred += x.credito + x.ret;
    const to = celdaO(mes, cuentaDe(o), o); to.deb += x.debito; to.cred += x.credito + x.ret;
  }));
  if (extra) { const t = celda(extra.mes, extra.cuenta); t.deb += n(extra.debito); t.cred += n(extra.ret); const to = celdaO(extra.mes, extra.cuenta, "PRUEBA"); to.deb += n(extra.debito); to.cred += n(extra.ret); }
  // Quién usó el crédito dentro de la cuenta que compra: los orígenes que ese mes tenían IVA a pagar, en proporción.
  const repartir = (mes, c, v, k) => {
    const os = Object.entries((porO[mes] || {})[c] || {});
    let ws = os.map(([o, x]) => [o, Math.max(0, x.deb - x.cred)]);
    if (!ws.some(([, w]) => w > 0)) ws = os.map(([o, x]) => [o, Math.max(0, x.deb)]);
    const W = ws.reduce((a, [, w]) => a + w, 0);
    const dst = (paresO[k] = paresO[k] || {});
    if (W > 0) ws.forEach(([o, w]) => { if (w > 0) dst[o] = (dst[o] || 0) + v * w / W; });
    else dst[""] = (dst[""] || 0) + v;
  };
  const favor = {}, pares = {}, propio = {}, paresO = {};
  let arca = 0;
  Object.keys(tot).sort().forEach(mes => {
    const cs = Array.from(new Set(Object.keys(tot[mes]).concat(Object.keys(favor))));
    const falta = {}, sobra = {};
    cs.forEach(c => {
      const t = tot[mes][c] || { deb: 0, cred: 0 };
      let deb = t.deb, own = t.cred + (favor[c] || 0);
      if (own < 0) { deb -= own; own = 0; }   // notas de crédito de compras que superan el crédito
      if (deb < 0) { own -= deb; deb = 0; }
      const u = Math.min(deb, own);
      propio[c] = (propio[c] || 0) + u;
      falta[c] = deb - u; sobra[c] = own - u;
    });
    const N = cs.reduce((a, c) => a + falta[c], 0), L = cs.reduce((a, c) => a + sobra[c], 0), usado = Math.min(N, L);
    if (usado > 0) cs.forEach(d => { if (falta[d] > 0) cs.forEach(c => { if (c !== d && sobra[c] > 0) {
      const v = usado * (falta[d] / N) * (sobra[c] / L);
      pares[d + ">" + c] = (pares[d + ">" + c] || 0) + v;
      repartir(mes, d, v, d + ">" + c);
    } }); });
    cs.forEach(c => { favor[c] = sobra[c] - (L > 0 ? usado * sobra[c] / L : 0); });
    arca += N - usado;
  });
  return { pares, paresO, propio, favor, arca };
}

export function compraventa(hasta, conRC = hayDatos()) {
  const mapa = porOrigenYMes(conRC);
  const mt = motor(mapa, hasta);
  const saldos = CUENTAS.filter(c => c.id !== "RC" || conRC).map(c => ({ ...c, favor: r2(mt.favor[c.id] || 0),
    compro: r2(Object.entries(mt.pares).filter(([k]) => k.startsWith(c.id + ">")).reduce((a, [, v]) => a + v, 0)),
    vendio: r2(Object.entries(mt.pares).filter(([k]) => k.endsWith(">" + c.id)).reduce((a, [, v]) => a + v, 0)) }));
  const hechos = registradas(), hechosO = registradasPorOrigen();
  const pares = Object.entries(mt.pares).filter(([, v]) => v > 0.005).map(([k, v]) => { const [de, a] = k.split(">"); return par(de, a, v, hechos[k] || 0, mt.paresO[k], hechosO[k]); });
  // Lo registrado entre cuentas que ya no corresponden (por ejemplo, si cambió algún dato) también se muestra.
  Object.entries(hechos).forEach(([k, v]) => {
    if (pares.some(p => p.de + ">" + p.a === k)) return;
    const [de, a] = k.split(">");
    pares.push(par(de, a, 0, v));
  });
  return { hasta, saldos, pares, arca: r2(mt.arca) };
}
function par(de, a, corresponde, hecho, porO = {}, hechoO = {}) {
  const falta = r2(corresponde - hecho);
  const out = { de, deNombre: nombreCuenta(de), a, aNombre: nombreCuenta(a), corresponde: r2(corresponde), hecho: r2(hecho), falta, precio: r2(Math.max(0, falta) * PRECIO), precioCorresponde: r2(corresponde * PRECIO) };
  if (de === "MICA") out.origenes = repartoPorOrigen(porO, hechoO, falta);
  return out;
}

/* Quién de MICA usó el crédito (cada obra o Estructura) y cuánto le falta registrar a cada uno.
   Lo que falta en total se reparte según lo que le falta a cada uno. */
function repartoPorOrigen(porO = {}, hechoO = {}, faltaTotal = 0) {
  const ids = Array.from(new Set(Object.keys(porO).concat(Object.keys(hechoO)))).filter(o => o && o !== "PRUEBA" && (o === "ESTRUCTURA" || M.proyecto(o)));
  const filas = ids.map(o => {
    const p = M.proyecto(o);
    const corr = n(porO[o]), hecho = n(hechoO[o]);
    return { origen: o, nombre: p ? p.nombre : "MICA · Estructura", proyecto: !!p, cerrado: !!p && p.estado === "cerrado", corresponde: r2(corr), hecho: r2(hecho), falta: Math.max(0, corr - hecho) };
  });
  const suma = filas.reduce((x, f) => x + f.falta, 0);
  const k = suma > 0 && faltaTotal > 0 ? Math.min(1, faltaTotal / suma) : 0;
  filas.forEach(f => { f.falta = r2(f.falta * k); });
  return filas.sort((x, y) => (x.origen === "ESTRUCTURA") - (y.origen === "ESTRUCTURA") || y.corresponde - x.corresponde);
}

/* Crédito fiscal ya comprado entre cuentas, por par «compra>vende», en pesos de IVA.
   Las compensaciones viejas (antes de la v20, entre proyectos y al 100 %) se pasan a cuentas;
   las que quedaban dentro de MICA no cuentan. */
export function registradas() {
  const out = {};
  S.movimientos.forEach(m => {
    if (m.clase !== "compiva" || !m.compiva) return;
    const de = cuentaDe(m.compiva.de), a = cuentaDe(m.compiva.a);
    if (de === a) return;
    const k = de + ">" + a;
    out[k] = (out[k] || 0) + (m.compiva.credito != null ? n(m.compiva.credito) : n(m.montoARS));
  });
  return out;
}

/* Lo mismo, abierto por quién de MICA usó el crédito (desde la v21). Lo registrado antes sin ese dato queda en "". */
export function registradasPorOrigen() {
  const out = {};
  S.movimientos.forEach(m => {
    if (m.clase !== "compiva" || !m.compiva) return;
    const de = cuentaDe(m.compiva.de), a = cuentaDe(m.compiva.a);
    if (de === a) return;
    const k = de + ">" + a, o = de === "MICA" ? (m.compiva.origen || "") : "";
    const x = (out[k] = out[k] || {});
    x[o] = (x[o] || 0) + (m.compiva.credito != null ? n(m.compiva.credito) : n(m.montoARS));
  });
  return out;
}

/* De dónde paga cada obra su parte (desde la v21).
   reserva: de lo que la obra reservó para IVA en Magna · Reserva fiscal; el otro 50 % (el ahorro) vuelve a su bolsillo.
   bolsillo: del bolsillo de la obra. estructura: lo paga MICA · Estructura.
   general: de Magna · Reserva fiscal sin imputarlo a una obra (Estructura, obras cerradas, como antes de la v21). */
export const FUENTES = {
  reserva: "Reserva de IVA de la obra",
  bolsillo: "Bolsillo de la obra",
  estructura: "MICA · Estructura",
  general: "Magna · Reserva fiscal, sin imputar"
};
export const fuentesDe = f => (f.cerrado ? ["general"] : f.proyecto ? ["reserva", "bolsillo", "estructura"] : ["general", "estructura"]);
const bolsilloFuente = (fuente, origen) => (fuente === "bolsillo" ? origen : fuente === "estructura" ? "ESTRUCTURA" : "RESERVA");

/* Movimientos de una compra de MICA, una o dos por renglón del reparto:
   el pago del 50 % a la cuenta que vende y, si sale de la reserva de una obra, el ahorro que vuelve a su bolsillo.
   reparto: [{ origen, credito, fuente }]. */
export function movimientosCompraMica(par, { fecha, cotizacion, cuenta, reparto }) {
  const lote = "cv" + Date.now().toString(36);
  const usd = v => (cotizacion > 0 ? r2(v / cotizacion) : 0);
  const comun = { fecha, cotizacion, cotizacionFuente: "manual", cuenta: cuenta || (S.cuentas[0] || {}).id || "c_magna", lote, proveedor: "", imputacion: "", fiscal: "", ivaARS: 0, socio: "", tasa: null };
  const out = [];
  reparto.filter(f => n(f.credito) > 0.005).forEach(f => {
    const p = M.proyecto(f.origen);
    const imputa = !!p && f.fuente !== "general";
    const quien = p ? p.nombre : "MICA · Estructura";
    const credito = r2(f.credito), monto = r2(credito * PRECIO);
    const src = bolsilloFuente(f.fuente, f.origen);
    const pago = Object.assign({}, comun, {
      montoARS: monto, montoUSD: usd(monto), clase: "compiva",
      compiva: { de: "MICA", a: par.a, credito, pct: PRECIO * 100, origen: f.origen, proyecto: imputa ? p.id : "", fuente: f.fuente },
      concepto: `Compra de IVA: ${quien} usó ${fmtARS(credito)} de crédito fiscal de ${par.aNombre} y le paga el 50 %`,
      notas: `Compraventa de IVA entre cuentas de Magna, al 50 % · paga: ${FUENTES[f.fuente] || f.fuente}`
    }, par.a === "RC" ? { tipo: "egreso", bolsillo: src, destino: "" } : { tipo: "pase", bolsillo: src, destino: bolsilloCuenta(par.a) });
    out.push(pago);
    if (imputa && f.fuente === "reserva") out.push(Object.assign({}, comun, {
      tipo: "pase", bolsillo: "RESERVA", destino: p.id, clase: "ahorroiva", montoARS: r2(credito - monto), montoUSD: usd(credito - monto),
      ahorroiva: { credito, a: par.a },
      concepto: `Ahorro por IVA comprado a ${par.aNombre}: vuelve de la reserva al bolsillo de ${quien}`,
      notas: `El IVA que ya no se paga a ARCA (${fmtARS(credito)}) menos lo que se le pagó a ${par.aNombre} (50 %)`
    }));
  });
  return out;
}

/* Movimiento que registra una compraventa: la cuenta que compra le paga a la que vende el 50 % del crédito.
   MICA paga y cobra desde Magna · Reserva fiscal (ahí está apartado su IVA); Magna, desde su bolsillo;
   Río Colorado, desde afuera (su fondo): entra o sale de la cuenta del banco. */
const bolsilloCuenta = c => (c === "MICA" ? "RESERVA" : c === "MAGNA" ? "MAGNA" : "");
export function movimientoCompraventa(p, { fecha, credito, cotizacion, cuenta }) {
  const monto = r2(n(credito) * PRECIO);
  const base = {
    fecha, montoARS: monto, cotizacion, cotizacionFuente: "manual", montoUSD: cotizacion > 0 ? r2(monto / cotizacion) : 0,
    cuenta: cuenta || (S.cuentas[0] || {}).id || "c_magna", clase: "compiva", compiva: { de: p.de, a: p.a, credito: r2(credito), pct: PRECIO * 100 },
    concepto: `Compra de IVA: ${p.deNombre} usó ${fmtARS(credito)} de crédito fiscal de ${p.aNombre} y le paga el 50 %`,
    notas: "Compraventa de IVA entre cuentas de Magna, al 50 %",
    proveedor: "", imputacion: "", fiscal: "", ivaARS: 0, socio: "", tasa: null
  };
  if (p.de === "RC") return Object.assign(base, { tipo: "ingreso", bolsillo: bolsilloCuenta(p.a), destino: "" });
  if (p.a === "RC") return Object.assign(base, { tipo: "egreso", bolsillo: bolsilloCuenta(p.de), destino: "" });
  return Object.assign(base, { tipo: "pase", bolsillo: bolsilloCuenta(p.de), destino: bolsilloCuenta(p.a) });
}

/* ---------- crédito de Magna por quién lo aportó ----------
   El crédito de Magna sale de sus compras: las que pagó un socio con su plata, sin reintegro,
   y las que pagó la cuenta de Magna. Lo que Magna vendió se reparte en proporción a lo que
   aportó cada uno, y a cada socio le toca el 50 % (el precio). Lo de la cuenta queda en Magna. */
export function creditoMagnaPorQuien(hasta) {
  const aportes = comprasMagnaPorQuien("0000-00", hasta).filter(x => x.credito > 0.005);
  const total = aportes.reduce((a, x) => a + x.credito, 0);
  const vendido = Object.entries(registradas()).filter(([k]) => k.endsWith(">MAGNA")).reduce((a, [, v]) => a + v, 0);
  const pagado = q => S.movimientos.filter(m => m.clase === "pagoiva" && m.socio === q).reduce((a, m) => a + n(m.montoARS), 0);
  const filas = aportes.map(x => {
    const vend = total > 0 ? vendido * x.credito / total : 0;
    const corr = vend * PRECIO;
    const pag = x.quien === "CUENTA" ? 0 : pagado(x.quien);
    return { quien: x.quien, nombre: x.nombre, sinReintegro: x.sinReintegro, credito: r2(x.credito), vendido: r2(vend), corresponde: r2(corr), pagado: r2(pag), falta: x.quien === "CUENTA" ? 0 : r2(corr - pag) };
  });
  return { filas, total: r2(total), vendido: r2(vendido) };
}

/* Pago a un socio de su parte del IVA vendido: sale del bolsillo de Magna y queda saldado. */
export function movimientoPagoIva(quien, { fecha, montoARS, cotizacion, cuenta }) {
  return {
    tipo: "egreso", clase: "pagoiva", bolsillo: "MAGNA", destino: "", socio: quien, fecha,
    montoARS: r2(montoARS), cotizacion, cotizacionFuente: "manual", montoUSD: cotizacion > 0 ? r2(montoARS / cotizacion) : 0,
    cuenta: cuenta || (S.cuentas[0] || {}).id || "c_magna",
    concepto: `Pago a ${M.socioNombre(quien)} por su crédito de IVA vendido (50 %)`, notas: "Crédito fiscal que aportó en compras de Magna pagadas con su plata, sin reintegro",
    proveedor: "", imputacion: "", fiscal: "", ivaARS: 0, tasa: null
  };
}
