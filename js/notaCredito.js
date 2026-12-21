/* =========================================================
   Notas de crédito de compras (desde la versión 19).
   Una nota de crédito es un gasto con notaCredito: true y todos sus
   importes en negativo (total, IVA, percepciones, impuestos internos,
   no gravado). Sigue siendo un comprobante A o B (campo fiscal), así
   el IVA, las percepciones y la planilla de la contadora la toman sola.
   Opcionalmente se aplica sobre una factura ya cargada:
   ncFactura = { numero, fecha, ids: [ids de los gastos de esa factura] }.
   ========================================================= */
import { S } from "./db.js";
import * as M from "./modelo.js";

export const CAMPOS_IMPORTE = ["montoARS", "montoUSD", "ivaARS", "percIIBB", "percIVA", "percGan", "otrosTribARS", "noGravadoARS"];
export const esNC = m => !!(m && m.notaCredito);
export const negativo = v => -Math.abs(Number(v) || 0);

/* Pasa a negativo todos los importes de una nota de crédito (vengan con o sin signo). */
export function aNegativo(x) {
  CAMPOS_IMPORTE.forEach(k => { if (x[k] != null && x[k] !== "") x[k] = Math.round(negativo(x[k]) * 100) / 100; });
  return x;
}

/* Nombre del comprobante, para listas y planillas. */
export function nombreComprobante(m) {
  const letra = m.fiscal === "A" ? "A" : m.fiscal === "B" ? "B o C" : "";
  if (esNC(m)) return "Nota de crédito" + (letra ? " " + letra : "");
  return { A: "Factura A", B: "Factura B o C", S: "Sueldo, cargas o tasa", X: "Sin factura" }[m.fiscal] || "Sin factura";
}

const dig = s => String(s || "").replace(/\D/g, "");
const minus = s => String(s || "").trim().toLowerCase();
const cuitProveedor = nombre => { const p = S.proveedores.find(x => minus(x.nombre) === minus(nombre)); return p ? dig(p.cuit) : ""; };

/* Facturas ya cargadas sobre las que se puede aplicar una nota de crédito.
   Una por comprobante: si la factura se repartió entre varios destinos, sus partes van juntas.
   Primero las del mismo proveedor; después las demás, de la más nueva a la más vieja. */
export function facturasParaNC({ proveedor = "", cuit = "", letra = "" } = {}) {
  const grupos = new Map();
  S.movimientos.forEach(m => {
    if (!M.esCosto(m) || esNC(m) || !(Number(m.montoARS) > 0) || !["A", "B"].includes(m.fiscal) || !String(m.comprobante || "").trim()) return;
    const k = m.reparto ? "rp:" + m.reparto.id : [minus(m.proveedor), dig(m.comprobante) || minus(m.comprobante), m.fecha].join("|");
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(m);
  });
  const cuitBusca = dig(cuit) || cuitProveedor(proveedor);
  const lista = Array.from(grupos.values()).map(ms => {
    ms.sort((a, b) => ((a.reparto || {}).parte || 0) - ((b.reparto || {}).parte || 0));
    const m = ms[0], total = ms.reduce((a, x) => a + (Number(x.montoARS) || 0), 0);
    const mismo = (proveedor && minus(m.proveedor) === minus(proveedor)) || (cuitBusca && cuitProveedor(m.proveedor) === cuitBusca);
    return {
      key: ms.map(x => x.id).join(","), ids: ms.map(x => x.id), numero: String(m.comprobante).trim(), fecha: m.fecha, proveedor: m.proveedor || "",
      fiscal: m.fiscal, total: Math.round(total * 100) / 100, mismoProveedor: !!mismo, mismaLetra: !letra || m.fiscal === letra,
      partes: ms.map(x => ({ id: x.id, bol: x.bolsillo, pct: x.reparto ? Number(x.reparto.pct) || 0 : 100, imp: x.imputacion || "", tipo: x.tipoCosto || "", sub: x.subcategoria || "",
        pagadoPor: x.pagadoPor || "", fueraDeCaja: !!x.fueraDeCaja, pagoSinReintegro: x.pagoSinReintegro || "", recuperable: !!x.recuperable }))
    };
  });
  return lista.sort((a, b) => (b.mismoProveedor - a.mismoProveedor) || String(b.fecha).localeCompare(String(a.fecha)));
}

/* Busca en la lista la factura con ese número (para la que trae impresa la nota de crédito). */
export function buscarFactura(lista, numero) {
  const d = dig(numero);
  if (!d) return null;
  return lista.find(f => dig(f.numero) === d) || lista.find(f => dig(f.numero).endsWith(d.slice(-8)) && d.length >= 8) || null;
}

/* Opciones de un <select> con las facturas, agrupadas. */
export function opcionesFacturas(lista, elegida, fmtARS, fmtFecha) {
  const op = f => `<option value="${f.key}"${f.key === elegida ? " selected" : ""}>${(f.fiscal === "A" ? "A " : "B/C ") + f.numero} · ${fmtFecha(f.fecha)} · ${String(f.proveedor).slice(0, 30)} · ${fmtARS(f.total)}${f.ids.length > 1 ? ` (${f.ids.length} partes)` : ""}</option>`;
  const mismos = lista.filter(f => f.mismoProveedor), otros = lista.filter(f => !f.mismoProveedor).slice(0, 300);
  return `<option value="">Elegí la factura</option>` +
    (mismos.length ? `<optgroup label="Del mismo proveedor">${mismos.map(op).join("")}</optgroup>` : "") +
    (otros.length ? `<optgroup label="${mismos.length ? "Otras facturas" : "Facturas cargadas"}">${otros.map(op).join("")}</optgroup>` : "");
}

/* Lo que se guarda en la nota de crédito sobre la factura elegida. */
export const datosFactura = f => (f ? { numero: f.numero, fecha: f.fecha, ids: f.ids.slice() } : null);
export const claveDe = (lista, ncFactura) => {
  if (!ncFactura) return "";
  const ids = ncFactura.ids || [];
  const f = lista.find(x => ids.some(id => x.ids.includes(id))) || buscarFactura(lista, ncFactura.numero);
  return f ? f.key : "";
};
