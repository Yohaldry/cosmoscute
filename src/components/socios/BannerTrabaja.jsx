import { Link } from 'react-router-dom';
import { Package, Rocket, ArrowRight, Handshake } from 'lucide-react';

/** Banner "Trabaja con nosotros": lleva a la página de mayoristas y dropshipping. */
export default function BannerTrabaja() {
  return (
    <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6">
      <Link to="/trabaja-con-nosotros" className="group relative block overflow-hidden rounded-5xl border-2 border-tinta bg-gradient-to-br from-limon-100 via-durazno-100 to-chicle-100 p-6 shadow-sticker transition hover:-translate-y-1 hover:shadow-flotante sm:p-10">
        <div className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-lavanda-200/60 blur-2xl" aria-hidden="true" />
        <div className="relative grid items-center gap-6 lg:grid-cols-[1.3fr_1fr]">
          <div>
            <span className="chip bg-white text-durazno-500 ring-1 ring-durazno-200"><Handshake className="h-3.5 w-3.5" /> Trabaja con nosotros</span>
            <h2 className="mt-3 text-3xl font-bold leading-tight text-tinta sm:text-5xl">Vende <span className="text-lavanda-600">Cosmos Cute</span> y gana con nosotras 💜</h2>
            <p className="mt-3 max-w-lg text-tinta-500">Compra al por mayor para tu negocio o crea tu propia tienda en línea sin invertir en inventario.</p>
            <span className="btn-primario mt-6 inline-flex px-6 py-3.5 text-base">Quiero saber más <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rotate-[-2deg] rounded-3xl border-2 border-tinta bg-white p-4 shadow-sticker-sm">
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-durazno-100 text-durazno-500"><Package className="h-5 w-5" /></span>
              <p className="mt-2 font-display text-lg font-bold text-tinta">Mayoristas</p>
              <p className="text-xs text-tinta-500">Precios especiales para revender en tu negocio.</p>
            </div>
            <div className="rotate-[2deg] rounded-3xl border-2 border-tinta bg-white p-4 shadow-sticker-sm">
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-lavanda-100 text-lavanda-600"><Rocket className="h-5 w-5" /></span>
              <p className="mt-2 font-display text-lg font-bold text-tinta">Dropshipping</p>
              <p className="text-xs text-tinta-500">Tu tienda, tus precios, tu link. Nosotras despachamos.</p>
            </div>
          </div>
        </div>
      </Link>
    </section>
  );
}
