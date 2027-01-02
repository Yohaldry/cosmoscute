import { useEffect, useMemo, useState } from "react";
import { addDoc, collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, serverTimestamp } from "firebase/firestore";
import { db } from "../../firebase";
import { useSesionActual } from "../../lib/auth";
import { optimizarImg } from "../../lib/cloudinary";
import { notificar, confirmar } from "../../components/ui/Notificaciones";
import HojaModal from "../../components/ui/HojaModal";
import { ClipboardCheck, CheckCircle2, XCircle, Search, ArrowLeft, Save, Trash2, ChevronRight, CircleDashed, UserRound, Printer } from "lucide-react";
import { imprimirReporte } from "../../lib/reporte";

// Inventario del mes: se cuenta lo que hay en físico y se compara con el sistema.
// Cada producto queda "completo" (verde) o "incompleto" (rojo, con la cantidad real).
// El conteo en curso se guarda en este dispositivo para no perderlo si se cierra la página.

const COL = "conteos_inventario";
const unidadesDe = (p) => Number(p?.udisponibles ?? p?.stockactual ?? 0) || 0;
const claveBorrador = (uid) => `cosmos_conteo_inventario_${uid}`;
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

const fechaDe = (c) => (c?.creado?.toDate ? c.creado.toDate() : c?.fechaLocal ? new Date(c.fechaLocal) : null);
const fechaHora = (f) => (f ? f.toLocaleString("es-CO", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "—");
const tituloMes = (f) => (f ? `Inventario de ${MESES[f.getMonth()]} ${f.getFullYear()}` : "Inventario");
const pesos = (n) => `$${Math.round(n || 0).toLocaleString("es-CO")}`;

function resumenDe(items) {
  const r = { total: items.length, completos: 0, incompletos: 0, sinRevisar: 0, faltan: 0, sobran: 0, valorFaltante: 0 };
  for (const it of items) {
    if (it.estado === "completo") r.completos++;
    else if (it.estado === "incompleto") {
      r.incompletos++;
      const dif = it.fisico - it.sistema;
      if (dif < 0) { r.faltan += -dif; r.valorFaltante += -dif * (it.costo || 0); } else r.sobran += dif;
    } else r.sinRevisar++;
  }
  return r;
}

function Miniatura({ src, nombre }) {
  return src
    ? <img src={optimizarImg(src, 96)} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded-xl border border-tinta-50 bg-white object-contain sm:h-12 sm:w-12 sm:rounded-2xl" />
    : <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-lavanda-50 text-lg sm:h-12 sm:w-12 sm:rounded-2xl" aria-label={nombre}>🪐</span>;
}

function Chip({ children, tono }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${tono}`}>{children}</span>;
}

function Filtros({ opciones, activo, onCambiar }) {
  return (
    <div className="scroll-suave -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
      {opciones.map(([id, texto]) => (
        <button key={id} type="button" onClick={() => onCambiar(id)}
          className={`shrink-0 rounded-2xl px-2.5 py-1 text-[11px] font-bold transition sm:px-3 sm:py-1.5 sm:text-xs ${activo === id ? "bg-lavanda-500 text-white shadow" : "bg-white text-tinta-500 ring-1 ring-tinta-100 hover:bg-lavanda-50"}`}>
          {texto}
        </button>
      ))}
    </div>
  );
}

/* ───────────────────────────── Conteo en curso ───────────────────────────── */

function ConteoEnCurso({ inventario, onSalir }) {
  const { usuario, perfil, rol } = useSesionActual();
  const clave = claveBorrador(usuario?.uid);
  const [borrador, setBorrador] = useState(() => {
    try { return JSON.parse(localStorage.getItem(clave)) || null; } catch { return null; }
  });
  const marcas = borrador?.marcas || {};
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState("pendientes");
  const [categoria, setCategoria] = useState("todas");
  const [guardando, setGuardando] = useState(false);
  // Lo que se marca en "Pendientes" se queda a la vista hasta cambiar de filtro (para poder escribir la cantidad)
  const [aLaVista, setALaVista] = useState(() => new Set());
  const cambiarFiltro = (f) => { setFiltro(f); setALaVista(new Set()); };

  // Se empieza el borrador al abrir la vista
  useEffect(() => {
    if (!borrador) setBorrador({ inicio: new Date().toISOString(), marcas: {} });
  }, [borrador]);
  useEffect(() => {
    if (!borrador) return;
    try { localStorage.setItem(clave, JSON.stringify(borrador)); } catch { /* sin almacenamiento */ }
  }, [borrador, clave]);

  const productos = useMemo(() => [...(inventario || [])].sort((a, b) =>
    String(a.categoria || "").localeCompare(String(b.categoria || "")) || String(a.nombre || "").localeCompare(String(b.nombre || ""))), [inventario]);
  const categorias = useMemo(() => [...new Set(productos.map((p) => p.categoria || "Sin categoría"))], [productos]);

  const marcar = (p, estado, fisico) => { setALaVista((v) => (v.has(p.id) ? v : new Set(v).add(p.id))); setBorrador((b) => {
    const actual = { ...(b?.marcas || {}) };
    if (estado === null) delete actual[p.id];
    else actual[p.id] = { estado, sistema: unidadesDe(p), fisico: estado === "completo" ? unidadesDe(p) : fisico };
    return { ...b, marcas: actual };
  }); };

  const revisados = Object.keys(marcas).filter((id) => productos.some((p) => p.id === id)).length;
  const completos = Object.values(marcas).filter((m) => m.estado === "completo").length;
  const incompletos = Object.values(marcas).filter((m) => m.estado === "incompleto").length;
  const faltanCantidad = Object.values(marcas).filter((m) => m.estado === "incompleto" && (m.fisico === "" || m.fisico == null)).length;

  const visibles = productos.filter((p) => {
    const m = marcas[p.id];
    if (filtro === "pendientes" && m && !aLaVista.has(p.id)) return false;
    if (filtro === "completos" && m?.estado !== "completo") return false;
    if (filtro === "incompletos" && m?.estado !== "incompleto") return false;
    if (categoria !== "todas" && (p.categoria || "Sin categoría") !== categoria) return false;
    const q = busqueda.trim().toLowerCase();
    return !q || `${p.nombre} ${p.codigo} ${p.categoria}`.toLowerCase().includes(q);
  });

  const guardar = async () => {
    if (faltanCantidad) return notificar.aviso(`Escribe cuántas unidades hay en ${faltanCantidad === 1 ? "el producto marcado" : `los ${faltanCantidad} productos marcados`} como incompleto.`);
    const sinRevisar = productos.length - revisados;
    if (!revisados) return notificar.aviso("Marca al menos un producto antes de guardar.");
    if (sinRevisar && !(await confirmar({ titulo: "Quedan productos sin revisar", mensaje: `${sinRevisar} producto(s) no se han marcado. Se guardarán como "sin revisar". ¿Guardar así?`, textoConfirmar: "Guardar así" }))) return;
    setGuardando(true);
    try {
      const items = productos.map((p) => {
        const m = marcas[p.id];
        return {
          id: p.id, codigo: p.codigo || "", nombre: p.nombre || "", categoria: p.categoria || "",
          img: p.img || p.image || "", costo: Number(p.costo) || 0,
          sistema: m ? m.sistema : unidadesDe(p),
          fisico: m ? Number(m.fisico) || 0 : null,
          estado: m ? m.estado : "sin_revisar",
        };
      });
      await addDoc(collection(db, COL), {
        creado: serverTimestamp(),
        fechaLocal: new Date().toISOString(),
        inicio: borrador?.inicio || null,
        por: { uid: usuario.uid, nombre: perfil?.nombre || "", correo: usuario.email || "", rol: rol || "" },
        items,
        resumen: resumenDe(items),
      });
      try { localStorage.removeItem(clave); } catch { /* sin almacenamiento */ }
      notificar.exito("Inventario guardado en el historial ✨");
      onSalir();
    } catch (e) {
      notificar.error(`No se pudo guardar: ${e.message}`);
    } finally {
      setGuardando(false);
    }
  };

  const descartar = async () => {
    if (revisados && !(await confirmar({ titulo: "¿Descartar este conteo?", mensaje: "Se borran las marcas que llevas. No se guarda nada en el historial.", textoConfirmar: "Descartar", peligro: true }))) return;
    try { localStorage.removeItem(clave); } catch { /* sin almacenamiento */ }
    onSalir();
  };

  const avance = productos.length ? Math.round((revisados / productos.length) * 100) : 0;

  return (
    <div className="scroll-suave flex min-h-0 flex-1 flex-col overflow-y-auto bg-papel">
      <div className="space-y-2 border-b border-tinta-50 bg-white p-3 sm:space-y-3 sm:p-4">
        <div className="flex items-center gap-3">
          <button onClick={onSalir} className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-tinta-50 text-tinta-500 hover:bg-tinta-100" aria-label="Volver al historial"><ArrowLeft className="h-5 w-5" /></button>
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-base font-bold text-tinta sm:text-lg">{tituloMes(new Date())}</h2>
            <p className="hidden text-xs text-tinta-300 sm:block">Empezado {fechaHora(borrador?.inicio ? new Date(borrador.inicio) : new Date())} · se guarda en este dispositivo mientras cuentas</p>
          </div>
        </div>
        <div>
          <div className="mb-1 flex justify-between text-[11px] font-bold text-tinta-500 sm:text-xs">
            <span>{revisados} de {productos.length} revisados</span><span>{avance}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-tinta-50">
            <div className="h-full rounded-full bg-gradient-to-r from-lavanda-400 to-chicle-400 transition-all" style={{ width: `${avance}%` }} />
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1">
            <Chip tono="bg-menta-50 text-menta-600"><CheckCircle2 className="h-3.5 w-3.5" /> {completos} completos</Chip>
            <Chip tono="bg-chicle-50 text-chicle-600"><XCircle className="h-3.5 w-3.5" /> {incompletos} incompletos</Chip>
            <Chip tono="bg-tinta-50 text-tinta-500"><CircleDashed className="h-3.5 w-3.5" /> {productos.length - revisados} pendientes</Chip>
          </div>
        </div>
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-300" />
          <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar por nombre, código o categoría…" className="campo py-2 pl-9 text-sm" />
        </label>
        <Filtros opciones={[["pendientes", "Pendientes"], ["incompletos", "Incompletos"], ["completos", "Completos"], ["todos", "Todos"]]} activo={filtro} onCambiar={cambiarFiltro} />
        {categorias.length > 1 && <Filtros opciones={[["todas", "Todas las categorías"], ...categorias.map((c) => [c, c])]} activo={categoria} onCambiar={setCategoria} />}
      </div>

      <ul className="flex-1 space-y-1.5 p-2 sm:space-y-2 sm:p-4">
        {visibles.length === 0 && (
          <li className="rounded-3xl border-2 border-dashed border-tinta-100 p-8 text-center text-sm text-tinta-300">
            {filtro === "pendientes" && revisados === productos.length ? "¡Revisaste todos los productos! 🎉 Ya puedes guardar." : "No hay productos en esta vista."}
          </li>
        )}
        {visibles.map((p) => {
          const m = marcas[p.id];
          const sistema = unidadesDe(p);
          const borde = m?.estado === "completo" ? "border-menta-300 bg-menta-50/60" : m?.estado === "incompleto" ? "border-chicle-300 bg-chicle-50/60" : "border-tinta-50 bg-white";
          return (
            <li key={p.id} className={`rounded-2xl border-2 p-2 transition sm:rounded-3xl sm:p-3 ${borde}`}>
              <div className="flex items-center gap-2 sm:gap-3">
                <Miniatura src={p.img || p.image} nombre={p.nombre} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-tinta sm:text-base">{p.nombre}</p>
                  <p className="truncate text-[10px] text-tinta-300 sm:text-[11px]"><span className="font-mono font-bold text-lavanda-500">{p.codigo || "Sin código"}</span> · {p.categoria || "Sin categoría"}</p>
                </div>
                <div className="w-11 shrink-0 text-center">
                  <p className="text-[9px] font-bold uppercase text-tinta-300">Sistema</p>
                  <p className="font-display text-lg font-bold leading-none text-tinta">{sistema}</p>
                </div>
                <button type="button" onClick={() => marcar(p, m?.estado === "completo" ? null : "completo")} aria-label="Completo" title="Completo"
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border-2 transition ${m?.estado === "completo" ? "border-menta-500 bg-menta-500 text-white" : "border-menta-200 bg-white text-menta-600 hover:bg-menta-50"}`}>
                  <CheckCircle2 className="h-5 w-5" />
                </button>
                <button type="button" onClick={() => marcar(p, m?.estado === "incompleto" ? null : "incompleto", "")} aria-label="Incompleto" title="Incompleto"
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border-2 transition ${m?.estado === "incompleto" ? "border-chicle-500 bg-chicle-500 text-white" : "border-chicle-200 bg-white text-chicle-600 hover:bg-chicle-50"}`}>
                  <XCircle className="h-5 w-5" />
                </button>
              </div>
              {m?.estado === "incompleto" && (
                <label className="mt-1.5 flex items-center gap-2 rounded-xl bg-white p-1.5 pl-2.5 ring-1 ring-chicle-200">
                  <span className="flex-1 text-xs font-bold text-chicle-600">¿Cuántas hay en físico?</span>
                  <input type="number" inputMode="numeric" min="0" autoFocus value={m.fisico ?? ""}
                    onChange={(e) => marcar(p, "incompleto", e.target.value === "" ? "" : Math.max(0, Math.floor(Number(e.target.value))))}
                    className="campo w-20 py-1.5 text-center font-bold" placeholder="0" />
                  <span className={`w-12 text-right text-xs font-black ${m.fisico === "" || m.fisico == null ? "text-transparent" : m.fisico - sistema < 0 ? "text-chicle-600" : "text-menta-600"}`}>
                    {m.fisico === "" || m.fisico == null ? "·" : `${m.fisico - sistema > 0 ? "+" : ""}${m.fisico - sistema}`}
                  </span>
                </label>
              )}
            </li>
          );
        })}
      </ul>

      <div className="sticky bottom-0 z-10 flex gap-2 border-t border-tinta-50 bg-white/95 p-2 backdrop-blur sm:p-3">
        <button type="button" onClick={descartar} className="btn bg-tinta-50 px-3 text-sm text-tinta-500 hover:bg-tinta-100 sm:px-4 sm:text-base">Descartar</button>
        <button type="button" onClick={guardar} disabled={guardando}
          className="btn flex-1 bg-gradient-to-r from-lavanda-500 to-chicle-500 py-2.5 text-sm text-white shadow disabled:opacity-60 sm:py-3 sm:text-base">
          <Save className="h-4 w-4" /> {guardando ? "Guardando…" : `Guardar inventario (${revisados}/${productos.length})`}
        </button>
      </div>
    </div>
  );
}

/* ───────────────────────────── Detalle de un conteo ───────────────────────────── */

function DetalleConteo({ conteo, onClose }) {
  const { esAdmin } = useSesionActual();
  const [filtro, setFiltro] = useState("incompletos");
  const [busqueda, setBusqueda] = useState("");
  const f = fechaDe(conteo);
  const r = conteo.resumen || resumenDe(conteo.items || []);
  const orden = { incompleto: 0, sin_revisar: 1, completo: 2 };
  const items = [...(conteo.items || [])]
    .filter((it) => filtro === "todos" || (filtro === "incompletos" && it.estado === "incompleto") || (filtro === "completos" && it.estado === "completo") || (filtro === "sin" && it.estado === "sin_revisar"))
    .filter((it) => { const q = busqueda.trim().toLowerCase(); return !q || `${it.nombre} ${it.codigo} ${it.categoria}`.toLowerCase().includes(q); })
    .sort((a, b) => orden[a.estado] - orden[b.estado] || String(a.nombre).localeCompare(String(b.nombre)));

  // Reporte completo del conteo (todos los productos, primero los incompletos)
  const imprimir = () => {
    const todos = [...(conteo.items || [])].sort((a, b) => orden[a.estado] - orden[b.estado] || String(a.nombre).localeCompare(String(b.nombre)));
    imprimirReporte({
      titulo: tituloMes(f),
      lineas: [`Hecho ${fechaHora(f)} · Por ${conteo.por?.nombre || conteo.por?.correo || "—"}${conteo.por?.rol ? ` (${conteo.por.rol === "admin" ? "administradora" : "empleado"})` : ""}`],
      bloques: [
        { tipo: "resumen", datos: [["Completos", String(r.completos), "ok"], ["Incompletos", String(r.incompletos), "mal"], ["Sin revisar", String(r.sinRevisar)],
          ...(r.faltan ? [["Faltan", `${r.faltan} und.`, "mal"]] : []), ...(r.sobran ? [["Sobran", `${r.sobran} und.`, "sobra"]] : []), ...(esAdmin && r.valorFaltante > 0 ? [["Valor faltante (costo)", pesos(r.valorFaltante), "mal"]] : [])] },
        {
          tipo: "tabla", columnas: ["Código", "Producto", "Estado", { t: "Sistema", der: true }, { t: "Físico", der: true }, { t: "Diferencia", der: true }],
          filas: todos.map((it) => {
            const dif = it.estado === "incompleto" ? it.fisico - it.sistema : 0;
            return [it.codigo || "—", { t: it.nombre, nota: it.categoria }, { t: it.estado === "completo" ? "Completo" : it.estado === "incompleto" ? "Incompleto" : "Sin revisar", clase: it.estado === "completo" ? "ok" : it.estado === "incompleto" ? "mal" : "" },
              String(it.sistema ?? 0), it.estado === "sin_revisar" ? "—" : String(it.estado === "completo" ? it.sistema : it.fisico),
              { t: it.estado === "incompleto" ? (dif < 0 ? `Faltan ${-dif}` : dif > 0 ? `Sobran ${dif}` : "Igual") : "", clase: dif < 0 ? "mal" : dif > 0 ? "sobra" : "" }];
          }),
        },
        conteo.nota ? { tipo: "caja", titulo: "Observaciones", texto: conteo.nota } : null,
      ],
      firmas: ["Contó", "Revisó"],
    });
  };

  const borrar = async () => {
    if (!(await confirmar({ titulo: "¿Borrar este inventario?", mensaje: "Se quita del historial. No cambia las unidades del inventario.", textoConfirmar: "Borrar", peligro: true }))) return;
    try { await deleteDoc(doc(db, COL, conteo.id)); notificar.exito("Inventario borrado del historial"); onClose(); } catch (e) { notificar.error(e.message); }
  };

  return (
    <HojaModal titulo={tituloMes(f)} subtitulo={`${fechaHora(f)} · ${conteo.por?.nombre || conteo.por?.correo || ""}`} icono={ClipboardCheck} onClose={onClose} ancho="sm:max-w-2xl"
      pie={<div className="flex gap-2">
        {esAdmin && <button onClick={borrar} className="btn bg-chicle-50 px-4 text-chicle-600 hover:bg-chicle-100"><Trash2 className="h-4 w-4" /> Borrar</button>}
        <button onClick={imprimir} className="btn bg-lavanda-50 px-4 text-lavanda-600 hover:bg-lavanda-100"><Printer className="h-4 w-4" /> Imprimir</button>
        <button onClick={onClose} className="btn flex-1 bg-lavanda-500 py-3 text-white">Cerrar</button>
      </div>}>
      <div className="space-y-3 p-4">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-3xl bg-menta-50 p-3"><p className="font-display text-2xl font-bold text-menta-600">{r.completos}</p><p className="text-[11px] font-bold text-menta-600">Completos</p></div>
          <div className="rounded-3xl bg-chicle-50 p-3"><p className="font-display text-2xl font-bold text-chicle-600">{r.incompletos}</p><p className="text-[11px] font-bold text-chicle-600">Incompletos</p></div>
          <div className="rounded-3xl bg-tinta-50 p-3"><p className="font-display text-2xl font-bold text-tinta-500">{r.sinRevisar}</p><p className="text-[11px] font-bold text-tinta-500">Sin revisar</p></div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {r.faltan > 0 && <Chip tono="bg-chicle-50 text-chicle-600">Faltan {r.faltan} unidad(es)</Chip>}
          {r.sobran > 0 && <Chip tono="bg-menta-50 text-menta-600">Sobran {r.sobran} unidad(es)</Chip>}
          {esAdmin && r.valorFaltante > 0 && <Chip tono="bg-durazno-50 text-durazno-500">Valor faltante al costo: {pesos(r.valorFaltante)}</Chip>}
          <Chip tono="bg-lavanda-50 text-lavanda-600"><UserRound className="h-3.5 w-3.5" /> {conteo.por?.nombre || conteo.por?.correo} {conteo.por?.rol ? `(${conteo.por.rol === "admin" ? "administradora" : "empleado"})` : ""}</Chip>
        </div>
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-300" />
          <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar producto…" className="campo pl-9" />
        </label>
        <Filtros opciones={[["incompletos", `Incompletos (${r.incompletos})`], ["completos", `Completos (${r.completos})`], ...(r.sinRevisar ? [["sin", `Sin revisar (${r.sinRevisar})`]] : []), ["todos", "Todos"]]} activo={filtro} onCambiar={setFiltro} />
        <ul className="space-y-2">
          {items.length === 0 && <li className="rounded-3xl border-2 border-dashed border-tinta-100 p-6 text-center text-sm text-tinta-300">Nada en esta vista.</li>}
          {items.map((it) => {
            const dif = it.estado === "incompleto" ? it.fisico - it.sistema : 0;
            const tono = it.estado === "completo" ? "border-menta-200 bg-menta-50/50" : it.estado === "incompleto" ? "border-chicle-200 bg-chicle-50/50" : "border-tinta-50 bg-white";
            return (
              <li key={it.id} className={`flex items-center gap-3 rounded-3xl border-2 p-2.5 ${tono}`}>
                <Miniatura src={it.img} nombre={it.nombre} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-tinta">{it.nombre}</p>
                  <p className="truncate text-[11px] text-tinta-300"><span className="font-mono font-bold text-lavanda-500">{it.codigo || "—"}</span> · {it.categoria}</p>
                </div>
                <div className="shrink-0 text-right text-xs">
                  {it.estado === "completo" && <span className="font-bold text-menta-600">✓ Completo · {it.sistema}</span>}
                  {it.estado === "sin_revisar" && <span className="font-bold text-tinta-300">Sin revisar</span>}
                  {it.estado === "incompleto" && (
                    <>
                      <p className="text-tinta-500">Sistema {it.sistema} · Físico <strong className="text-tinta">{it.fisico}</strong></p>
                      <p className={`font-black ${dif < 0 ? "text-chicle-600" : "text-menta-600"}`}>{dif < 0 ? `Faltan ${-dif}` : dif > 0 ? `Sobran ${dif}` : "Igual"}</p>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </HojaModal>
  );
}

/* ───────────────────────────── Historial ───────────────────────────── */

export default function InventarioDelMes({ inventario }) {
  const { usuario } = useSesionActual();
  const [conteos, setConteos] = useState(null);
  const [contando, setContando] = useState(false);
  const [viendo, setViendo] = useState(null);
  const [errorLectura, setErrorLectura] = useState("");
  const hayBorrador = (() => { try { return !!localStorage.getItem(claveBorrador(usuario?.uid)); } catch { return false; } })();

  useEffect(() => onSnapshot(query(collection(db, COL), orderBy("creado", "desc"), limit(60)),
    (s) => setConteos(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
    (e) => { setConteos([]); setErrorLectura(e.code === "permission-denied" ? "Falta publicar las reglas de seguridad nuevas en Firebase para ver el historial." : `No se pudo leer el historial: ${e.message}`); }), []);

  if (contando) return <ConteoEnCurso inventario={inventario} onSalir={() => setContando(false)} />;

  const ahora = new Date();
  const hechoEsteMes = (conteos || []).some((c) => { const f = fechaDe(c); return f && f.getMonth() === ahora.getMonth() && f.getFullYear() === ahora.getFullYear(); });

  return (
    <div className="scroll-suave min-h-0 flex-1 space-y-4 overflow-y-auto p-3 sm:p-5">
      <div className="bg-galaxia relative overflow-hidden rounded-4xl p-5 text-white shadow-flotante">
        <p className="text-xs font-bold uppercase tracking-wider text-white/70">Control mensual</p>
        <h2 className="mt-1 font-display text-2xl font-bold">📋 Inventario del mes</h2>
        <p className="mt-1 max-w-md text-sm text-white/80">Cuenta lo que hay en físico y compáralo con el sistema. Marca cada producto en verde si está completo o en rojo si falta, con la cantidad real.</p>
        <p className="mt-2 text-xs font-bold text-white/90">{hechoEsteMes ? `✓ Ya hay un inventario de ${MESES[ahora.getMonth()]}` : `⏳ Aún no se ha hecho el inventario de ${MESES[ahora.getMonth()]}`}</p>
        <button onClick={() => setContando(true)} className="btn mt-4 bg-white px-5 py-3 font-bold text-lavanda-600 shadow hover:bg-lavanda-50">
          <ClipboardCheck className="h-5 w-5" /> {hayBorrador ? "Continuar inventario en curso" : "Empezar inventario del mes"}
        </button>
      </div>

      <div>
        <h3 className="mb-2 px-1 font-display text-lg font-bold text-tinta">Historial de inventario</h3>
        {conteos === null && <div className="esqueleto h-24" />}
        {errorLectura && <p className="mb-2 rounded-3xl bg-durazno-50 p-4 text-sm font-bold text-durazno-500">{errorLectura}</p>}
        {conteos?.length === 0 && !errorLectura && <p className="rounded-3xl border-2 border-dashed border-tinta-100 p-8 text-center text-sm text-tinta-300">Todavía no hay inventarios guardados 🪐</p>}
        <ul className="space-y-2">
          {(conteos || []).map((c) => {
            const f = fechaDe(c);
            const r = c.resumen || resumenDe(c.items || []);
            const perfecto = r.incompletos === 0 && r.sinRevisar === 0;
            return (
              <li key={c.id}>
                <button onClick={() => setViendo(c)} className="flex w-full items-center gap-3 rounded-3xl border-2 border-tinta-50 bg-white p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-lavanda-200 hover:shadow">
                  <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-xl ${perfecto ? "bg-menta-50" : "bg-chicle-50"}`}>{perfecto ? "✅" : "📋"}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display font-bold text-tinta">{tituloMes(f)}</span>
                    <span className="block truncate text-xs text-tinta-300">{fechaHora(f)} · {c.por?.nombre || c.por?.correo}</span>
                    <span className="mt-1.5 flex flex-wrap gap-1">
                      <Chip tono="bg-menta-50 text-menta-600">✓ {r.completos}</Chip>
                      {r.incompletos > 0 && <Chip tono="bg-chicle-50 text-chicle-600">✗ {r.incompletos}{r.faltan ? ` · faltan ${r.faltan}` : ""}</Chip>}
                      {r.sinRevisar > 0 && <Chip tono="bg-tinta-50 text-tinta-500">{r.sinRevisar} sin revisar</Chip>}
                    </span>
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-tinta-300" />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      {viendo && <DetalleConteo conteo={viendo} onClose={() => setViendo(null)} />}
    </div>
  );
}
