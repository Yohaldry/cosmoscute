import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Package, Rocket, Check, Handshake, UserRound, Clock, CheckCircle2, XCircle, ArrowRight } from 'lucide-react';
import { useSesionCliente } from '../cliente/SesionCliente';
import { leerSolicitudes, MINIMO_MAYORISTA } from '../../lib/socios';
import { formatearPrecio } from '../../lib/tienda';

const OPCIONES = {
  mayorista: {
    titulo: 'Mayorista',
    icono: Package,
    tono: 'bg-durazno-100 text-durazno-500',
    resumen: 'Para tiendas, papelerías y emprendedoras que compran por cantidad para revender.',
    puntos: [
      'Precios especiales al por mayor en todo el catálogo',
      `Pedido mínimo de ${formatearPrecio(MINIMO_MAYORISTA)}`,
      'Panel propio para pedir cuando quieras',
      'Ves tus pedidos por recibir y tu historial',
    ],
    ruta: '/mayorista',
  },
  dropshipping: {
    titulo: 'Dropshipping',
    icono: Rocket,
    tono: 'bg-lavanda-100 text-lavanda-600',
    resumen: 'Para quienes quieren vender en línea sin comprar inventario ni hacer envíos.',
    puntos: [
      'Tu propia tienda con tu link para compartir',
      'Tú pones los precios; tu ganancia es la diferencia',
      'Cosmos Cute despacha y atiende el pedido',
      'Billetera con tus ganancias pendientes y disponibles',
    ],
    ruta: '/dropshipping',
  },
};

const PASOS = [
  ['Crea tu cuenta', 'Elige si quieres ser mayorista o hacer dropshipping.'],
  ['Completa tu perfil', 'Foto, documento y dirección: así sabemos con quién trabajamos.'],
  ['Te aprobamos', 'Revisamos tu postulación y te avisamos por WhatsApp.'],
  ['¡A vender!', 'Entras a tu panel con tus precios especiales.'],
];

function EstadoPostulacion({ tipo, solicitud, aprobado }) {
  const o = OPCIONES[tipo];
  if (aprobado) return <Link to={o.ruta} className="btn-primario w-full py-3">Entrar a mi panel de {o.titulo.toLowerCase()} <ArrowRight className="h-4 w-4" /></Link>;
  if (!solicitud) return null;
  const [Icono, texto, clase] = {
    pendiente: [Clock, 'Tu postulación está en revisión. Te avisaremos por WhatsApp 💜', 'bg-limon-50 text-durazno-500'],
    rechazada: [XCircle, 'Tu postulación no fue aprobada. Puedes volver a postularte.', 'bg-chicle-50 text-chicle-600'],
    aprobada: [CheckCircle2, 'Aprobada', 'bg-menta-50 text-menta-600'],
  }[solicitud.estado] || [Clock, solicitud.estado, ''];
  return <p className={`flex items-center gap-2 rounded-2xl p-3 text-sm font-bold ${clase}`}><Icono className="h-4 w-4 shrink-0" />{texto}</p>;
}

/** Página para mayoristas y dropshippers: explica cada opción y lleva al registro o al panel. */
export default function TrabajaConNosotros() {
  const navigate = useNavigate();
  const { usuario, perfil, abrirAcceso, unirseComoSocio, esMayorista, esDropshipper } = useSesionCliente();
  const [solicitudes, setSolicitudes] = useState({});

  useEffect(() => {
    if (usuario) leerSolicitudes(usuario.uid).then(setSolicitudes).catch(() => {});
    else setSolicitudes({});
  }, [usuario]);

  const empezar = async (tipo) => {
    const enviada = await unirseComoSocio(tipo);
    if (enviada) navigate(OPCIONES[tipo].ruta);
    else if (usuario) leerSolicitudes(usuario.uid).then(setSolicitudes).catch(() => {});
  };

  // Tras entrar, cuando cargue el perfil, lleva al socio aprobado a su panel.
  const [irAlPanel, setIrAlPanel] = useState(false);
  useEffect(() => {
    if (!irAlPanel || !perfil) return;
    setIrAlPanel(false);
    if (esMayorista) navigate(OPCIONES.mayorista.ruta);
    else if (esDropshipper) navigate(OPCIONES.dropshipping.ruta);
  }, [irAlPanel, perfil, esMayorista, esDropshipper, navigate]);

  const entrar = async () => {
    if (await abrirAcceso('Entra a tu cuenta de socio')) setIrAlPanel(true);
  };

  return (
    <div className="pb-32">
      <section className="bg-galaxia relative overflow-hidden px-4 pb-14 pt-10 text-center text-white sm:px-6">
        <span className="chip mx-auto bg-white/10 text-limon-200 ring-1 ring-white/20"><Handshake className="h-3.5 w-3.5" /> Trabaja con nosotros</span>
        <h1 className="mx-auto mt-3 max-w-3xl text-4xl font-bold leading-tight sm:text-6xl">Crece con <span className="text-lavanda-300">Cosmos Cute</span> 🪐</h1>
        <p className="mx-auto mt-3 max-w-xl text-white/80">Dos formas de vender nuestra papelería cute: compra al por mayor para tu negocio o arma tu propia tienda en línea sin inventario.</p>
        {usuario ? (
          <p className="mx-auto mt-5 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm"><UserRound className="h-4 w-4" /> Entraste como <strong>{perfil?.nombre || usuario.email}</strong></p>
        ) : (
          <button onClick={entrar} className="mx-auto mt-5 block text-sm font-bold text-white underline underline-offset-4">¿Ya tienes cuenta de socio? Entra aquí</button>
        )}
      </section>

      <section className="mx-auto -mt-8 grid max-w-5xl gap-5 px-4 sm:px-6 md:grid-cols-2">
        {Object.entries(OPCIONES).map(([tipo, o]) => {
          const aprobado = tipo === 'mayorista' ? esMayorista : esDropshipper;
          const solicitud = solicitudes[tipo];
          const puedePostular = !aprobado && solicitud?.estado !== 'pendiente';
          return (
            <article key={tipo} className="flex flex-col rounded-4xl border-2 border-tinta bg-white p-6 shadow-sticker">
              <span className={`grid h-14 w-14 place-items-center rounded-2xl ${o.tono}`}><o.icono className="h-7 w-7" /></span>
              <h2 className="mt-3 font-display text-2xl font-bold text-tinta">{o.titulo}</h2>
              <p className="mt-1 text-sm text-tinta-500">{o.resumen}</p>
              <ul className="mt-4 flex-1 space-y-2">
                {o.puntos.map((p) => <li key={p} className="flex items-start gap-2 text-sm text-tinta-700"><Check className="mt-0.5 h-4 w-4 shrink-0 text-menta-500" />{p}</li>)}
              </ul>
              <div className="mt-5 space-y-2">
                <EstadoPostulacion tipo={tipo} solicitud={solicitud} aprobado={aprobado} />
                {puedePostular && (
                  <button onClick={() => empezar(tipo)} className="btn-primario w-full py-3.5 text-base">
                    {usuario ? `Postularme como ${o.titulo.toLowerCase()}` : `Registrarme como ${o.titulo.toLowerCase()}`} <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </section>

      <section className="mx-auto max-w-5xl px-4 pt-14 sm:px-6">
        <h2 className="text-center font-display text-2xl font-bold text-tinta">¿Cómo funciona?</h2>
        <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PASOS.map(([t, d], i) => (
            <li key={t} className="rounded-3xl border-2 border-tinta-50 bg-white p-5">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-lavanda-500 font-display font-bold text-white">{i + 1}</span>
              <p className="mt-3 font-display font-bold text-tinta">{t}</p>
              <p className="text-sm text-tinta-500">{d}</p>
            </li>
          ))}
        </ol>
        <p className="mt-8 text-center text-sm text-tinta-500">¿Solo quieres comprar? No necesitas cuenta: <Link to="/" className="font-bold text-lavanda-600 underline">vuelve a la tienda</Link>, agrega tus productos al carrito y haz tu pedido.</p>
      </section>
    </div>
  );
}
