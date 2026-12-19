import React, { useEffect, useRef } from 'react';
import { MAQUETA } from '../data/maqueta';
import { ESCENA, PERIODO_MS, cupula, debeAnimar, encuadre, ondasEn, torre, type Punto } from '../lib/radio/maqueta';

/**
 * Lo que se mueve encima de la maqueta de la radio: las cúpulas de onda que salen
 * de la torre y tiñen la tierra al pasar, los arcos de la emisión en la punta y la
 * luz de aviso.
 *
 * Va en un lienzo transparente puesto ENCIMA de la imagen de la maqueta y con
 * `mix-blend-mode: multiply`: el rojo oscurece lo de debajo como una tinta, y las
 * sombras del relieve siguen viéndose a través del tinte. El lienzo dibuja en las
 * coordenadas de la escena con el mismo encuadre que la imagen (`object-fit:
 * cover`), así que las ondas salen de la torre de la imagen.
 *
 * Sólo se anima con la tarjeta a la vista y la pestaña delante; con «reducir
 * movimiento» queda un fotograma quieto. `data-animando` dice en qué está.
 */

const ROJO = '200,36,26';
/** El fotograma que se queda quieto: una onda cerca de la torre y otra lejos. */
const FASE_QUIETA = 0.3;

function trazo(ctx: CanvasRenderingContext2D, puntos: Punto[]) {
  ctx.beginPath();
  puntos.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

export const OndasMaqueta: React.FC<{ encendida: boolean }> = ({ encendida }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const encendidaRef = useRef(encendida);
  useEffect(() => {
    encendidaRef.current = encendida;
  }, [encendida]);

  useEffect(() => {
    const lienzo = ref.current;
    const ctx = lienzo?.getContext('2d');
    if (!lienzo || !ctx) return;

    const mascara = new Image();
    mascara.src = MAQUETA.mascara;
    // El tinte se pinta aparte y se recorta con la máscara de tierra antes de pasarlo.
    const capa = document.createElement('canvas');
    const cc = capa.getContext('2d');
    const { punta } = torre(MAQUETA.zEmisor);

    let ppp = 1;
    let marco = encuadre(1, 1);
    const medir = () => {
      const caja = lienzo.getBoundingClientRect();
      ppp = Math.min(2, window.devicePixelRatio || 1);
      lienzo.width = capa.width = Math.max(1, Math.round(caja.width * ppp));
      lienzo.height = capa.height = Math.max(1, Math.round(caja.height * ppp));
      marco = encuadre(caja.width, caja.height);
    };
    /** Las dos de la escena a la pantalla: se dibuja todo en unidades de la escena. */
    const enEscena = (c: CanvasRenderingContext2D) =>
      c.setTransform(ppp * marco.escala, 0, 0, ppp * marco.escala, ppp * marco.dx, ppp * marco.dy);
    /** Un grosor de `px` píxeles de pantalla, en unidades de la escena. */
    const px = (n: number) => n / marco.escala;

    const pintar = (fase: number) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, lienzo.width, lienzo.height);
      const ondas = ondasEn(fase).map((o) => ({ ...o, cupula: cupula(o.radio, MAQUETA.zEmisor) }));

      // 1. El tinte de la tierra donde pasa la onda: tres trazos anchos y suaves, recortados a la tierra.
      if (cc && mascara.complete && mascara.naturalWidth) {
        cc.setTransform(1, 0, 0, 1, 0, 0);
        cc.globalCompositeOperation = 'source-over';
        cc.clearRect(0, 0, capa.width, capa.height);
        enEscena(cc);
        cc.lineJoin = 'round';
        for (const o of ondas) {
          for (const [ancho, alfa] of [[90, 0.1], [52, 0.16], [22, 0.22]] as const) {
            cc.strokeStyle = `rgba(226,64,50,${alfa * o.vida})`;
            cc.lineWidth = ancho * Math.min(1, o.radio / 120);
            trazo(cc, o.cupula.paralelos[0]);
          }
        }
        cc.globalCompositeOperation = 'destination-in';
        cc.drawImage(mascara, 0, 0, ESCENA.ancho, ESCENA.alto);
        ctx.drawImage(capa, 0, 0);
      }

      enEscena(ctx);
      ctx.lineCap = 'round';
      // 2. Las cúpulas: la mitad de detrás más tenue, para que se lea el volumen.
      for (const o of ondas) {
        if (o.vida < 0.01) continue;
        for (const delante of [false, true]) {
          const k = delante ? 1 : 0.45;
          o.cupula.paralelos.forEach((p, i) => {
            ctx.strokeStyle = `rgba(${ROJO},${o.vida * k * (i === 0 ? 0.95 : 0.55 - i * 0.07)})`;
            ctx.lineWidth = px(i === 0 ? 1.6 : 0.8);
            trazo(ctx, delante ? p.slice(0, 33) : p.slice(32));
          });
          ctx.strokeStyle = `rgba(${ROJO},${o.vida * k * 0.35})`;
          ctx.lineWidth = px(0.7);
          o.cupula.meridianos.forEach((m, i) => {
            const seno = Math.sin((i / o.cupula.meridianos.length) * Math.PI * 2);
            if (seno >= 0 === delante) trazo(ctx, m);
          });
        }
      }

      // 3. La emisión en la punta: tres arcos a cada lado que laten hacia fuera.
      const [tx, ty] = punta;
      ctx.lineWidth = px(1.3);
      for (let k = 0; k < 3; k++) {
        const alfa = Math.max(0, Math.sin(Math.PI * 2 * fase * 4 - k * 1.1)) * 0.85 + 0.15;
        ctx.strokeStyle = `rgba(196,38,29,${alfa})`;
        const r = 16 + k * 13;
        for (const lado of [0, Math.PI]) {
          ctx.beginPath();
          ctx.arc(tx, ty + 6, r, lado - 0.62, lado + 0.62);
          ctx.stroke();
        }
      }

      // 4. La luz de aviso, que parpadea.
      const brillo = 0.35 + 0.65 * (0.5 + 0.5 * Math.cos(Math.PI * 2 * fase * 3));
      const luz = ctx.createRadialGradient(tx, ty, 0, tx, ty, 16);
      luz.addColorStop(0, `rgba(255,59,40,${brillo})`);
      luz.addColorStop(1, 'rgba(255,59,40,0)');
      ctx.fillStyle = luz;
      ctx.fillRect(tx - 16, ty - 16, 32, 32);
    };

    const movimiento = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    let cuadro = 0;
    let fase = FASE_QUIETA;
    let antes = 0;

    const paso = (t: number) => {
      // Encendida, la emisión va más deprisa: se nota que está sonando.
      const periodo = encendidaRef.current ? PERIODO_MS * 0.7 : PERIODO_MS;
      if (antes) fase = (fase + Math.min(100, t - antes) / periodo) % 1;
      antes = t;
      pintar(fase);
      cuadro = requestAnimationFrame(paso);
    };
    const decidir = () => {
      const animar = debeAnimar({ visible, oculta: document.hidden, menosMovimiento: movimiento.matches });
      lienzo.dataset.animando = animar ? 'si' : 'no';
      if (animar && !cuadro) {
        antes = 0;
        cuadro = requestAnimationFrame(paso);
      } else if (!animar && cuadro) {
        cancelAnimationFrame(cuadro);
        cuadro = 0;
      }
      if (!animar && movimiento.matches) {
        fase = FASE_QUIETA;
        pintar(fase);
      }
    };

    medir();
    pintar(fase);
    const alCargar = () => {
      if (!cuadro) pintar(fase);
    };
    mascara.addEventListener('load', alCargar);
    const tamano = new ResizeObserver(() => {
      medir();
      pintar(fase);
    });
    tamano.observe(lienzo);
    const vista = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      decidir();
    });
    vista.observe(lienzo);
    document.addEventListener('visibilitychange', decidir);
    movimiento.addEventListener('change', decidir);
    decidir();

    return () => {
      cancelAnimationFrame(cuadro);
      tamano.disconnect();
      vista.disconnect();
      document.removeEventListener('visibilitychange', decidir);
      movimiento.removeEventListener('change', decidir);
      mascara.removeEventListener('load', alCargar);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      data-ondas
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 h-full w-full mix-blend-multiply"
    />
  );
};
