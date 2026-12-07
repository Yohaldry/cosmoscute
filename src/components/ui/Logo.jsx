import { optimizarImg } from '../../lib/cloudinary';

export const LOGO_URL = 'https://res.cloudinary.com/dtkirmtfq/image/upload/v1784603746/CosmosCute/uyjhbf3bqmox7ovppbmn.png';

/**
 * Logo de la marca: el ícono va dentro de un "sticker" redondo de tamaño fijo
 * (object-contain, así se ve completo sea cuadrado o alargado) y a su lado el nombre.
 */
export default function Logo({ tamano = 'md', conTexto = true, subtitulo = 'papelería cute', claro = false }) {
  const tam = {
    sm: { caja: 'h-10 w-10', img: 'h-8 w-8', texto: 'text-lg', sub: 'text-[9px]' },
    md: { caja: 'h-12 w-12 sm:h-14 sm:w-14', img: 'h-10 w-10 sm:h-12 sm:w-12', texto: 'text-xl sm:text-2xl', sub: 'text-[10px]' },
    lg: { caja: 'h-20 w-20', img: 'h-[70px] w-[70px]', texto: 'text-3xl', sub: 'text-xs' },
  }[tamano];

  return (
    <span className="inline-flex items-center gap-2.5">
      <span className={`relative grid ${tam.caja} shrink-0 place-items-center rounded-full border-2 border-tinta bg-white shadow-sticker-sm transition-transform duration-300 group-hover:rotate-[-6deg]`}>
        <img
          src={optimizarImg(LOGO_URL, 160)}
          alt="Cosmos Cute"
          width="56"
          height="56"
          className={`${tam.img} object-contain`}
          decoding="async"
        />
      </span>
      {conTexto && (
        <span className="flex flex-col leading-none">
          <span className={`font-display ${tam.texto} font-bold tracking-tight ${claro ? 'text-white' : 'text-tinta'}`}>
            Cosmos<span className="text-chicle-500">Cute</span>
          </span>
          {subtitulo && (
            <span className={`mt-1 font-display ${tam.sub} font-medium uppercase tracking-[0.22em] ${claro ? 'text-white/70' : 'text-tinta-300'}`}>
              {subtitulo}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
