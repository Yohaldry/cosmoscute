import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { temporadaDe, buscarTemporada } from '../../lib/temporadas';

// Efectos de temporada: según la fecha se elige la celebración (Navidad, Halloween,
// Amor y Amistad…) y se animan sus partículas en un solo <canvas> por encima de la
// página, sin capturar toques ni clics. Se pausa con la pestaña oculta y no se
// muestra si el sistema pide reducir movimiento.
//
// Vista previa: agrega ?efecto=halloween (u otro id) a la dirección; ?efecto=auto
// vuelve al calendario y ?efecto=ninguno los apaga en ese navegador.

const CLAVE_VISTA = 'cosmos_efecto';
const azar = (a, b) => a + Math.random() * (b - a);
const elegir = (lista) => lista[Math.floor(Math.random() * lista.length)];

/** Fuerza del ventarrón en el tiempo t (s): ciclos de calma a ráfaga fuerte. */
function viento(t) {
  const ciclo = (Math.sin(t * 0.45) + 1) / 2;
  const intensidad = Math.pow(ciclo, 2.2);
  const rafagas = Math.sin(t * 1.7) * 0.25 + Math.sin(t * 3.1 + 1.3) * 0.12;
  return 0.25 + intensidad * 4.2 + rafagas * (0.4 + intensidad);
}

// Los emojis se dibujan una vez en un lienzo pequeño y luego se copian (mucho más rápido)
const imagenes = new Map();
function imagenEmoji(emoji) {
  if (!imagenes.has(emoji)) {
    const c = document.createElement('canvas');
    c.width = c.height = 72;
    const x = c.getContext('2d');
    x.font = '56px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(emoji, 36, 40);
    imagenes.set(emoji, c);
  }
  return imagenes.get(emoji);
}


function nuevaParticula(capa, ancho, alto, alInicio) {
  const cerca = Math.random();
  const p = {
    sprite: elegir(capa.sprites || ['copo']),
    color: capa.colores ? elegir(capa.colores) : '#fff',
    tam: capa.tam ? capa.tam[0] + cerca * (capa.tam[1] - capa.tam[0]) : 4,
    vel: capa.vel ? capa.vel[0] + cerca * (capa.vel[1] - capa.vel[0]) : 1,
    empuje: 0.5 + cerca * 0.9,
    alfa: 0.55 + cerca * 0.4,
    fase: Math.random() * Math.PI * 2,
    giroFase: azar(0.008, 0.028),
    rot: Math.random() * Math.PI * 2,
    vr: capa.giro ? azar(-0.04, 0.04) : 0,
    voltea: Math.random() * Math.PI * 2,
    x: Math.random() * ancho,
    y: 0,
  };
  if (capa.tipo === 'cae') p.y = alInicio ? Math.random() * alto : -p.tam - Math.random() * 60;
  if (capa.tipo === 'sube') p.y = alInicio ? Math.random() * alto : alto + p.tam + Math.random() * 60;
  if (capa.tipo === 'vuela') {
    p.dir = capa.soloDerecha || Math.random() < 0.5 ? 1 : -1;
    p.x = alInicio ? Math.random() * ancho : p.dir > 0 ? -40 : ancho + 40;
    p.base = azar(alto * 0.08, alto * 0.75);
    p.y = p.base;
    p.amp = azar(10, 40);
  }
  if (capa.tipo === 'cuelga') {
    p.x = azar(ancho * 0.08, ancho * 0.92);
    p.largoMax = azar(alto * 0.18, alto * 0.42);
    p.vel = azar(0.25, 0.5);
  }
  if (capa.tipo === 'destello') {
    p.y = Math.random() * alto;
    p.vel = azar(0.6, 1.6);
  }
  return p;
}

function dibujarSprite(ctx, p, alfa, escalaY = 1, espejo = false) {
  ctx.globalAlpha = Math.max(0, Math.min(1, alfa));
  if (p.sprite === 'copo') {
    ctx.fillStyle = '#fff';
    ctx.shadowColor = 'rgba(90, 70, 140, 0.55)';
    ctx.shadowBlur = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.tam / 2 + 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    return;
  }
  if (p.sprite === 'chispa') {
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.tam, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    return;
  }
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rot);
  if (p.sprite === 'confeti') {
    // Papelito que da vueltas (se achica y se agranda como si girara en 3D)
    ctx.scale(1, Math.cos(p.voltea));
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.tam / 2, -p.tam / 4, p.tam, p.tam / 2);
  } else {
    ctx.scale(espejo ? -1 : 1, escalaY);
    const s = p.tam * 1.25;
    ctx.drawImage(imagenEmoji(p.sprite), -s / 2, -s / 2, s, s);
  }
  ctx.restore();
}

/** Celebración que toca mostrar: la del calendario o la vista previa elegida. */
function useTemporada() {
  const { search } = useLocation();
  const [vista, setVista] = useState(() => {
    try { return sessionStorage.getItem(CLAVE_VISTA) || ''; } catch { return ''; }
  });
  useEffect(() => {
    const pedido = new URLSearchParams(search).get('efecto');
    if (!pedido) return;
    const valor = pedido === 'auto' ? '' : pedido;
    try { valor ? sessionStorage.setItem(CLAVE_VISTA, valor) : sessionStorage.removeItem(CLAVE_VISTA); } catch { /* privado */ }
    setVista(valor);
  }, [search]);
  // Se revisa cada hora por si la fecha cambia con la página abierta
  const [hora, setHora] = useState(() => Math.floor(Date.now() / 3600000));
  useEffect(() => {
    const id = setInterval(() => setHora(Math.floor(Date.now() / 3600000)), 60000);
    return () => clearInterval(id);
  }, []);
  return useMemo(() => {
    if (vista === 'ninguno') return null;
    return (vista && buscarTemporada(vista)) || temporadaDe(new Date(hora * 3600000));
  }, [vista, hora]);
}

export default function EfectosTemporada() {
  const temporada = useTemporada();
  const { pathname } = useLocation();
  const enPanel = pathname.startsWith('/admin');
  const lienzo = useRef(null);
  const [sinMovimiento] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    const canvas = lienzo.current;
    if (!canvas || !temporada || sinMovimiento) return;
    const ctx = canvas.getContext('2d');
    // En el panel (herramienta de trabajo) el efecto es más discreto
    const factor = enPanel ? 0.6 : 1;
    let ancho = 0;
    let alto = 0;
    let capas = [];
    let cuadro = 0;
    const inicio = performance.now();
    let anterior = inicio;

    const preparar = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ancho = window.innerWidth;
      alto = window.innerHeight;
      canvas.width = Math.round(ancho * dpr);
      canvas.height = Math.round(alto * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const movil = ancho < 640;
      capas = temporada.capas.map((capa, i) => {
        const anterior = capas[i];
        if (capa.tipo === 'fuegos') return anterior || { capa, estallidos: [], proximo: 0.3 };
        const cantidad = Math.max(1, Math.round((capa.cantidad?.[movil ? 0 : 1] ?? 20) * factor));
        const lista = anterior?.particulas || [];
        while (lista.length < cantidad) lista.push(nuevaParticula(capa, ancho, alto, true));
        lista.length = cantidad;
        return { capa, particulas: lista };
      });
    };

    const estallar = (estado) => {
      const { capa } = estado;
      const cx = azar(ancho * 0.12, ancho * 0.88);
      const cy = azar(alto * 0.1, alto * 0.42);
      const color = elegir(capa.colores);
      const chispas = [];
      const n = ancho < 640 ? 34 : 48;
      for (let k = 0; k < n; k++) {
        const ang = (k / n) * Math.PI * 2 + azar(-0.08, 0.08);
        const v = azar(1.4, 3.2);
        chispas.push({ x: cx, y: cy, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, vida: 1, color: Math.random() < 0.3 ? elegir(capa.colores) : color });
      }
      estado.estallidos.push(chispas);
    };

    const dibujar = (ahora) => {
      const paso = Math.min((ahora - anterior) / 16.67, 3);
      anterior = ahora;
      const t = (ahora - inicio) / 1000;
      const v = viento(t);
      ctx.clearRect(0, 0, ancho, alto);

      for (const estado of capas) {
        const { capa } = estado;

        if (capa.tipo === 'fuegos') {
          estado.proximo -= paso / 60;
          if (estado.proximo <= 0) {
            estallar(estado);
            const [a, b] = capa.pausa || [1.1, 2.6];
            estado.proximo = azar(a, b);
          }
          estado.estallidos = estado.estallidos.filter((chispas) => {
            let viva = false;
            for (const c of chispas) {
              if (c.vida <= 0) continue;
              viva = true;
              c.vx *= 0.985; c.vy = c.vy * 0.985 + 0.035 * paso;
              c.x += c.vx * paso; c.y += c.vy * paso;
              c.vida -= 0.012 * paso;
              ctx.globalAlpha = Math.max(0, c.vida);
              ctx.fillStyle = c.color;
              ctx.shadowColor = c.color;
              ctx.shadowBlur = 6;
              ctx.beginPath();
              ctx.arc(c.x, c.y, 2.4, 0, Math.PI * 2);
              ctx.fill();
            }
            return viva;
          });
          ctx.shadowBlur = 0;
          continue;
        }

        for (const p of estado.particulas) {
          p.fase += p.giroFase * paso;
          p.rot += p.vr * paso;
          p.voltea += 0.08 * paso;
          const empujeViento = capa.viento ? v * p.empuje : 0;

          if (capa.tipo === 'cae') {
            p.x += (Math.sin(p.fase) * 0.6 + empujeViento) * paso;
            p.y += (p.vel - (capa.viento ? Math.max(0, v - 2.5) * 0.12 * p.empuje : 0) + Math.cos(p.fase * 1.3) * 0.25) * paso;
            if (p.y > alto + p.tam + 10 || p.x > ancho + 40 || p.x < -40) {
              Object.assign(p, nuevaParticula(capa, ancho, alto, false));
              if (capa.viento && v > 1.5 && Math.random() < 0.55) { p.x = -10; p.y = Math.random() * alto; }
            }
            dibujarSprite(ctx, p, p.alfa);
          } else if (capa.tipo === 'sube') {
            p.y -= p.vel * paso;
            p.x += (Math.sin(p.fase) * 0.7 + empujeViento * 0.5) * paso;
            const alfa = capa.parpadeo ? p.alfa * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.2 + p.fase * 3))) : p.alfa;
            if (p.y < -p.tam - 20 || p.x > ancho + 40 || p.x < -40) Object.assign(p, nuevaParticula(capa, ancho, alto, false));
            dibujarSprite(ctx, p, alfa);
          } else if (capa.tipo === 'vuela') {
            p.x += (p.vel * 1.6 * p.dir + empujeViento * 0.6) * paso;
            p.y = p.base + Math.sin(p.fase * 2.5) * p.amp;
            if (!capa.aleteo) p.rot = Math.sin(p.fase * 3) * 0.25;
            const escalaY = capa.aleteo ? 0.55 + 0.45 * Math.abs(Math.sin(t * 11 + p.fase)) : 1;
            if (p.x > ancho + 60 || p.x < -60) Object.assign(p, nuevaParticula(capa, ancho, alto, false));
            dibujarSprite(ctx, p, p.alfa, escalaY, p.dir < 0);
          } else if (capa.tipo === 'cuelga') {
            // Araña que baja y sube por su hilo, balanceándose
            const largo = 20 + p.largoMax * (0.5 + 0.5 * Math.sin(t * p.vel + p.fase));
            const x = p.x + Math.sin(t * 1.3 + p.fase) * 6;
            ctx.globalAlpha = 0.5;
            ctx.strokeStyle = '#6b6280';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(p.x, 0);
            ctx.lineTo(x, largo);
            ctx.stroke();
            dibujarSprite(ctx, { ...p, x, y: largo + p.tam * 0.5, rot: Math.sin(t * 1.3 + p.fase) * 0.15 }, 0.9);
          } else if (capa.tipo === 'destello') {
            const brillo = Math.pow(Math.max(0, Math.sin(t * p.vel + p.fase)), 3);
            if (brillo > 0.02) dibujarSprite(ctx, p, brillo * 0.8);
          }
        }
      }
      ctx.globalAlpha = 1;
      cuadro = requestAnimationFrame(dibujar);
    };

    const visibilidad = () => {
      cancelAnimationFrame(cuadro);
      if (!document.hidden) {
        anterior = performance.now();
        cuadro = requestAnimationFrame(dibujar);
      }
    };

    preparar();
    cuadro = requestAnimationFrame(dibujar);
    window.addEventListener('resize', preparar);
    document.addEventListener('visibilitychange', visibilidad);
    return () => {
      cancelAnimationFrame(cuadro);
      window.removeEventListener('resize', preparar);
      document.removeEventListener('visibilitychange', visibilidad);
      ctx.clearRect(0, 0, ancho, alto);
    };
  }, [temporada, enPanel, sinMovimiento]);

  if (!temporada || sinMovimiento) return null;
  return (
    <>
      {/* Halloween: bordes en penumbra, sin tapar el contenido */}
      {temporada.oscuro && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[44]" style={{ background: 'radial-gradient(ellipse at center, transparent 55%, rgba(20, 8, 35, 0.38) 100%)' }} />
      )}
      <canvas ref={lienzo} aria-hidden="true" data-efecto={temporada.id} className="pointer-events-none fixed inset-0 z-[45] h-full w-full" />
    </>
  );
}
