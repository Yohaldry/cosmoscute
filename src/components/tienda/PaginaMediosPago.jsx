import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CreditCard, ShieldCheck, MessageCircle, ArrowLeft } from 'lucide-react';
import TarjetasMediosPago from './TarjetasMediosPago';
import { obtenerMediosPago, enlaceWhatsApp } from '../../lib/tienda';

/** Hook: medios de pago publicados en la tienda. */
export function useMediosPago() {
  const [datos, setDatos] = useState(null);
  useEffect(() => {
    let vivo = true;
    obtenerMediosPago().then((d) => vivo && setDatos(d)).catch(() => vivo && setDatos({ mensaje: '', metodos: [] }));
    return () => { vivo = false; };
  }, []);
  return datos;
}

export const MENSAJE_POR_DEFECTO = 'Cuando pagues, envíanos el comprobante por WhatsApp con tu número de pedido para despacharlo 💜';

/** Página pública: /medios-de-pago */
export default function PaginaMediosPago() {
  const datos = useMediosPago();
  useEffect(() => { document.title = 'Medios de pago · Cosmos Cute'; }, []);
  return (
    <div className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6">
      <Link to="/" className="mb-4 inline-flex items-center gap-1.5 text-sm font-bold text-tinta-400 hover:text-lavanda-600"><ArrowLeft className="h-4 w-4" /> Volver a la tienda</Link>
      <section className="relative overflow-hidden rounded-3xl border-2 border-tinta bg-gradient-to-br from-lavanda-100 via-white to-chicle-100 p-4 shadow-sticker sm:rounded-4xl sm:p-8">
        <span className="pointer-events-none absolute -right-4 -top-4 text-[80px] leading-none opacity-20 sm:-right-6 sm:-top-6 sm:text-[120px]" aria-hidden="true">💳</span>
        <span className="chip bg-white text-lavanda-600"><CreditCard className="h-3.5 w-3.5" /> Paga fácil y seguro</span>
        <h1 className="mt-2 font-display text-2xl font-bold text-tinta sm:mt-3 sm:text-4xl">Medios de pago</h1>
        <p className="mt-1 max-w-xl text-xs text-tinta-500 sm:mt-2 sm:text-base">Elige cómo quieres pagar: copia el número con un toque o escanea el código QR desde la app de tu banco. ✨</p>
      </section>

      <div className="mt-4 sm:mt-6">
        {!datos ? (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">{[0, 1, 2, 3].map((i) => <div key={i} className="esqueleto h-44 rounded-3xl" />)}</div>
        ) : datos.metodos.length ? (
          <TarjetasMediosPago metodos={datos.metodos} />
        ) : (
          <p className="rounded-3xl border-2 border-dashed border-tinta-100 p-8 text-center text-sm text-tinta-400">Pronto publicaremos nuestros medios de pago. Escríbenos por WhatsApp y te ayudamos 💜</p>
        )}
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <div className="flex items-start gap-3 rounded-3xl bg-menta-50 p-4">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-menta-600" />
          <p className="text-sm text-tinta-600">{datos?.mensaje || MENSAJE_POR_DEFECTO}</p>
        </div>
        <a href={enlaceWhatsApp('¡Hola Cosmos Cute! ✨ Te envío el comprobante de pago de mi pedido.')} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-3xl border-2 border-tinta bg-[#25D366] p-4 font-display font-bold text-white shadow-sticker-sm transition hover:-translate-y-0.5">
          <MessageCircle className="h-5 w-5" /> Enviar comprobante por WhatsApp
        </a>
      </div>
    </div>
  );
}
