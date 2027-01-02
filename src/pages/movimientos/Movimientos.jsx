import { useState, useEffect, useMemo } from 'react';
import { collection, onSnapshot, query, orderBy, where, limit } from 'firebase/firestore';
import { db } from '../../firebase';
import { Search, ArrowDownCircle, ArrowUpCircle, ShoppingBag, FileText, Trash2, Undo2, Printer } from 'lucide-react';
import { imprimirReporte } from '../../lib/reporte';

const TAMANO_PAGINA = 150;

export const TIPOS_MOVIMIENTO = {
  carga: { texto: 'Cargo', signo: '+', icono: ArrowUpCircle, chip: 'bg-menta-100 text-menta-600', barra: 'bg-menta-400', numero: 'text-menta-600' },
  descargo: { texto: 'Descargo', signo: '−', icono: ArrowDownCircle, chip: 'bg-durazno-100 text-durazno-500', barra: 'bg-durazno-400', numero: 'text-durazno-500' },
  venta: { texto: 'Venta', signo: '−', icono: ShoppingBag, chip: 'bg-lavanda-100 text-lavanda-600', barra: 'bg-lavanda-400', numero: 'text-lavanda-600' },
  devolucion: { texto: 'Devolución', signo: '+', icono: Undo2, chip: 'bg-cielo-100 text-cielo-400', barra: 'bg-cielo-400', numero: 'text-cielo-400' },
  eliminacion: { texto: 'Eliminado', signo: '−', icono: Trash2, chip: 'bg-red-50 text-red-500', barra: 'bg-red-400', numero: 'text-red-500' },
};

const formatearFecha = (t) => {
  if (!t?.toDate) return 'Hace un momento';
  return t.toDate().toLocaleString('es-CO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

/**
 * Historial de movimientos de inventario.
 * Con `productoSeleccionado` muestra solo los de ese producto (historial propio);
 * sin él, el historial general de todos los productos.
 */
export default function Movimientos({ productoSeleccionado, compacto = false }) {
  const [movimientos, setMovimientos] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filtroTipo, setFiltroTipo] = useState('todos');
  const [limite, setLimite] = useState(TAMANO_PAGINA);
  const [hayMas, setHayMas] = useState(false);

  const productoId = productoSeleccionado?.id ? String(productoSeleccionado.id) : '';

  useEffect(() => {
    setIsLoading(true);
    // Con un producto se consultan solo sus movimientos (se ordenan aquí para no requerir índice)
    const q = productoId
      ? query(collection(db, 'historial_movimientos'), where('productoId', '==', productoId))
      : query(collection(db, 'historial_movimientos'), orderBy('fecha', 'desc'), limit(limite));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const lista = snapshot.docs.map((d) => ({ idFirebase: d.id, ...d.data() }));
      if (productoId) lista.sort((a, b) => (b.fecha?.seconds ?? Number.MAX_SAFE_INTEGER) - (a.fecha?.seconds ?? Number.MAX_SAFE_INTEGER));
      setMovimientos(lista);
      setHayMas(!productoId && snapshot.size >= limite);
      setIsLoading(false);
    }, (error) => {
      console.error('Error al cargar movimientos:', error);
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, [productoId, limite]);

  const conteo = useMemo(() => {
    const c = { todos: movimientos.length, carga: 0, descargo: 0, venta: 0 };
    for (const m of movimientos) if (c[m.tipo] !== undefined) c[m.tipo] += 1;
    return c;
  }, [movimientos]);

  const filtrados = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return movimientos.filter((m) =>
      (filtroTipo === 'todos' || m.tipo === filtroTipo) &&
      (!q || `${m.productoNombre || ''} ${m.codigo || ''} ${m.categoria || ''} ${m.justificacion || ''}`.toLowerCase().includes(q))
    );
  }, [movimientos, searchQuery, filtroTipo]);

  const imprimir = () => {
    const filtro = [filtroTipo !== 'todos' ? `Tipo: ${TIPOS_MOVIMIENTO[filtroTipo]?.texto || filtroTipo}` : '', searchQuery.trim() ? `Búsqueda: “${searchQuery.trim()}”` : ''].filter(Boolean);
    imprimirReporte({
      titulo: productoId ? `Historial de ${productoSeleccionado?.nombre || productoSeleccionado?.name || 'producto'}` : 'Movimientos de inventario',
      lineas: [...filtro, `${filtrados.length} movimientos${hayMas ? ` (los ${limite} más recientes)` : ''}`],
      horizontal: !productoId,
      bloques: [{
        tipo: 'tabla',
        columnas: ['Fecha', 'Tipo', ...(productoId ? [] : ['Producto']), 'Motivo', { t: 'Cantidad', der: true }, { t: 'Stock', der: true }],
        filas: filtrados.map((m) => {
          const t = TIPOS_MOVIMIENTO[m.tipo] || TIPOS_MOVIMIENTO.descargo;
          return [formatearFecha(m.fecha), t.texto, ...(productoId ? [] : [{ t: m.productoNombre || 'Producto', nota: [m.codigo, m.color && `Color ${m.color}`].filter(Boolean).join(' · ') }]),
            { t: m.justificacion || '', nota: m.tipo === 'venta' && m.valorTotal !== undefined ? `Valor $${Number(m.valorTotal).toLocaleString('es-CO')}` : '' },
            { t: `${t.signo}${m.cantidad}`, clase: t.signo === '+' ? 'ok' : 'mal' }, `${m.stockAnterior ?? 0} → ${m.stockNuevo ?? 0}`];
        }),
      }],
    });
  };

  return (
    <div className={`flex w-full flex-col overflow-hidden ${compacto ? 'max-h-[60dvh]' : 'flex-1'}`}>
      <div className="flex shrink-0 flex-col gap-2 border-b border-tinta-50 bg-white p-3 sm:flex-row sm:items-center">
        {!productoId && (
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-300" />
            <input type="search" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Buscar por producto, código o motivo…" className="campo rounded-full py-2 pl-11 text-sm" />
          </div>
        )}
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
          {[['todos', 'Todos'], ['carga', 'Cargos'], ['descargo', 'Descargos'], ['venta', 'Ventas']].map(([id, texto]) => (
            <button key={id} onClick={() => setFiltroTipo(id)}
              className={`chip shrink-0 border py-1.5 text-xs transition ${filtroTipo === id ? 'border-lavanda-500 bg-lavanda-500 text-white' : 'border-tinta-100 bg-white text-tinta-500 hover:border-lavanda-300'}`}>
              {texto} <span className="opacity-70">{conteo[id]}</span>
            </button>
          ))}
          <button type="button" onClick={imprimir} disabled={!filtrados.length} className="chip shrink-0 border border-tinta-100 bg-white py-1.5 text-xs text-tinta-500 hover:border-lavanda-300 disabled:opacity-40" title="Imprimir o guardar en PDF"><Printer className="h-3.5 w-3.5" /> Imprimir</button>
        </div>
      </div>

      <div className="scroll-suave flex-1 overflow-y-auto p-3">
        {isLoading ? (
          <div className="space-y-2">{Array.from({ length: 4 }, (_, i) => <div key={i} className="esqueleto h-20" />)}</div>
        ) : filtrados.length === 0 ? (
          <div className="py-14 text-center">
            <p className="text-4xl">🪐</p>
            <p className="mt-2 font-display font-semibold text-tinta">{movimientos.length ? 'Nada con esos filtros' : 'Aún no hay movimientos'}</p>
            <p className="text-sm text-tinta-300">{productoId ? 'Los cargos, descargos y ventas de este producto aparecerán aquí.' : 'Cada cargo, descargo o venta quedará registrado aquí.'}</p>
          </div>
        ) : (
          <ul className={`grid gap-2.5 ${productoId || compacto ? '' : 'md:grid-cols-2 xl:grid-cols-3'}`}>
            {filtrados.map((m) => {
              const t = TIPOS_MOVIMIENTO[m.tipo] || TIPOS_MOVIMIENTO.descargo;
              const Icono = t.icono;
              return (
                <li key={m.idFirebase} className="relative overflow-hidden rounded-2xl border-2 border-tinta-50 bg-white p-3 pl-4 transition hover:border-lavanda-200 animate-fade-in">
                  <span className={`absolute inset-y-0 left-0 w-1.5 ${t.barra}`} />
                  <div className="flex items-start gap-3">
                    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${t.chip}`}><Icono className="h-4 w-4" /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          {!productoId && <p className="truncate text-sm font-bold text-tinta">{m.productoNombre || 'Producto'}</p>}
                          <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-tinta-300">
                            <span className={`rounded-full px-2 py-0.5 font-bold ${t.chip}`}>{t.texto}</span>
                            {m.codigo && <span className="font-mono">{m.codigo}</span>}
                            {m.color && <span className="rounded-full bg-lavanda-50 px-2 py-0.5 font-bold text-lavanda-600">🎨 {m.color}</span>}
                            <span>{formatearFecha(m.fecha)}</span>
                          </p>
                        </div>
                        <span className={`shrink-0 font-display text-lg font-bold ${t.numero}`}>{t.signo}{m.cantidad}</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-tinta-500">
                        <span>Stock: {m.stockAnterior ?? 0} → <strong className="text-tinta">{m.stockNuevo ?? 0}</strong></span>
                        {m.tipo === 'venta' && m.valorTotal !== undefined && (
                          <span>Valor: <strong className="text-tinta">${Number(m.valorTotal).toLocaleString('es-CO')}</strong>{m.cantidad > 1 && ` ($${Number(m.valorUnitario || 0).toLocaleString('es-CO')} c/u)`}</span>
                        )}
                      </div>
                      {m.justificacion && (
                        <p className="mt-1.5 flex items-start gap-1.5 rounded-xl bg-papel-100 px-2.5 py-1.5 text-xs text-tinta-500">
                          <FileText className="mt-0.5 h-3 w-3 shrink-0 text-lavanda-400" /> {m.justificacion}
                        </p>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {hayMas && (
          <div className="flex justify-center py-4">
            <button onClick={() => setLimite((l) => l + TAMANO_PAGINA)} className="btn-suave text-sm">Cargar movimientos anteriores</button>
          </div>
        )}
      </div>
    </div>
  );
}
