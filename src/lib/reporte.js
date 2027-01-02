// Reportes imprimibles (o PDF) con el estilo de Cosmos Cute: encabezado con el logo y el nombre,
// tablas, recuadros de resumen, firmas y el sello de la marca al final.
//
// imprimirReporte({
//   titulo: 'Cierre de caja', subtitulo: 'Jueves, 31 de diciembre', lineas: ['Cerrado 9:55 p. m. · Por Carolina'],
//   bloques: [
//     { tipo: 'resumen', datos: [['Entró', '$127.000', 'ok'], ['Salió', '$0', 'mal']] },
//     { tipo: 'tabla', titulo: 'Cuentas', columnas: ['Cuenta', { t: 'Valor', der: true }], filas: [['NEQUI', '$36.200']],
//       total: ['Total', '$36.200'] },          // celdas: texto o { t, nota, clase: 'ok'|'mal'|'sobra', b: true }
//     { tipo: 'caja', titulo: 'Resultado', texto: 'Sobrante $68.000' },
//     { tipo: 'texto', texto: '...' },
//   ],
//   firmas: ['Entrega', 'Recibe / revisa'],   // opcional
//   horizontal: false,                         // hoja acostada para tablas anchas
// })
import { LOGO_URL } from '../components/ui/Logo';
import { notificar } from '../components/ui/Notificaciones';

const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (s) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[s]));
const LOGO = LOGO_URL.replace('/upload/', '/upload/w_240,h_240,c_fit,f_png/');

function celda(c, etiqueta, der) {
  const o = c && typeof c === 'object' ? c : { t: c };
  const clase = [o.clase, (der || o.der) ? 'der' : '', o.b ? 'b' : ''].filter(Boolean).join(' ');
  return `<${etiqueta}${clase ? ` class="${clase}"` : ''}>${esc(o.t)}${o.nota ? `<div class="nota">${esc(o.nota)}</div>` : ''}</${etiqueta}>`;
}

function tabla(b) {
  const cols = (b.columnas || []).map((c) => (typeof c === 'object' ? c : { t: c }));
  const der = cols.map((c) => !!c.der);
  const fila = (f, et = 'td') => `<tr>${f.map((c, i) => celda(c, et, der[i])).join('')}</tr>`;
  return `${b.titulo ? `<h3>${esc(b.titulo)}</h3>` : ''}
<table><thead>${fila(cols, 'th')}</thead><tbody>${(b.filas || []).map((f) => fila(f)).join('')}
${b.total ? `<tr class="total">${b.total.map((c, i) => celda(c, 'td', der[i])).join('')}</tr>` : ''}</tbody></table>
${!(b.filas || []).length ? `<p class="vacio">${esc(b.vacio || 'Sin registros')}</p>` : ''}`;
}

function bloque(b) {
  if (!b) return '';
  if (b.tipo === 'tabla') return tabla(b);
  if (b.tipo === 'resumen') {
    return `<div class="resumen">${b.datos.map(([k, v, clase]) => `<div><span>${esc(k)}</span><strong class="${clase || ''}">${esc(v)}</strong></div>`).join('')}</div>`;
  }
  if (b.tipo === 'caja') return `<div class="caja">${b.titulo ? `<strong>${esc(b.titulo)}:</strong> ` : ''}${esc(b.texto)}</div>`;
  if (b.tipo === 'titulo') return `<h3>${esc(b.texto)}</h3>`;
  return `<p class="texto">${esc(b.texto)}</p>`;
}

/** HTML completo del reporte (también sirve para pruebas). */
export function htmlReporte({ titulo, subtitulo = '', lineas = [], bloques = [], firmas = null, horizontal = false, imprimir = true }) {
  const ahora = new Date().toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(titulo)} · Cosmos Cute</title>
<style>
@page{size:${horizontal ? 'A4 landscape' : 'A4'};margin:14mm}
*{box-sizing:border-box}body{font-family:system-ui,-apple-system,'Segoe UI',sans-serif;color:#2d2342;max-width:${horizontal ? 1000 : 760}px;margin:24px auto;padding:0 18px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.marca{display:flex;align-items:center;gap:14px;padding-bottom:14px;border-bottom:3px solid #e9e1ff;margin-bottom:16px}
.marca img{width:64px;height:64px;border-radius:50%;border:2px solid #2d2342;background:#fff;object-fit:contain;padding:3px}
.marca .nombre{font-size:24px;font-weight:800;letter-spacing:-.3px;line-height:1}.marca .eslogan{font-size:12px;color:#8b5cf6;font-weight:700;letter-spacing:.5px;text-transform:uppercase;margin-top:3px}
.marca .fecha{margin-left:auto;text-align:right;font-size:11px;color:#7a6f8f}
h1{margin:0;font-size:22px}.sub{color:#7a6f8f;margin:4px 0 0}.lineas{color:#7a6f8f;margin:2px 0 14px;font-size:14px}
h3{margin:22px 0 6px;font-size:15px}
table{width:100%;border-collapse:collapse;margin:8px 0}th,td{text-align:left;padding:7px 8px;border-bottom:1px solid #eee;font-size:13px;vertical-align:top}
th{background:#f4f0ff;font-size:11px;text-transform:uppercase;letter-spacing:.3px}.der{text-align:right;white-space:nowrap}.b{font-weight:700}
.total td{font-weight:800;background:#faf7ff}.ok{color:#1f9d6b}.mal{color:#e11d48}.sobra{color:#0284c7}
.nota{font-size:11px;color:#7a6f8f;font-weight:400;margin-top:2px}.vacio{color:#a39bb5;font-size:13px}
.caja{background:#faf7ff;border-radius:12px;padding:11px 15px;margin:10px 0;font-size:14px}.texto{font-size:14px}
.resumen{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:10px 0}
.resumen div{background:#faf7ff;border-radius:12px;padding:10px 12px}.resumen span{display:block;font-size:11px;color:#7a6f8f;text-transform:uppercase}.resumen strong{font-size:17px}
.firma{margin-top:46px;display:flex;gap:40px}.firma div{flex:1;border-top:1px solid #999;padding-top:6px;font-size:12px;color:#7a6f8f}
.pie{margin-top:34px;display:flex;align-items:center;justify-content:space-between;gap:16px;page-break-inside:avoid}
.pie p{font-size:11px;color:#a39bb5;margin:0}
.sello{width:118px;height:118px;border-radius:50%;border:3px double #8b5cf6;display:flex;flex-direction:column;align-items:center;justify-content:center;transform:rotate(-10deg);color:#8b5cf6;opacity:.9;flex-shrink:0}
.sello img{width:46px;height:46px;border-radius:50%;object-fit:contain}.sello b{font-size:11px;letter-spacing:.3px;margin-top:2px}.sello small{font-size:7px;letter-spacing:.6px;text-transform:uppercase}
tr{page-break-inside:avoid}
</style></head><body>
<div class="marca"><img src="${LOGO}" alt="Cosmos Cute"><div><div class="nombre">Cosmos Cute</div><div class="eslogan">papelería cute</div></div><div class="fecha">Generado<br>${esc(ahora)}</div></div>
<h1>${esc(titulo)}</h1>${subtitulo ? `<p class="sub">${esc(subtitulo)}</p>` : ''}
${lineas.length ? `<p class="lineas">${lineas.map(esc).join('<br>')}</p>` : '<div style="height:10px"></div>'}
${bloques.map(bloque).join('\n')}
${firmas ? `<div class="firma">${firmas.map((f) => `<div>${esc(f)}</div>`).join('')}</div>` : ''}
<div class="pie"><p>Cosmos Cute · papelería cute<br>cosmoscute.com</p><div class="sello"><img src="${LOGO}" alt=""><b>COSMOS CUTE</b><small>✦ papelería cute ✦</small></div></div>
${imprimir ? `<script>
(function(){var imgs=[].slice.call(document.images),n=imgs.length,listo=false;function go(){if(listo)return;listo=true;setTimeout(function(){window.print()},150)}
if(!n)return go();imgs.forEach(function(i){if(i.complete)--n||go();else{i.onload=i.onerror=function(){--n||go()}}});setTimeout(go,2500)})();
</script>` : ''}
</body></html>`;
}

/** Abre el reporte en una pestaña nueva y lanza la impresión (desde ahí se guarda como PDF). */
export function imprimirReporte(opciones) {
  const w = window.open('', '_blank');
  if (!w) { notificar.aviso('Permite las ventanas emergentes para imprimir el reporte.'); return; }
  w.document.write(htmlReporte(opciones));
  w.document.close();
}
