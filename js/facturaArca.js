/* =========================================================
   Lectura de facturas electrónicas de ARCA en PDF (desde la versión 18).
   Lee el texto del PDF directamente, sin IA: cada dato está a la derecha
   de su etiqueta, en la misma línea. Se usa la primera hoja (las demás
   son el duplicado y el triplicado). Nada se guarda acá: devuelve los
   datos para completar el formulario, que se revisa antes de guardar.
   ========================================================= */
import { cargarScript } from "./ui.js";

const URL_PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
const URL_WORKER = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

/* Códigos de comprobante de ARCA. */
const FACTURAS = { "01": "A", "06": "B", "11": "C", "19": "E", "51": "M" };
const NO_FACTURAS = { "02": "nota de débito", "03": "nota de crédito", "07": "nota de débito", "08": "nota de crédito", "12": "nota de débito", "13": "nota de crédito",
  "20": "nota de débito", "21": "nota de crédito", "52": "nota de débito", "53": "nota de crédito" };

const digitos = s => String(s || "").replace(/\D/g, "");
const fmt = v => (Number(v) || 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const r2 = v => Math.round((Number(v) || 0) * 100) / 100;

/* Números de ARCA: «15702,48» (coma decimal) o «1618.000000» (punto decimal). */
export function numeroArca(t) {
  let x = String(t || "").replace(/[^\d,.\-]/g, "");
  if (!x) return NaN;
  if (x.includes(",")) x = x.replace(/\./g, "").replace(",", ".");
  return parseFloat(x);
}
const fechaISO = t => { const m = String(t || "").match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : ""; };

/* CUIT válido (dígito verificador). */
export function cuitValido(c) {
  const d = digitos(c);
  if (d.length !== 11) return false;
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const s = pesos.reduce((a, p, i) => a + p * Number(d[i]), 0);
  let v = 11 - (s % 11);
  if (v === 11) v = 0; if (v === 10) v = 9;
  return v === Number(d[10]);
}

/* Interpreta los textos de la primera hoja. items: [{ str, x, y, w }] (y crece hacia arriba). */
export function interpretar(items) {
  const its = items.map(i => ({ str: String(i.str || "").trim(), x: i.x, y: i.y, w: i.w || 0 })).filter(i => i.str);
  // Texto corrido, renglón por renglón (lo que está a la misma altura, de izquierda a derecha).
  const renglones = [];
  its.slice().sort((a, b) => b.y - a.y).forEach(i => {
    const r = renglones.find(x => Math.abs(x.y - i.y) <= 3);
    if (r) r.its.push(i); else renglones.push({ y: i.y, its: [i] });
  });
  const texto = renglones.map(r => r.its.sort((a, b) => a.x - b.x).map(i => i.str).join(" ")).join("\n");
  const misma = (a, b) => Math.abs(a.y - b.y) <= 3;
  const esNum = s => /^-?[\d.]*\d,\d{2}$|^-?\d+(\.\d+)?$/.test(s.replace(/^\$\s*/, ""));
  const esFecha = s => /^\d{2}\/\d{2}\/\d{4}$/.test(s);
  /* Valor a la derecha de una etiqueta, en la misma línea. La etiqueta puede estar dentro de un texto más largo. */
  const valor = (etiqueta, ok, cual = 0) => {
    const ls = its.filter(i => i.str.includes(etiqueta)).sort((a, b) => b.y - a.y);
    const l = ls[cual];
    if (!l) return null;
    const pos = l.str.indexOf(etiqueta) + etiqueta.length;
    const fin = l.x + (l.w ? l.w * pos / l.str.length : 0);
    const resto = l.str.slice(pos).trim();
    if (resto && ok(resto)) return resto;
    const cand = its.filter(i => i !== l && misma(i, l) && i.x >= fin - 1 && ok(i.str)).sort((a, b) => a.x - b.x);
    return cand.length ? cand[0].str : null;
  };
  const etiquetas = s => its.filter(i => i.str.includes(s)).length;

  const d = { avisos: [] };
  if (!/Punto de Venta/i.test(texto) || !/Comp\.?\s*Nro/i.test(texto)) {
    d.error = its.length ? "No parece una factura electrónica de ARCA: no tiene punto de venta ni número de comprobante." : "El PDF no tiene texto (¿es una foto o un escaneo?). Usá el PDF que descargás de ARCA.";
    return d;
  }
  // Tipo de comprobante
  const cod = (texto.match(/COD\.?\s*(\d{2,3})/i) || [])[1] || "";
  const codigo = cod.padStart(2, "0").slice(-2);
  if (NO_FACTURAS[codigo] || /NOTA DE CR[EÉ]DITO|NOTA DE D[EÉ]BITO/i.test(texto)) {
    d.error = `El PDF es una ${NO_FACTURAS[codigo] || (/CR[EÉ]DITO/i.test(texto) ? "nota de crédito" : "nota de débito")}, no una factura. Por ahora solo se importan facturas.`;
    return d;
  }
  d.codigo = codigo;
  d.letra = FACTURAS[codigo] || ((its.find(i => /^[ABCEM]$/.test(i.str)) || {}).str) || "";
  // Número
  const pv = valor("Punto de Venta:", s => /^\d{1,5}$/.test(s)) || (texto.match(/Punto de Venta:\s*(\d{1,5})/i) || [])[1] || "";
  const nro = valor("Comp. Nro:", s => /^\d{1,8}$/.test(s)) || (texto.match(/Comp\.?\s*Nro:?\s*(\d{1,8})/i) || [])[1] || "";
  // Como se escribe habitualmente: punto de venta con 4 cifras (5 si hace falta) y número con 8.
  d.numero = pv && nro ? `${String(Number(pv)).padStart(Number(pv) > 9999 ? 5 : 4, "0")}-${String(Number(nro)).padStart(8, "0")}` : "";
  // Fechas
  d.fecha = fechaISO(valor("Fecha de Emisión:", esFecha));
  d.desde = fechaISO(valor("Desde:", esFecha));
  d.hasta = fechaISO(valor("Hasta:", esFecha));
  d.vencimientoPago = fechaISO(valor("Vto. para el pago:", esFecha));
  // CUIT: el primero (más arriba) es el de quien emite; el último, el del cliente.
  const nC = etiquetas("CUIT:");
  const cuitDe = k => digitos(valor("CUIT:", s => digitos(s).length === 11 && cuitValido(s), k));
  d.cuitEmisor = nC ? cuitDe(0) : "";
  d.cuitReceptor = nC > 1 ? cuitDe(nC - 1) : "";
  d.receptor = valor("Razón Social:", s => /[A-Za-z]/.test(s) && !/:/.test(s), etiquetas("Razón Social:") - 1) || "";
  // Moneda y tipo de cambio
  const mon = (texto.match(/Moneda:\s*([A-Z]{3})/) || [])[1] || "";
  d.moneda = !mon || mon === "PES" || mon === "ARS" ? "ARS" : mon === "DOL" ? "USD" : mon;
  const tc = (texto.match(/tipo de cambio[\s:$]*consignado de\s*([\d.,]+)/i) || [])[1];
  d.tipoCambio = d.moneda === "ARS" ? 0 : r2(numeroArca(tc));
  // Importes
  const imp = et => { const v = valor(et, esNum); return v == null ? null : numeroArca(v); };
  d.total = r2(imp("Importe Total:"));
  d.netoGravado = imp("Importe Neto Gravado:");
  d.otrosTributos = r2(imp("Importe Otros Tributos:") || 0);
  const alicuotas = [27, 21, 10.5, 5, 2.5, 0];
  d.ivas = alicuotas.map(a => ({ alicuota: a, monto: r2(imp(`IVA ${String(a)}%:`) || 0) })).filter(x => x.monto);
  d.iva = r2(d.ivas.reduce((a, x) => a + x.monto, 0));
  d.alicuota = d.ivas.length ? d.ivas.slice().sort((a, b) => b.monto - a.monto)[0].alicuota : 0;
  // Neto: lo gravado; si no figura (factura E, exenta), el total menos IVA y otros tributos.
  d.neto = r2(d.netoGravado != null ? d.netoGravado : d.total - d.iva - d.otrosTributos);
  // Factura B: el IVA viene incluido y sin discriminar; se separa al 21 %.
  if (d.letra === "B" && !d.ivas.length && d.netoGravado == null && d.total > 0) {
    d.alicuota = 21; d.neto = r2((d.total - d.otrosTributos) / 1.21); d.iva = r2(d.total - d.otrosTributos - d.neto);
    d.ivas = [{ alicuota: 21, monto: d.iva }];
    d.avisos.push("Es una factura B: el IVA viene incluido sin discriminar. Se separó al 21 %; revisalo.");
  }
  d.cae = valor("CAE N°:", s => /^\d{14}$/.test(s)) || (texto.match(/CAE\s*N°?:?\s*(\d{14})/i) || [])[1] || "";
  d.vencimientoCae = fechaISO(valor("Vto. de CAE:", esFecha));

  // Controles de la propia factura
  if (!d.numero) d.avisos.push("No se encontró el número de la factura.");
  if (!d.fecha) d.avisos.push("No se encontró la fecha de emisión.");
  if (!(d.total > 0)) d.avisos.push("No se encontró el importe total.");
  if (d.ivas.length > 1) d.avisos.push(`La factura tiene IVA con varias alícuotas (${d.ivas.map(x => String(x.alicuota).replace(".", ",") + " %").join(", ")}). La app usa una sola: se tomó la de ${String(d.alicuota).replace(".", ",")} %.`);
  if (d.total > 0 && Math.abs(r2(d.neto + d.iva + d.otrosTributos) - d.total) > 0.05)
    d.avisos.push(`Neto + IVA${d.otrosTributos ? " + otros tributos" : ""} no da el total de la factura (${fmt(d.neto + d.iva + d.otrosTributos)} contra ${fmt(d.total)}).`);
  if (d.otrosTributos) d.avisos.push("La factura tiene «otros tributos»: no se suman al neto.");
  if (d.moneda !== "ARS" && !(d.tipoCambio > 0)) d.avisos.push("La factura es en moneda extranjera pero no se encontró el tipo de cambio.");
  return d;
}

/* Lee un archivo PDF de ARCA y devuelve los datos de la factura. */
export async function leerFacturaArca(file) {
  if (!file) throw new Error("No se eligió ningún archivo.");
  if (!/pdf$/i.test(file.type) && !/\.pdf$/i.test(file.name || "")) throw new Error("Elegí el PDF de la factura que descargás de ARCA.");
  await cargarScript(URL_PDFJS);
  const lib = window.pdfjsLib;
  if (!lib) throw new Error("No se pudo cargar el lector de PDF. Revisá la conexión.");
  lib.GlobalWorkerOptions.workerSrc = URL_WORKER;
  let doc;
  try { doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise; }
  catch (e) {
    if (e && e.name === "PasswordException") throw Object.assign(new Error("El PDF tiene contraseña. Descargalo de nuevo desde ARCA, sin contraseña."), { conocido: true });
    throw Object.assign(new Error("El archivo no es un PDF válido. Descargá de nuevo la factura desde ARCA."), { conocido: true });
  }
  const pg = await doc.getPage(1);
  const tc = await pg.getTextContent();
  const items = tc.items.map(i => ({ str: i.str, x: i.transform[4], y: i.transform[5], w: i.width }));
  try { doc.destroy(); } catch (e) { /* nada */ }
  return interpretar(items);
}
