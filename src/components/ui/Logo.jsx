import { optimizarImg } from '../../lib/cloudinary';
import { Destello } from './Cosmos';

export const LOGO_URL = 'https://res.cloudinary.com/dtkirmtfq/image/upload/v1784603746/CosmosCute/uyjhbf3bqmox7ovppbmn.png';

const TAMANOS = {
  sm: { caja: 'h-10 w-10', img: 'h-8 w-8', texto: 'text-lg', sub: 'text-[9px]', estrella: 'h-2.5 w-2.5' },
  md: { caja: 'h-12 w-12 sm:h-14 sm:w-14', img: 'h-10 w-10 sm:h-12 sm:w-12', texto: 'text-xl sm:text-[26px]', sub: 'text-[10px]', estrella: 'h-3 w-3' },
  lg: { caja: 'h-20 w-20', img: 'h-[70px] w-[70px]', texto: 'text-3xl', sub: 'text-xs', estrella: 'h-4 w-4' },
  xl: { caja: 'h-28 w-28 sm:h-36 sm:w-36', img: 'h-24 w-24 sm:h-32 sm:w-32', texto: 'text-4xl sm:text-6xl', sub: 'text-xs sm:text-sm', estrella: 'h-5 w-5' },
};

/**
 * Logo de la marca: el ícono va dentro de un "planeta" redondo con un anillo en órbita
 * y una estrellita girando alrededor; a su lado, el nombre Cosmos Cute.
 */
export default function Logo({ tamano = 'md', conTexto = true, subtitulo = 'papelería cute', claro = false, orbita = true }) {
  const tam = TAMANOS[tamano] || TAMANOS.md;

  return (
    <span className="inline-flex items-center gap-2.5 sm:gap-3">
      <span className={`relative grid ${tam.caja} shrink-0 place-items-center`}>
        {orbita && (
          <>
            {/* Anillo de órbita */}
            <span className="pointer-events-none absolute -inset-1.5 rounded-full border-2 border-dashed border-lavanda-300/80" aria-hidden="true" />
            {/* Estrellita que gira alrededor del logo */}
            <span className="pointer-events-none absolute -inset-1.5 animate-orbita" aria-hidden="true">
              <Destello className={`absolute -top-1.5 left-1/2 -translate-x-1/2 ${tam.estrella} drop-shadow`} color="#FFE066" />
            </span>
          </>
        )}
        <span className="relative grid h-full w-full place-items-center rounded-full border-2 border-tinta bg-white shadow-sticker-sm transition-transform duration-300 group-hover:rotate-[-8deg] group-hover:scale-105">
          <img
            src={optimizarImg(LOGO_URL, tamano === 'xl' ? 320 : 160)}
            alt="Cosmos Cute"
            width="56"
            height="56"
            className={`${tam.img} rounded-full object-contain`}
            decoding="async"
          />
        </span>
      </span>
      {conTexto && (
        <span className="flex flex-col leading-none">
          <span className={`font-display ${tam.texto} font-bold tracking-tight ${claro ? 'text-white' : 'text-tinta'}`}>
            Cosmos <span className={claro ? 'text-lavanda-300' : 'text-lavanda-500'}>Cute</span>
          </span>
          {subtitulo && (
            <span className={`mt-1 font-display ${tam.sub} font-semibold uppercase tracking-[0.22em] ${claro ? 'text-white/70' : 'text-lavanda-400'}`}>
              {subtitulo}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
