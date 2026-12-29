/* =========================================================
   Lo que descuenta el banco de cada cobro (desde la versión 23).
   El cliente retiene ANTES de pagar: por eso sus retenciones van en
   la suma de la factura. El banco descuenta DESPUÉS, de la plata ya
   acreditada: el impuesto al crédito y, si corresponde, Ingresos
   Brutos. No entra en el control de la factura.
   En el cobro queda «banco»: { cheque: { alicuota, importe }, iibb: { alicuota, importe } }.
   Con eso la app registra las salidas de Magna · Reserva fiscal:
     - impuesto al crédito: gasto de la reserva, «Impuesto al cheque».
       Lo confirmado reemplaza al 0,6 % que la app estima sola
       (modelo.chequeDe), así no se cuenta dos veces;
     - Ingresos Brutos: retención del banco (clase «retsuelta») con la
       obra como origen: es un pago a cuenta, no un gasto.
   Las salidas siguen al cobro: se corrigen y se borran desde él.
   ========================================================= */
import { S, guardar, borrar, mandarAPapelera } from "./db.js";
import * as M from "./modelo.js";
import { movimientoSuelta, nuevaLinea } from "./retenciones.js";

const n = v => Number(v) || 0;
const r2 = v => Math.round((n(v) + Number.EPSILON) * 100) / 100;
export const idCheque = id => id + "__cheque";
export const idIibb = id => id + "__iibbbanco";
export const vinculados = m => S.movimientos.filter(x => x.id === idCheque(m.id) || x.id === idIibb(m.id));
export const cobroDe = x => (x && x.cobroVinculado ? S.movimientos.find(m => m.id === x.cobroVinculado) || null : null);

/* Alícuotas que se proponen (Ajustes → Impuestos e IA). La de Ingresos Brutos arranca en 0. */
export function alicuotas() {
  const t = M.parametrosImpuestos();
  return { cheque: n(t.chequeCredito), iibb: n(t.iibbBanco) };
}

/* Crea, corrige o quita las salidas del banco de un cobro ya guardado. */
export function sincronizar(m, quien) {
  if (!m || !m.id) return;
  const b = m.banco || {}, ahora = new Date().toISOString();
  const poner = (id, importe, armar) => {
    const actual = S.movimientos.find(x => x.id === id) || null;
    if (!(r2(importe) > 0)) { if (actual) mandarAPapelera("movimientos", actual, quien); return; }
    const d = Object.assign(armar(actual), { id, cobroVinculado: m.id, proyectoBanco: m.bolsillo, cuenta: m.cuenta, notas: "Generado por la app a partir del cobro. Se corrige o se borra desde el cobro." });
    if (!actual) { d.creadoPor = quien || ""; d.creadoEl = ahora; } else d.modificadoPor = quien || "";
    guardar("movimientos", d);
  };
  const obra = (M.proyecto(m.bolsillo) || {}).nombre || "", factura = m.comprobante ? ` · factura ${m.comprobante}` : "";
  poner(idCheque(m.id), b.cheque && b.cheque.importe, actual => Object.assign({}, actual || {}, {
    tipo: "egreso", clase: "gasto", fecha: m.fecha, bolsillo: "RESERVA", destino: "", montoARS: r2(b.cheque.importe), cotizacion: m.cotizacion, cotizacionFuente: m.cotizacionFuente,
    montoUSD: m.cotizacion > 0 ? r2(b.cheque.importe / m.cotizacion) : 0, proveedor: "", concepto: `Impuesto al crédito del cobro de ${obra}${factura}`, imputacion: "c:Impuesto al cheque",
    tipoCosto: "", subcategoria: "", fiscal: "S", alicuota: 0, ivaARS: 0, comprobante: "", recuperable: false, socio: "", tasa: null
  }));
  poner(idIibb(m.id), b.iibb && b.iibb.importe, actual => {
    const linea = nuevaLinea({ id: "banco", imp: "iibb", jurisdiccion: "Catamarca", agente: "Banco", fecha: m.fecha, base: n(b.iibb.alicuota) ? r2(m.montoARS) : null, alicuota: n(b.iibb.alicuota) || null, importe: r2(b.iibb.importe) });
    return Object.assign(movimientoSuelta(actual, { fecha: m.fecha, cotizacion: m.cotizacion, cotizacionFuente: m.cotizacionFuente, origenRet: m.bolsillo, linea, notas: "" }), { concepto: `Ingresos Brutos que retuvo el banco del cobro de ${obra}${factura}` });
  });
}

/* Borra un cobro junto con lo que descontó el banco. */
export function borrarVinculados(m, quien) { vinculados(m).forEach(x => mandarAPapelera("movimientos", x, quien)); }

/* Al restaurar un cobro de la papelera vuelven sus salidas (y se limpian las entradas viejas).
   Devuelve false si se quiso restaurar una salida suelta, sin su cobro. */
export function alRestaurar(col, datos, quien) {
  if (col !== "movimientos") return true;
  if (datos.cobroVinculado) {
    const c = cobroDe(datos);
    if (c) { sincronizar(c, quien); return true; }
    const x = S.movimientos.find(m => m.id === datos.id) || datos;
    mandarAPapelera("movimientos", x, quien);
    return false;
  }
  if (!datos.banco) return true;
  sincronizar(S.movimientos.find(m => m.id === datos.id) || datos, quien);
  S.papelera.filter(t => t.col === "movimientos" && [idCheque(datos.id), idIibb(datos.id)].includes(t.docId)).forEach(t => borrar("papelera", t.id));
  return true;
}
