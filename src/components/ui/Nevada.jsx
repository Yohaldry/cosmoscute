import { useEffect, useRef } from 'react';

// Nevada con ventarrón: copos que caen y un viento que sube y baja de fuerza
// en ráfagas (de mayor a menor y otra vez). Se dibuja en un solo <canvas> por
// encima de la página, sin capturar toques ni clics. Se detiene con la pestaña
// oculta y respeta "reducir movimiento" del sistema.

const COPOS_CELULAR = 70;
const COPOS_PC = 140;

function crearCopo(ancho, alto, enCualquierAltura) {
  const cerca = Math.random(); // 0 = lejos (pequeño, lento), 1 = cerca (grande, rápido)
  return {
    x: Math.random() * ancho,
    y: enCualquierAltura ? Math.random() * alto : -10 - Math.random() * 40,
    r: 1 + cerca * 2.8,
    vy: 0.35 + cerca * 1.1,
    // Cuánto le afecta el viento: los cercanos se mueven más
    empuje: 0.5 + cerca * 0.9,
    opacidad: 0.45 + cerca * 0.5,
    fase: Math.random() * Math.PI * 2,
    giro: 0.008 + Math.random() * 0.02,
  };
}

/** Fuerza del viento en el tiempo t (segundos): ráfagas que crecen y se calman. */
function viento(t) {
  // Ciclo lento de ventarrón (~14 s) que va de calma a ráfaga fuerte
  const ciclo = (Math.sin(t * 0.45) + 1) / 2; // 0..1
  const intensidad = Math.pow(ciclo, 2.2); // pasa más tiempo en calma y sube con fuerza
  // Pequeñas variaciones para que no se vea mecánico
  const rafagas = Math.sin(t * 1.7) * 0.25 + Math.sin(t * 3.1 + 1.3) * 0.12;
  return 0.25 + intensidad * 4.2 + rafagas * (0.4 + intensidad);
}

export default function Nevada() {
  const lienzo = useRef(null);

  useEffect(() => {
    const canvas = lienzo.current;
    if (!canvas) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = canvas.getContext('2d');
    let ancho = 0;
    let alto = 0;
    let copos = [];
    let cuadro = 0;
    let inicio = performance.now();
    let anterior = inicio;

    const ajustar = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ancho = window.innerWidth;
      alto = window.innerHeight;
      canvas.width = Math.round(ancho * dpr);
      canvas.height = Math.round(alto * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cantidad = ancho < 640 ? COPOS_CELULAR : COPOS_PC;
      while (copos.length < cantidad) copos.push(crearCopo(ancho, alto, true));
      copos.length = cantidad;
    };

    const dibujar = (ahora) => {
      // Paso de tiempo normalizado a 60 fps (y acotado si la pestaña estuvo dormida)
      const paso = Math.min((ahora - anterior) / 16.67, 3);
      anterior = ahora;
      const t = (ahora - inicio) / 1000;
      const v = viento(t);

      ctx.clearRect(0, 0, ancho, alto);
      ctx.fillStyle = '#fff';
      ctx.shadowColor = 'rgba(90, 70, 140, 0.55)';
      ctx.shadowBlur = 4;

      for (const c of copos) {
        c.fase += c.giro * paso;
        // Remolino propio de cada copo + el ventarrón común (con ráfagas también hacia arriba)
        c.x += (Math.sin(c.fase) * 0.6 + v * c.empuje) * paso;
        c.y += (c.vy - Math.max(0, v - 2.5) * 0.12 * c.empuje + Math.cos(c.fase * 1.3) * 0.25) * paso;

        if (c.y > alto + 10 || c.x > ancho + 20 || c.x < -20) {
          Object.assign(c, crearCopo(ancho, alto, false));
          // Con viento fuerte los copos entran también por el costado izquierdo
          if (v > 1.5 && Math.random() < 0.55) {
            c.x = -10;
            c.y = Math.random() * alto;
          }
        }

        ctx.globalAlpha = c.opacidad;
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
        ctx.fill();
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

    ajustar();
    cuadro = requestAnimationFrame(dibujar);
    window.addEventListener('resize', ajustar);
    document.addEventListener('visibilitychange', visibilidad);
    return () => {
      cancelAnimationFrame(cuadro);
      window.removeEventListener('resize', ajustar);
      document.removeEventListener('visibilitychange', visibilidad);
    };
  }, []);

  return <canvas ref={lienzo} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[45] h-full w-full" />;
}
