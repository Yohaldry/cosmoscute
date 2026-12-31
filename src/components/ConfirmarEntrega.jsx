// El cliente llega aquí desde el correo de "pedido entregado" y confirma si lo recibió.
import { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore/lite';
import { db } from '../firebaseTienda';
import { avisoConfirmacionTienda } from '../lib/correos';

export default function ConfirmarEntrega() {
  const [params] = useSearchParams();
  const id = params.get('p') || '';
  const token = params.get('t') || '';
  const numero = params.get('n') || '';
  const [respuesta, setRespuesta] = useState(['si', 'no'].includes(params.get('r')) ? params.get('r') : '');
  const [estado, setEstado] = useState('cargando'); // cargando | listo | error | preguntar

  useEffect(() => {
    if (!id || !token) { setEstado('error'); return; }
    if (!respuesta) { setEstado('preguntar'); return; }
    let activo = true;
    setEstado('cargando');
    updateDoc(doc(db, 'pedidos', id), { confirmacionCliente: { respuesta, token, fecha: serverTimestamp() } })
      .then(() => {
        if (!activo) return;
        setEstado('listo');
        // Un solo aviso a la tienda por respuesta, aunque abran el enlace varias veces
        const clave = `cc-confirmacion-${id}-${respuesta}`;
        if (!localStorage.getItem(clave)) {
          localStorage.setItem(clave, '1');
          avisoConfirmacionTienda(numero, respuesta);
        }
      })
      .catch(() => activo && setEstado('error'));
    return () => { activo = false; };
  }, [id, token, numero, respuesta]);

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-6 py-16 text-center">
      {estado === 'cargando' && <><span className="h-10 w-10 animate-spin rounded-full border-4 border-lavanda-300 border-t-transparent" /><p className="mt-4 text-tinta-500">Guardando tu respuesta…</p></>}
      {estado === 'listo' && (
        <>
          <span className="text-6xl">{respuesta === 'si' ? '💜' : '😟'}</span>
          <h1 className="mt-4 font-display text-2xl font-bold text-tinta">{respuesta === 'si' ? '¡Gracias por confirmar!' : 'Lo sentimos mucho'}</h1>
          <p className="mt-2 text-tinta-500">
            {respuesta === 'si'
              ? <>Nos alegra que tu pedido <strong>{numero}</strong> llegara bien. ¡Esperamos que ames tus cositas! ✨</>
              : <>Ya le avisamos a Cosmos Cute que tu pedido <strong>{numero}</strong> no ha llegado. Te vamos a escribir muy pronto para solucionarlo.</>}
          </p>
          <button onClick={() => setRespuesta(respuesta === 'si' ? 'no' : 'si')} className="mt-5 text-sm font-bold text-lavanda-600 underline">
            {respuesta === 'si' ? '¿Te equivocaste? No lo he recibido' : '¿Ya te llegó? Sí lo recibí'}
          </button>
          {respuesta === 'si' && numero
            ? <Link to={`/resenas?pedido=${encodeURIComponent(numero)}`} className="btn-primario mt-6">⭐ Calificar mi pedido</Link>
            : <Link to="/" className="btn-primario mt-6">Volver a la tienda</Link>}
        </>
      )}
      {estado === 'preguntar' && (
        <>
          <span className="text-6xl">📦</span>
          <h1 className="mt-4 font-display text-2xl font-bold text-tinta">¿Recibiste tu pedido {numero}?</h1>
          <div className="mt-6 flex gap-3">
            <button onClick={() => setRespuesta('si')} className="btn-primario">✅ Sí, lo recibí</button>
            <button onClick={() => setRespuesta('no')} className="btn-suave">❌ No</button>
          </div>
        </>
      )}
      {estado === 'error' && (
        <>
          <span className="text-6xl">🙈</span>
          <h1 className="mt-4 font-display text-2xl font-bold text-tinta">No pudimos guardar tu respuesta</h1>
          <p className="mt-2 text-tinta-500">El enlace no es válido o ya venció. Escríbenos por WhatsApp y te ayudamos.</p>
          <Link to="/" className="btn-primario mt-6">Volver a la tienda</Link>
        </>
      )}
    </div>
  );
}
