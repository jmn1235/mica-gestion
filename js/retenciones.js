/* =========================================================
   Retenciones y percepciones (desde la versión 22).
   - Retención: la que hace el cliente al pagar. Va en el cobro, una
     línea por retención (campo «retenciones»). Los totales retGan,
     retIVA, retIIBB y retOtras salen de la suma de las líneas.
   - Percepción: la que viene en una factura de compra (percIVA,
     percIIBB y percGan del gasto).
   - Retención suelta: la que descuenta el banco, sin cobro ni compra
     (movimiento «retsuelta»: sale de Magna · Reserva fiscal y no es gasto).
   Son pagos a cuenta: no son costo ni bajan el resultado.
   El contribuyente es Magna: ahí se descuentan. Cada una guarda su
   origen (proyecto, Estructura, Magna o Río Colorado), así los totales
   por nivel no cuentan nada dos veces.
   Los cobros viejos, que solo tienen totales, NO se reescriben: sus
   líneas se arman al leerlos, con el certificado «a completar».
   ========================================================= */
import { S } from "./db.js";
import * as M from "./modelo.js";
import * as MI from "./magnaIva.js";
import { comprasRC, hayDatos } from "./rioColorado.js";
import { formatoCuit } from "./contadora.js";
import { hoyISO, mesLabel } from "./ui.js";

const n = v => Number(v) || 0;
const r2 = v => Math.round((n(v) + Number.EPSILON) * 100) / 100;

export const IMPUESTOS = [
  { id: "iva", nombre: "IVA", campo: "retIVA", perc: "percIVA" },
  { id: "iibb", nombre: "Ingresos Brutos", campo: "retIIBB", perc: "percIIBB" },
  { id: "gan", nombre: "Ganancias", campo: "retGan", perc: "percGan" },
  { id: "suss", nombre: "SUSS (cargas sociales)", campo: "retOtras" },
  { id: "otra", nombre: "Otra", campo: "retOtras" }
];
export const nombreImp = id => (IMPUESTOS.find(x => x.id === id) || {}).nombre || id;
export const PROVINCIAS = ["Catamarca", "Buenos Aires", "CABA", "Chaco", "Chubut", "Córdoba", "Corrientes", "Entre Ríos", "Formosa", "Jujuy", "La Pampa", "La Rioja", "Mendoza", "Misiones", "Neuquén", "Río Negro", "Salta", "San Juan", "San Luis", "Santa Cruz", "Santa Fe", "Santiago del Estero", "Tierra del Fuego", "Tucumán"];
export const opcionesProvincia = (sel = "", vacio = "Sin indicar") => `<option value="">${vacio}</option>` + PROVINCIAS.map(p => `<option${p === sel ? " selected" : ""}>${p}</option>`).join("");

/* ---------- líneas de un cobro ---------- */
export const tieneRetenciones = m => IMPUESTOS.some(x => n(m[x.campo]));
/* Líneas guardadas o, si el cobro es viejo, una por impuesto con el certificado «a completar». */
export function lineasDe(m) {
  if (Array.isArray(m.retenciones) && m.retenciones.length) return m.retenciones;
  const p = M.proyecto(m.bolsillo) || {};
  return ["iva", "iibb", "gan", "otra"].map(id => IMPUESTOS.find(x => x.id === id)).filter(x => n(m[x.campo])).map(x => ({
    id: x.id, imp: x.id, jurisdiccion: "", regimen: "", agente: p.cliente || "", cuit: p.cuitCliente || "", certificado: "", fecha: m.fecha, base: null, alicuota: null, importe: n(m[x.campo]), heredada: true
  }));
}
/* Los totales del cobro salen de las líneas. */
export function totalesDe(lineas) {
  const t = { retGan: 0, retIIBB: 0, retIVA: 0, retOtras: 0 };
  lineas.forEach(l => { const x = IMPUESTOS.find(i => i.id === l.imp); if (x) t[x.campo] += n(l.importe); });
  Object.keys(t).forEach(k => { t[k] = r2(t[k]); });
  t.retencionesARS = r2(t.retGan + t.retIIBB + t.retIVA + t.retOtras);
  return t;
}

/* ---------- retenciones esperadas y control ---------- */
/* Mínimo de Ganancias que no se retiene: el del proyecto o, si está vacío, el general (Ajustes → Impuestos e IA). */
export function minimoGanancias(p) {
  const v = ((p || {}).retenciones || {}).ganMinimo;
  return v === "" || v == null ? n(M.parametrosImpuestos().minimoRetGan) : n(v);
}
/* Neto e IVA de un pago, en pesos, sacados del total (así los calcula el cliente). */
export function netoDe(totalArs, alicuota) {
  const neto = r2(n(totalArs) * 100 / (100 + n(alicuota)));
  return { neto, iva: r2(n(totalArs) - neto) };
}
/* Retenciones que corresponden según las tasas del proyecto. */
export function esperadas(p, totalArs, alicuota) {
  const t = (p || {}).retenciones || {};
  const { neto, iva } = netoDe(totalArs, alicuota);
  const out = [];
  const poner = (imp, base, pct) => { if (n(pct) > 0 && base > 0) out.push({ imp, base: r2(base), alicuota: n(pct), importe: r2(base * n(pct) / 100) }); };
  poner("iva", iva, t.iva);
  poner("iibb", neto, t.iibb);
  poner("gan", Math.max(0, neto - minimoGanancias(p)), t.gan);
  return out;
}
const TOL = 1;   // pesos: diferencias de redondeo
/* Control de un cobro. Solo avisa: nunca impide guardar.
   Devuelve { suma, dif, cierra, avisos }. */
export function controlar({ p, aplicado, acreditado, lineas, alicuota, movId }, fmt) {
  const ret = totalesDe(lineas).retencionesARS;
  const suma = r2(n(acreditado) + ret), dif = r2(suma - n(aplicado));
  const cierra = Math.abs(dif) <= TOL;
  const avisos = [];
  if (!cierra) avisos.push(`Lo acreditado más las retenciones da ${fmt(suma)} y lo aplicado a la factura es ${fmt(aplicado)}: ${dif < 0 ? "faltan" : "sobran"} ${fmt(Math.abs(dif))}.`);
  const esp = esperadas(p, aplicado, alicuota);
  // Si el proyecto no tiene ninguna tasa cargada, no hay con qué comparar.
  const hayTasas = ["iva", "iibb", "gan"].some(k => n(((p || {}).retenciones || {})[k]) > 0);
  if (hayTasas) ["iva", "iibb", "gan"].forEach(imp => {
    const e = esp.find(x => x.imp === imp), real = r2(lineas.filter(l => l.imp === imp).reduce((a, l) => a + n(l.importe), 0));
    const espero = e ? e.importe : 0;
    if (!e && !real) return;
    if (Math.abs(real - espero) <= Math.max(TOL, espero * 0.0005)) return;
    if (!e) avisos.push(`${nombreImp(imp)}: el proyecto no tiene cargada esta retención y te retuvieron ${fmt(real)}.`);
    else if (!real) avisos.push(`${nombreImp(imp)}: según las tasas del proyecto te retendrían ${fmt(espero)} y no está cargada.`);
    else avisos.push(`${nombreImp(imp)}: se esperaba ${fmt(espero)} y es ${fmt(real)} (diferencia ${fmt(Math.abs(real - espero))}).`);
  });
  lineas.forEach(l => {
    const calc = r2(n(l.base) * n(l.alicuota) / 100);
    if (n(l.base) && n(l.alicuota) && Math.abs(calc - n(l.importe)) > Math.max(TOL, calc * 0.0005)) avisos.push(`${nombreImp(l.imp)}: la base por la alícuota da ${fmt(calc)} y el importe es ${fmt(l.importe)}.`);
    if (l.certificado && repetido(l, movId)) avisos.push(`${nombreImp(l.imp)}: el certificado ${l.certificado} ya está cargado en otro cobro.`);
  });
  return { suma, dif, cierra, ret, avisos };
}
const dig = v => String(v || "").replace(/\D/g, "");
const repetido = (l, movId) => S.movimientos.some(m => m.id !== movId && Array.isArray(m.retenciones)
  && m.retenciones.some(x => x.imp === l.imp && String(x.certificado || "").trim().toLowerCase() === String(l.certificado).trim().toLowerCase() && dig(x.cuit) === dig(l.cuit)));

/* ---------- libro: todas las retenciones y percepciones ---------- */
const cuitProv = nombre => { const p = S.proveedores.find(x => x.nombre && nombre && x.nombre.toLowerCase() === String(nombre).toLowerCase()); return p ? p.cuit || "" : ""; };
const origenMov = b => (M.proyecto(b) ? b : b === "ESTRUCTURA" ? "ESTRUCTURA" : "MAGNA");
export const nombreOrigen = id => (id === "RC" ? "Río Colorado" : id === "ESTRUCTURA" ? "MICA · Estructura" : id === "MAGNA" ? "Magna" : (M.proyecto(id) || {}).nombre || id);

/* El mes de cada fila es el del cobro o la compra: es el mismo que usan el IVA y la planilla de la contadora. */
export function todas(conRC = hayDatos()) {
  const out = [];
  const fila = o => out.push(Object.assign({ jurisdiccion: "", regimen: "", certificado: "", base: null, alicuota: null, mes: String(o.fechaMov || "").slice(0, 7), anio: String(o.fechaMov || "").slice(0, 4) }, o, { cuit: formatoCuit(o.cuit), importe: r2(o.importe), origenNombre: nombreOrigen(o.origen) }));
  S.movimientos.forEach(m => {
    if ((M.esVenta(m) && tieneRetenciones(m)) || m.clase === "retsuelta") {
      const suelta = m.clase === "retsuelta";
      const c = m.certificado ? S.certificados.find(x => x.id === m.certificado) : null;
      const p = M.proyecto(m.bolsillo);
      const cerrado = !!p && p.estado === "cerrado";
      lineasDe(m).forEach((l, i) => fila({
        key: m.id + "#" + i, mov: m.id, tipo: suelta ? "suelta" : "retencion", imp: l.imp, jurisdiccion: l.jurisdiccion || "", regimen: l.regimen || "", agente: l.agente || "", cuit: l.cuit,
        certificado: l.certificado || "", fecha: l.fecha || m.fecha, fechaMov: m.fecha, base: l.base, alicuota: l.alicuota, importe: l.importe,
        origen: suelta ? m.origenRet || "MAGNA" : origenMov(m.bolsillo), documento: suelta ? (m.cobroVinculado ? "Descuento del banco por un cobro" : "Descuento del banco") : (c && (c.factura || {}).numero) || m.comprobante || "", ordenPago: m.ordenPago || "", transferencia: m.transferencia || "",
        cobroVinculado: m.cobroVinculado || "", cobrado: suelta || i ? null : n(m.montoARS), certMov: m.certificado || "", faltaCert: !suelta && !String(l.certificado || "").trim(), cerrado
      }));
    }
    if (M.esCosto(m)) IMPUESTOS.forEach(x => {
      if (!x.perc || !n(m[x.perc])) return;
      fila({ key: m.id + "#" + x.perc, mov: m.id, tipo: "percepcion", imp: x.id, jurisdiccion: x.id === "iibb" ? m.percIIBBjur || "" : "", agente: m.proveedor || "", cuit: cuitProv(m.proveedor), fecha: m.fecha, fechaMov: m.fecha,
        importe: m[x.perc], origen: origenMov(m.bolsillo), documento: m.comprobante || "", faltaCert: false });
    });
  });
  if (conRC) comprasRC().forEach(c => IMPUESTOS.forEach(x => {
    if (!x.perc || !n(c[x.perc])) return;
    fila({ key: c.id + "#" + x.perc, mov: "", tipo: "percepcion", imp: x.id, agente: c.proveedor, cuit: c.cuit, fecha: c.fecha, fechaMov: c.fecha, importe: c[x.perc], origen: "RC", documento: c.numero || "", faltaCert: false });
  }));
  return out.sort((a, b) => String(a.fechaMov).localeCompare(String(b.fechaMov)) || a.key.localeCompare(b.key));
}
export const TIPOS = { retencion: "Retención", percepcion: "Percepción", suelta: "Retención del banco" };

/* ---------- cómo se descuentan (en Magna) ----------
   Cada período (mes, o año en Ganancias) el impuesto se cubre con lo que quedó a favor y con lo
   retenido y percibido, empezando por lo más viejo. Lo que sobra pasa al período siguiente y
   nunca se usa para otro impuesto. Las notas de crédito restan de lo percibido. */
function consumir(necesita, filas, k, pagos = {}) {
  const periodos = Array.from(new Set(Object.keys(necesita).concat(filas.map(f => f[k]), Object.keys(pagos)))).filter(Boolean).sort();
  const lotes = [], usos = {};
  let pagoFavor = 0;
  const out = periodos.map(per => {
    const anterior = r2(lotes.reduce((a, l) => a + l.queda, 0) + pagoFavor);
    const del = filas.filter(f => f[k] === per);
    del.filter(f => f.importe > 0).forEach(f => { const l = { key: f.key, queda: f.importe }; lotes.push(l); usos[f.key] = { usos: [], lote: l }; });
    let extra = 0;
    del.filter(f => f.importe < 0).forEach(f => {
      let v = -f.importe;
      usos[f.key] = { usos: [], resta: true };
      for (let i = lotes.length - 1; i >= 0 && v > 0.004; i--) { const u = Math.min(v, lotes[i].queda); if (u > 0) { lotes[i].queda -= u; v -= u; usos[lotes[i].key].usos.push({ per, importe: u, nc: true }); } }
      if (v > 0.004) extra += v;
    });
    const imp = n(necesita[per]);
    let falta = Math.max(0, imp) + extra, usado = 0;
    lotes.forEach(l => { const u = Math.min(falta, l.queda); if (u > 0.004) { l.queda -= u; falta -= u; usado += u; usos[l.key].usos.push({ per, importe: u }); } });
    const suma = t => r2(del.filter(f => (f.tipo === "percepcion") === t).reduce((a, f) => a + f.importe, 0));
    const uPago = Math.min(falta, pagoFavor); falta -= uPago; pagoFavor -= uPago;
    const pagado = n(pagos[per]);
    // Solo Ganancias: los anticipos pagados también son a cuenta y lo que sobra queda a favor.
    if (k === "anio") { const u = Math.min(falta, pagado); falta -= u; pagoFavor += pagado - u; }
    return { per, impuesto: r2(imp), retenciones: suma(false), percepciones: suma(true), anterior, usado: r2(usado), pagado: r2(pagado), pagar: r2(falta), favor: r2(lotes.reduce((a, l) => a + l.queda, 0) + pagoFavor) };
  });
  return { periodos: out, usos };
}

/* Pagos de impuestos cargados en la Reserva fiscal, por período. Si no dice qué período paga:
   en IVA e IIBB es el mes anterior al pago; en Ganancias, el año del pago. */
const mesAnterior = f => { const [a, m] = String(f).split("-").map(Number); return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`; };
function pagosDe(re, anual) {
  const out = {};
  S.movimientos.forEach(m => {
    if (!M.esCosto(m) || m.bolsillo !== "RESERVA" || !re.test(String(m.imputacion || ""))) return;
    const per = anual ? String(m.periodoImp || m.fecha).slice(0, 4) : m.periodoImp || mesAnterior(m.fecha);
    out[per] = (out[per] || 0) + n(m.montoARS);
  });
  return out;
}

/* IVA de Magna mes a mes: la misma cuenta de «Magna · IVA y contadora» (saldo técnico y de libre disponibilidad). */
export function iva(conRC = hayDatos()) {
  const men = MI.mensual(conRC).filas, nec = {};
  men.forEach(f => { nec[f.mes] = Math.max(0, f.debito - f.credito - f.tecAnt); });
  const pagos = pagosDe(/^c:IVA/i);
  const c = consumir(nec, todas(conRC).filter(f => f.imp === "iva"), "mes", pagos);
  return { filas: men.map(f => Object.assign({ pagado: r2(pagos[f.mes]) }, f)), usos: c.usos, periodos: c.periodos };
}
/* Ingresos Brutos determinado: alícuota sobre lo cobrado neto de IVA, por mes. */
export function iibbDeterminado(pid = null) {
  const pct = n(M.parametrosImpuestos().iibb) / 100, out = {};
  S.movimientos.forEach(m => { if (M.esVenta(m) && M.proyecto(m.bolsillo) && (!pid || m.bolsillo === pid)) out[M.mesDe(m)] = (out[M.mesDe(m)] || 0) + M.netoArs(m) * pct; });
  return out;
}
export const iibb = (conRC = hayDatos()) => consumir(iibbDeterminado(), todas(conRC).filter(f => f.imp === "iibb"), "mes", pagosDe(/ingresos brutos|iibb/i));

/* Ganancias de Magna por ejercicio (enero a diciembre), en pesos de cada fecha y con la parte de cada proyecto.
   Mismo criterio que la pantalla del proyecto: tasa efectiva sobre lo cobrado menos lo deducible. Los gastos
   de Estructura y los recuperables de Magna con comprobante bajan el impuesto a la tasa general. */
export function ganancias(conRC = hayDatos()) {
  const t = M.parametrosImpuestos(), anios = {};
  const celda = (a, o) => { const x = (anios[a] = anios[a] || {}); return (x[o] = x[o] || { origen: o, nombre: nombreOrigen(o), cobrado: 0, deducible: 0, iibb: 0, cheque: 0 }); };
  S.movimientos.forEach(m => {
    const a = String(m.fecha || "").slice(0, 4), p = M.proyecto(m.bolsillo);
    if (!a) return;
    if (p && M.esVenta(m)) { const c = celda(a, p.id); c.cobrado += M.netoArs(m); c.iibb += M.netoArs(m) * n(t.iibb) / 100; }
    if (p) celda(a, p.id).cheque += M.chequeDe(m, t);
    if (M.esCosto(m) && m.fiscal !== "X") {
      if (p) celda(a, p.id).deducible += M.netoArs(m);
      else if (m.bolsillo === "ESTRUCTURA" || (m.bolsillo === "MAGNA" && m.recuperable)) celda(a, m.bolsillo).deducible += M.netoArs(m);
    }
  });
  const comp = n(t.chequeComputable) / 100, nec = {}, det = {};
  Object.entries(anios).forEach(([a, os]) => {
    const filas = Object.values(os).map(o => {
      const p = M.proyecto(o.origen);
      const base = o.cobrado - o.deducible - o.iibb - o.cheque * (1 - comp);
      const g = p ? M.gananciasDe(p) : { modo: "pct", pct: M.tasaGananciasGeneral() };
      const ej = p ? String((p.gananciasEfectiva || {}).ejercicio || "") : "";
      // Monto fijo que pasó la contadora: vale para su ejercicio (o, si no lo dice, para el último con cobros).
      const ultimo = p ? Object.keys(anios).filter(y => anios[y][o.origen] && anios[y][o.origen].cobrado).sort().pop() : "";
      const impuesto = g.modo === "monto" ? (a === (ej || ultimo) ? g.montoArs : base * M.tasaGananciasGeneral() / 100) : base * g.pct / 100;
      return Object.assign(o, { base, impuesto, chequeComp: o.cheque * comp });
    }).filter(o => Math.abs(o.base) > 0.5 || Math.abs(o.impuesto) > 0.5);
    const impuesto = Math.max(0, filas.reduce((x, f) => x + f.impuesto, 0)), cheque = filas.reduce((x, f) => x + f.chequeComp, 0);
    det[a] = { filas, impuesto: r2(impuesto), cheque: r2(Math.min(impuesto, cheque)) };
    nec[a] = Math.max(0, impuesto - cheque);
  });
  const ls = todas(conRC).filter(f => f.imp === "gan");
  const c = consumir(nec, ls, "anio", pagosDe(/ganancias/i, true));
  c.periodos.forEach(x => {
    const d = det[x.per] || { filas: [], impuesto: 0, cheque: 0 };
    Object.assign(x, { total: d.impuesto, cheque: d.cheque, filas: d.filas.map(f => Object.assign({}, f, { aCuenta: r2(ls.filter(l => l.anio === x.per && l.origen === f.origen).reduce((s, l) => s + l.importe, 0)) })) });
  });
  return c;
}

/* Estado de cada fila del libro. Lo calcula la app: nadie lo marca.
   descontada: ya se restó del impuesto · parte: se usó una parte · favor: todavía no se usó ·
   resta: nota de crédito · aparte: SUSS y otras, que no se restan de ningún impuesto. */
export const ESTADOS = { descontada: "Ya descontada", parte: "Una parte a favor", favor: "Queda a favor", resta: "Resta (nota de crédito)", aparte: "Sin descontar" };
export function conEstado(filas, conRC = hayDatos()) {
  const usos = { iva: iva(conRC).usos, iibb: iibb(conRC).usos, gan: ganancias(conRC).usos };
  return filas.map(f => {
    const u = (usos[f.imp] || {})[f.key];
    if (!u) return Object.assign({}, f, { estado: "aparte", queda: f.importe, usadoEn: "" });
    if (u.resta) return Object.assign({}, f, { estado: "resta", queda: 0, usadoEn: "" });
    const queda = r2(u.lote.queda), per = Array.from(new Set(u.usos.filter(x => !x.nc).map(x => x.per)));
    const estado = queda <= 0.5 ? "descontada" : queda >= f.importe - 0.5 ? "favor" : "parte";
    return Object.assign({}, f, { estado, queda, usadoEn: per.map(x => (x.length === 4 ? "ejercicio " + x : mesLabel(x).toLowerCase())).join(", ") || (estado === "descontada" ? "la bajó una nota de crédito" : "") });
  });
}

/* Filas de un nivel: proyecto (solo las suyas), MICA (obras y Estructura) o Magna (todo). */
export function delNivel(filas, ctx) {
  if (ctx.tipo === "proyecto") return filas.filter(f => f.origen === ctx.id);
  if (ctx.tipo === "mica") return filas.filter(f => f.origen !== "MAGNA" && f.origen !== "RC");
  return filas;
}

/* Movimiento de una retención suelta (la que descuenta el banco). */
export function movimientoSuelta(m0, { fecha, cotizacion, cotizacionFuente, origenRet, linea, notas }) {
  const monto = r2(linea.importe);
  return Object.assign({}, m0 || {}, {
    tipo: "egreso", clase: "retsuelta", bolsillo: "RESERVA", destino: "", fecha, cuenta: (m0 && m0.cuenta) || (S.cuentas[0] || {}).id || "c_magna",
    montoARS: monto, cotizacion, cotizacionFuente, montoUSD: cotizacion > 0 ? r2(monto / cotizacion) : 0,
    origenRet, retenciones: [linea], concepto: `Retención de ${nombreImp(linea.imp)} descontada por ${linea.agente || "el banco"}`, notas,
    proveedor: "", imputacion: "", fiscal: "", ivaARS: 0, socio: "", tasa: null
  });
}
export const nuevaLinea = (o = {}) => Object.assign({ id: "r" + Math.random().toString(36).slice(2, 8), imp: "iva", jurisdiccion: "", regimen: "", agente: "", cuit: "", certificado: "", fecha: hoyISO(), base: null, alicuota: null, importe: 0 }, o);
