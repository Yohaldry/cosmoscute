import { useEffect, useState } from "react";
import { collection, doc, getDocs, onSnapshot, query, where, documentId } from "firebase/firestore";
import { db } from "../../firebase";
import { ventasPorProducto, fechaVenta, estaCobrado } from "../../lib/finanzas";
import FiltroFechas, { rangoDePeriodo, dentroDeRango, textoPeriodo } from "../../components/ui/FiltroFechas";
import EnVivo from "./EnVivo";
import HistorialVisitas from "./HistorialVisitas";
import { imprimirReporte } from "../../lib/reporte";

export default function View({ categorias, inventario, setIsAddModalOpen, setIsEditModalOpen, setEditingItemData }) {
  const [totalVisitas, setTotalVisitas] = useState(0);
  const [visitasHoy, setVisitasHoy] = useState(0);
  const [visitasSemanal, setVisitasSemanal] = useState(0);
  const [visitasMensual, setVisitasMensual] = useState(0);
  const [visitasAnual, setVisitasAnual] = useState(0);
  const [loadingVisitas, setLoadingVisitas] = useState(true);
  const [inventarioLocal, setInventarioLocal] = useState(Array.isArray(inventario) ? inventario : []);
  const [categoriasLocal, setCategoriasLocal] = useState(Array.isArray(categorias) ? categorias : []);
  const [pedidosLocal, setPedidosLocal] = useState([]);
  const [velasAnimadas, setVelasAnimadas] = useState(false);
  
  // Estados para datos de fuentes de tráfico (Redes Sociales)
  const [fuentesTráfico, setFuentesTráfico] = useState({
    instagram: 0,
    tiktok: 0,
    whatsapp: 0,
    facebook: 0,
    directo: 0,
    otros: 0
  });

  const [datosGraficoSemanal, setDatosGraficoSemanal] = useState([]);
  const [datosGraficoMensual, setDatosGraficoMensual] = useState([]);
  const [datosGraficoAnual, setDatosGraficoAnual] = useState([]);

  // Pestaña predeterminada: Facturación primero
  const [activeTab, setActiveTab] = useState("facturacion");
  const [filtroPeriodo, setFiltroPeriodo] = useState("hoy");
  // Período de la facturación (hoy, semana, mes, año, todo o rango)
  const [periodoVentas, setPeriodoVentas] = useState({ periodo: "mes", desde: "", hasta: "" });

  useEffect(() => {
    const timer = requestAnimationFrame(() => {
      setTimeout(() => setVelasAnimadas(true), 80);
    });
    return () => cancelAnimationFrame(timer);
  }, []);

  useEffect(() => {
    if (Array.isArray(inventario) && inventario.length > 0) {
      setInventarioLocal(inventario);
    }
  }, [inventario]);

  useEffect(() => {
    if (Array.isArray(categorias) && categorias.length > 0) {
      setCategoriasLocal(categorias);
    }
  }, [categorias]);

  useEffect(() => {
    const unsubscribeInv = onSnapshot(
      collection(db, "inventario"),
      (snapshot) => {
        const docsInv = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        setInventarioLocal(docsInv);
      },
      (err) => console.error("Error al escuchar inventario en View:", err)
    );

    const unsubscribeCats = onSnapshot(
      collection(db, "categorias"),
      (snapshot) => {
        const docsCats = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        setCategoriasLocal(docsCats);
      },
      (err) => console.error("Error al escuchar categorias en View:", err)
    );

    const unsubscribePedidos = onSnapshot(
      collection(db, "pedidos"),
      (snapshot) => {
        const docsPedidos = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        setPedidosLocal(docsPedidos);
      },
      (err) => console.error("Error al escuchar pedidos en View:", err)
    );

    return () => {
      unsubscribeInv();
      unsubscribeCats();
      unsubscribePedidos();
    };
  }, []);

  useEffect(() => {
    // 1. Obtener estadísticas generales y fuentes de tráfico globales
    const generalRef = doc(db, "estadisticas_web", "general");
    const unsubscribeGeneral = onSnapshot(generalRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setTotalVisitas(data.totalVisitas || 0);
        if (data.fuentes) {
          setFuentesTráfico({
            instagram: data.fuentes.instagram || 0,
            tiktok: data.fuentes.tiktok || 0,
            whatsapp: data.fuentes.whatsapp || 0,
            facebook: data.fuentes.facebook || 0,
            directo: data.fuentes.directo || 0,
            otros: data.fuentes.otros || 0,
          });
        }
      }
    });

    const hoyDate = new Date();
    
    // Función auxiliar para formatear fecha localmente YYYY-MM-DD sin desfase UTC
    const formatearFechaLocal = (date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    const hoyStr = formatearFechaLocal(hoyDate);

    const diarioRef = doc(db, "estadisticas_web", hoyStr);
    const unsubscribeDiario = onSnapshot(diarioRef, (docSnap) => {
      if (docSnap.exists()) {
        setVisitasHoy(docSnap.data().visitas || 0);
      } else {
        setVisitasHoy(0);
      }
      setLoadingVisitas(false);
    });

    // 2. Una sola consulta por rango de fechas (antes: una lectura por cada día del año)
    const calcularVisitasPeriodos = async () => {
      try {
        const anioActual = hoyDate.getFullYear();
        const mesActual = hoyDate.getMonth(); // 0-indexed (0 = Enero)
        const diaDelMes = hoyDate.getDate();

        const haceSeisDias = new Date(anioActual, mesActual, diaDelMes - 6);
        const inicioAnio = new Date(anioActual, 0, 1);
        const desde = formatearFechaLocal(haceSeisDias < inicioAnio ? haceSeisDias : inicioAnio);

        // Los documentos diarios usan como id la fecha "YYYY-MM-DD"; "general" queda fuera del rango
        const snap = await getDocs(query(
          collection(db, "estadisticas_web"),
          where(documentId(), ">=", desde),
          where(documentId(), "<=", hoyStr)
        ));
        const visitasPorDia = new Map();
        snap.forEach((d) => visitasPorDia.set(d.id, Number(d.data().visitas) || 0));
        const visitasDe = (fechaKey) => visitasPorDia.get(fechaKey) || 0;

        // --- A. SEMANAL (Últimos 7 días) ---
        const historialSemanal = [];
        for (let i = 6; i >= 0; i--) {
          const d = new Date(anioActual, mesActual, diaDelMes - i);
          const fechaKey = formatearFechaLocal(d);
          const nombreDia = d.toLocaleDateString("es-ES", { weekday: 'short' });
          historialSemanal.push({ label: `${nombreDia} ${d.getDate()}`, visitas: visitasDe(fechaKey), fecha: fechaKey });
        }
        setVisitasSemanal(historialSemanal.reduce((acc, curr) => acc + curr.visitas, 0));
        setDatosGraficoSemanal(historialSemanal);

        // --- B. MENSUAL (Días del mes actual) ---
        const historialDiasMes = [];
        for (let i = 1; i <= diaDelMes; i++) {
          const fechaKey = formatearFechaLocal(new Date(anioActual, mesActual, i));
          historialDiasMes.push({ label: `${i}`, visitas: visitasDe(fechaKey), fecha: fechaKey });
        }
        setVisitasMensual(historialDiasMes.reduce((acc, curr) => acc + curr.visitas, 0));
        setDatosGraficoMensual(historialDiasMes);

        // --- C. ANUAL (Meses del año actual) ---
        const mesesNombres = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
        const historialAnual = [];
        let sumaAnioTotal = 0;
        for (let m = 0; m <= mesActual; m++) {
          const prefijoMes = `${anioActual}-${String(m + 1).padStart(2, '0')}-`;
          let sumaMesEspecifico = 0;
          visitasPorDia.forEach((visitas, fechaKey) => {
            if (fechaKey.startsWith(prefijoMes)) sumaMesEspecifico += visitas;
          });
          sumaAnioTotal += sumaMesEspecifico;
          historialAnual.push({ label: mesesNombres[m], visitas: sumaMesEspecifico, fecha: `${anioActual}-${m + 1}` });
        }
        setVisitasAnual(sumaAnioTotal);
        setDatosGraficoAnual(historialAnual);

      } catch (error) {
        console.error("Error calculando estadísticas detalladas:", error);
      }
    };

    calcularVisitasPeriodos();

    return () => {
      unsubscribeGeneral();
      unsubscribeDiario();
    };
  }, []);

  const parseNumero = (valor) => {
    if (typeof valor === "number") return Number.isFinite(valor) ? valor : 0;
    if (typeof valor === "string") {
      const limpio = valor.replace(/[^0-9.-]/g, "");
      const num = Number(limpio);
      return Number.isFinite(num) ? num : 0;
    }
    return 0;
  };

  const listaInventario = inventarioLocal.length > 0 ? inventarioLocal : (inventario || []);
  const listaCategorias = categoriasLocal.length > 0 ? categoriasLocal : (Array.isArray(categorias) ? categorias : []);
  const totalCategorias = listaCategorias.length;
  const totalItemsCatalogo = listaInventario.length;
  const productosActivos = listaInventario.filter(item => item.estado === true).length;
  const productosInactivos = totalItemsCatalogo - productosActivos;
  
  // Suma de todas las unidades usando "udisponibles"
  const stockTotalUnidades = listaInventario.reduce((acc, item) => acc + parseNumero(item.udisponibles), 0);

  // Inversión Stock: suma de (costo * udisponibles)
  const valorInventarioCosto = listaInventario.reduce((acc, item) => {
    const costo = parseNumero(item.costo);
    const stock = parseNumero(item.udisponibles);
    return acc + (costo * stock);
  }, 0);

  // Ganancias Futuras: suma de ((precio - costo) * udisponibles)
  const gananciasFuturas = listaInventario.reduce((acc, item) => {
    const precio = parseNumero(item.precio ?? item.price);
    const costo = parseNumero(item.costo);
    const stock = parseNumero(item.udisponibles);
    return acc + ((precio - costo) * stock);
  }, 0);

  // Ventas por producto calculadas desde los pedidos cobrados (pagados o enviados):
  // es la misma fuente que usa Caja, así los números de las dos secciones coinciden.
  // El valor es lo cobrado por los productos (combos repartidos) y nunca incluye domicilios.
  const rangoVentas = rangoDePeriodo(periodoVentas.periodo, periodoVentas.desde, periodoVentas.hasta);
  const pedidosDelPeriodo = pedidosLocal.filter((p) => dentroDeRango(fechaVenta(p), rangoVentas));
  const etiquetaPeriodo = textoPeriodo(periodoVentas.periodo, periodoVentas.desde, periodoVentas.hasta);
  const productosVendidos = ventasPorProducto(pedidosDelPeriodo, listaInventario)
    .map((v, idx) => ({
      ...(v.producto || {}),
      id: v.id || `sin-inventario-${idx}`,
      nombreProd: v.nombre,
      vendidos: v.cantidad,
      precioUnitario: v.cantidad ? Math.round(v.valor / v.cantidad) : 0,
      costoUnitario: v.costoUnitario,
      totalProducto: v.valor,
      costoProducto: v.costo,
      fechaPedido: v.ultimaVenta ? new Date(v.ultimaVenta).toLocaleDateString("es-CO") : "Sin fecha",
    }))
    .filter((item) => item.vendidos > 0)
    .sort((a, b) => a.totalProducto - b.totalProducto);

  // Datos para el gráfico de velas: ordenados de MAYOR a MENOR monto
  const velasProductos = [...productosVendidos].sort(
    (a, b) => b.totalProducto - a.totalProducto
  );

  const maxTotalVela = Math.max(...velasProductos.map((p) => p.totalProducto), 1);

  const totalUnidadesVendidas = productosVendidos.reduce((acc, p) => acc + p.vendidos, 0);
  const totalTodasLasVentas = productosVendidos.reduce((acc, p) => acc + p.totalProducto, 0);
  const totalCostoVentas = productosVendidos.reduce((acc, p) => acc + p.costoProducto, 0);
  const gananciasNetas = totalTodasLasVentas - totalCostoVentas;

  const obtenerDatosVisitasFiltro = () => {
    switch (filtroPeriodo) {
      case "semana":
        return { 
          titulo: "Visitas de los Últimos 7 Días", 
          badge: "Actividad Semanal", 
          valor: visitasSemanal, 
          color: "text-lavanda-600", 
          gradiente: "from-lavanda-500 to-lavanda-600", 
          blob: "bg-lavanda-100/50",
          datosGrafico: datosGraficoSemanal,
          subLabel: "M1 • ÚLTIMOS 7 DÍAS"
        };
      case "mes":
        return { 
          titulo: "Visitas del Mes Actual", 
          badge: "Actividad Mensual", 
          valor: visitasMensual, 
          color: "text-lavanda-600", 
          gradiente: "from-lavanda-500 to-lavanda-600", 
          blob: "bg-lavanda-100/50",
          datosGrafico: datosGraficoMensual,
          subLabel: "H1 • DÍAS DEL MES ACTUAL"
        };
      case "anio":
        return { 
          titulo: "Visitas del Año Actual", 
          badge: "Actividad Anual", 
          valor: visitasAnual, 
          color: "text-menta-600", 
          gradiente: "from-menta-500 to-menta-600", 
          blob: "bg-menta-100/50",
          datosGrafico: datosGraficoAnual,
          subLabel: "D1 • RENDIMIENTO MENSUAL (AÑO)"
        };
      case "hoy":
      default:
        return { 
          titulo: "Visitas del Día (Hoy)", 
          badge: "Actividad Diaria", 
          valor: visitasHoy, 
          color: "text-chicle-600", 
          gradiente: "from-chicle-500 to-lavanda-600", 
          blob: "bg-chicle-100/50",
          datosGrafico: [{ label: "Hoy", visitas: visitasHoy }],
          subLabel: "M1 • TIEMPO REAL HOY"
        };
    }
  };

  const infoFiltro = obtenerDatosVisitasFiltro();

  // Reporte de estadísticas: facturación por producto, visitas e inventario
  const imprimirEstadisticas = () => {
    const $ = (v) => `$${Math.round(Number(v) || 0).toLocaleString("es-CO")}`;
    imprimirReporte({
      titulo: "Estadísticas del negocio",
      lineas: ["Ventas cobradas (sin domicilios)", `Período: ${etiquetaPeriodo}`],
      bloques: [
        { tipo: "resumen", datos: [["Total ventas", $(totalTodasLasVentas), "ok"], ["Costo de lo vendido", $(totalCostoVentas), "mal"], ["Ganancia neta", $(gananciasNetas), "ok"], ["Unidades vendidas", totalUnidadesVendidas.toLocaleString("es-CO")]] },
        {
          tipo: "tabla", titulo: "Ventas por producto (de mayor a menor)",
          columnas: ["Producto", { t: "Vendidas", der: true }, { t: "Precio prom.", der: true }, { t: "Costo", der: true }, { t: "Total", der: true }, { t: "Ganancia", der: true }],
          filas: velasProductos.map((p) => [{ t: p.nombreProd, nota: `Última venta: ${p.fechaPedido}` }, String(p.vendidos), $(p.precioUnitario), $(p.costoProducto), { t: $(p.totalProducto), b: true }, { t: $(p.totalProducto - p.costoProducto), clase: p.totalProducto - p.costoProducto >= 0 ? "ok" : "mal" }]),
          total: ["Total", totalUnidadesVendidas.toLocaleString("es-CO"), "", $(totalCostoVentas), $(totalTodasLasVentas), $(gananciasNetas)],
        },
        { tipo: "resumen", datos: [["Visitas hoy", String(visitasHoy)], ["Últimos 7 días", String(visitasSemanal)], ["Este mes", String(visitasMensual)], ["Este año", String(visitasAnual)], ["Total", String(totalVisitas)]] },
        { tipo: "resumen", datos: [["Inventario a costo", $(valorInventarioCosto)], ["Ganancia esperada del stock", $(gananciasFuturas), "ok"]] },
      ],
    });
  };
  const datosActualesGrafico = infoFiltro.datosGrafico.length > 0 ? infoFiltro.datosGrafico : [{ label: "Sin datos", visitas: 0 }];

  // Coordenadas para el Gráfico SVG de Trading (Visitas)
  const maxVisitas = Math.max(...datosActualesGrafico.map(d => d.visitas), 5);
  const minVisitas = 0;
  const chartHeight = 160;
  const chartWidth = 700;

  const puntosCoordenadas = datosActualesGrafico.map((item, index) => {
    const x = (index / (datosActualesGrafico.length - 1 || 1)) * chartWidth;
    const y = chartHeight - ((item.visitas - minVisitas) / (maxVisitas - minVisitas || 1)) * (chartHeight - 25) - 10;
    return { x, y, ...item };
  });

  const pathSvgString = puntosCoordenadas.reduce((acc, p, idx) => idx === 0 ? `M ${p.x} ${p.y}` : `${acc} L ${p.x} ${p.y}`, "");
  const areaSvgString = puntosCoordenadas.length > 0 ? `${pathSvgString} L ${chartWidth} ${chartHeight} L 0 ${chartHeight} Z` : "";

  // Cálculo de porcentajes para las fuentes de tráfico
  const totalFuentesSuma = Object.values(fuentesTráfico).reduce((a, b) => a + b, 0) || 1;
  const calcularPorcentajeFuente = (valor) => Math.round((valor / totalFuentesSuma) * 100);

  return (
    <div className="h-full overflow-y-auto space-y-3 p-3 w-full text-xs">
      
      {/* Cabecera del Panel */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-lavanda-100 pb-2 gap-2">
        <div>
          <h2 className="text-sm font-extrabold text-tinta-700 uppercase tracking-wider flex items-center gap-1.5">
            <span>📊</span> Resumen del negocio
          </h2>
         </div>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={imprimirEstadisticas} className="rounded-md border border-lavanda-200 bg-white px-2.5 py-1 text-xs font-extrabold text-lavanda-600 hover:bg-lavanda-50" title="Imprimir o guardar en PDF">🖨️ Imprimir</button>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-menta-50 border border-menta-200 text-menta-600 text-xs font-extrabold shadow-2xs">
            <span className="w-2 h-2 rounded-full bg-menta-500 animate-pulse"></span>
            En Línea
          </span>
        </div>
      </div>

      {/* Selector de Pestañas alineado en una sola línea */}
      <div className="w-full overflow-x-auto pb-1 scrollbar-none">
        <div className="flex items-center gap-1 bg-lavanda-50/70 p-1 rounded-xl border border-lavanda-100 w-max min-w-full sm:w-fit flex-nowrap">
          <button
            onClick={() => setActiveTab("facturacion")}
            className={`flex-1 sm:flex-initial flex items-center justify-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-[11px] font-extrabold whitespace-nowrap transition-all duration-300 ease-in-out ${
              activeTab === "facturacion"
                ? "bg-lavanda-500 text-white shadow-xs scale-[1.02]"
                : "text-tinta-500 hover:text-lavanda-600 hover:bg-white/60"
            }`}
          >
            <span>🧾</span> Facturación
          </button>
          <button
            onClick={() => setActiveTab("visitas")}
            className={`flex-1 sm:flex-initial flex items-center justify-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-[11px] font-extrabold whitespace-nowrap transition-all duration-300 ease-in-out ${
              activeTab === "visitas"
                ? "bg-lavanda-500 text-white shadow-xs scale-[1.02]"
                : "text-tinta-500 hover:text-lavanda-600 hover:bg-white/60"
            }`}
          >
            <span>🌐</span> Rendimiento Web
          </button>
          {[["vivo", "🔴", "En vivo"], ["historial", "🗓️", "Historial de visitas"]].map(([id, icono, texto]) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`flex-1 sm:flex-initial flex items-center justify-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-[11px] font-extrabold whitespace-nowrap transition-all duration-300 ease-in-out ${
                activeTab === id
                  ? "bg-lavanda-500 text-white shadow-xs scale-[1.02]"
                  : "text-tinta-500 hover:text-lavanda-600 hover:bg-white/60"
              }`}
            >
              <span>{icono}</span> {texto}
            </button>
          ))}
          <button
            onClick={() => setActiveTab("inventario")}
            className={`flex-1 sm:flex-initial flex items-center justify-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-[11px] font-extrabold whitespace-nowrap transition-all duration-300 ease-in-out ${
              activeTab === "inventario"
                ? "bg-lavanda-500 text-white shadow-xs scale-[1.02]"
                : "text-tinta-500 hover:text-lavanda-600 hover:bg-white/60"
            }`}
          >
            <span>📦</span> Catálogo e Inventario
          </button>
        </div>
      </div>

      <div className="space-y-3 pb-4">
        
        {activeTab === "facturacion" && (
          <div className="space-y-2.5 animate-fadeIn">
            <div className="flex items-center justify-between bg-lavanda-50/50 px-3 py-2 rounded-xl border border-lavanda-100">
              <h3 className="text-xs font-extrabold text-lavanda-600 uppercase tracking-wider flex items-center gap-1.5">
                <span>🧾</span> Facturación
              </h3>
           
            </div>

            <FiltroFechas periodo={periodoVentas.periodo} desde={periodoVentas.desde} hasta={periodoVentas.hasta} onCambiar={setPeriodoVentas} />
            <p className="px-1 text-[11px] font-bold text-tinta-400">📅 Mostrando: <span className="text-lavanda-600">{etiquetaPeriodo}</span> · {pedidosDelPeriodo.filter(estaCobrado).length} pedidos cobrados</p>

            {/* Resumen de ventas, costo y ganancias netas */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="bg-white/95 backdrop-blur-md px-3.5 py-2.5 rounded-xl border border-amber-200 shadow-2xs flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-tinta-500">Total Todas las Ventas</span>
                <p className="text-sm font-extrabold text-amber-500">
                  ${totalTodasLasVentas.toLocaleString()}
                </p>
              </div>

              <div className="bg-white/95 backdrop-blur-md px-3.5 py-2.5 rounded-xl border border-rose-200 shadow-2xs flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-tinta-500">Total Costo Ventas</span>
                <p className="text-sm font-extrabold text-rose-600">
                  ${totalCostoVentas.toLocaleString()}
                </p>
              </div>

              <div className="bg-white/95 backdrop-blur-md px-3.5 py-2.5 rounded-xl border border-menta-200 shadow-2xs flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-tinta-500">Ganancias Netas</span>
                <p className="text-sm font-extrabold text-menta-600">
                  ${gananciasNetas.toLocaleString()}
                </p>
              </div>
            </div>

            {/* En Móvil: Primero Gráfico de Velas y Después Lista | En Escritorio: 2 Columnas */}
            <div className="flex flex-col lg:grid lg:grid-cols-2 gap-3 items-stretch">
              
              {/* GRÁFICO DE VELAS: Primero en móvil, derecha en escritorio */}
              <div className="order-1 lg:order-2 bg-gradient-to-br from-white via-lavanda-50/60 to-chicle-50/40 p-3 rounded-xl border border-lavanda-200/80 shadow-xs flex flex-col justify-between gap-2 min-w-0">
                <div className="flex items-center justify-between border-b border-lavanda-100 pb-1.5">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-menta-500 animate-ping"></span>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-lavanda-600">
                      Velas Trading Mayor → Menor ({velasProductos.length})
                    </h4>
                  </div>
                  <span className="text-xs font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md bg-gradient-to-r from-menta-500 via-lavanda-600 to-chicle-500 text-white shadow-2xs">
                    Mayor → Menor
                  </span>
                </div>

                {velasProductos.length === 0 ? (
                  <div className="h-64 flex items-center justify-center text-xs font-bold text-tinta-300 bg-white/80 rounded-xl border border-lavanda-100">
                    Sin velas disponibles para mostrar.
                  </div>
                ) : (
                  <div className="w-full h-64 bg-white/95 rounded-xl px-2 pt-6 pb-3 border border-lavanda-100 shadow-inner overflow-x-auto">
                    <div className="h-full min-w-max flex items-end gap-1.5">
                      {velasProductos.map((vela, idx) => {
                        const alturaPorcentaje = Math.max(
                          14,
                          Math.round((vela.totalProducto / maxTotalVela) * 72)
                        );
                        const esAlcista = idx % 2 === 0;
                        const delayMs = idx * 65;

                        return (
                          <div
                            key={vela.id || idx}
                            className="h-full flex flex-col items-center justify-end w-14 shrink-0 group"
                          >
                            {/* Valor encima de la vela */}
                            <span
                              className={`text-xs font-extrabold mb-1 px-1 py-0.5 rounded-full border shadow-2xs transition-all duration-700 truncate max-w-full ${
                                velasAnimadas ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"
                              } ${
                                esAlcista
                                  ? "text-menta-600 bg-menta-50 border-menta-200"
                                  : "text-lavanda-600 bg-lavanda-50 border-lavanda-200"
                              }`}
                              style={{ transitionDelay: `${delayMs + 200}ms` }}
                              title={`$${vela.totalProducto.toLocaleString()}`}
                            >
                              ${vela.totalProducto.toLocaleString()}
                            </span>

                            {/* Cuerpo y mecha de la vela con crecimiento animado */}
                            <div className="relative flex-1 w-full flex flex-col items-center justify-end">
                              <div
                                className="w-full flex flex-col items-center justify-end transition-all duration-1000 ease-out"
                                style={{
                                  height: velasAnimadas ? `${alturaPorcentaje}%` : "0%",
                                  transitionDelay: `${delayMs}ms`,
                                }}
                              >
                                {/* Mecha superior */}
                                <div
                                  className={`w-0.5 h-2 rounded-full ${
                                    esAlcista ? "bg-menta-500" : "bg-chicle-500"
                                  }`}
                                />
                                {/* Cuerpo de la vela en degradado */}
                                <div
                                  className={`w-4 flex-1 min-h-[12px] rounded-md shadow-xs border transition-transform duration-200 group-hover:scale-105 ${
                                    esAlcista
                                      ? "bg-gradient-to-b from-menta-400 via-menta-500 to-lavanda-500 border-menta-300/80"
                                      : "bg-gradient-to-b from-chicle-400 via-lavanda-500 to-lavanda-600 border-chicle-300/80"
                                  }`}
                                />
                                {/* Mecha inferior */}
                                <div
                                  className={`w-0.5 h-1.5 rounded-full ${
                                    esAlcista ? "bg-lavanda-500" : "bg-lavanda-600"
                                  }`}
                                />
                              </div>
                            </div>

                            {/* Burbuja flotante con el nombre del producto debajo de la vela */}
                            <div
                              className="mt-1.5 w-full flex justify-center"
                              title={`${vela.nombreProd} — $${vela.totalProducto.toLocaleString()} (${vela.vendidos} un.)`}
                            >
                              <span
                                className={`inline-block max-w-full truncate px-2 py-0.5 rounded-full text-[8.5px] font-extrabold uppercase shadow-sm border transition-all duration-300 group-hover:-translate-y-1 ${
                                  esAlcista
                                    ? "bg-gradient-to-r from-menta-50 to-menta-50 text-menta-600 border-menta-200/90"
                                    : "bg-gradient-to-r from-lavanda-50 to-chicle-50 text-lavanda-600 border-lavanda-200/90"
                                }`}
                              >
                                {vela.nombreProd}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* LISTA DE PRODUCTOS: Después del gráfico en móvil, izquierda en escritorio */}
              <div className="order-2 lg:order-1 bg-white/95 backdrop-blur-md rounded-xl border border-lavanda-100 shadow-2xs overflow-hidden max-h-[210px] lg:max-h-80 overflow-y-auto">
                {productosVendidos.length === 0 ? (
                  <div className="p-6 text-center text-xs font-bold text-tinta-300">
                    No hay productos en el inventario con unidades vendidas mayor a 0.
                  </div>
                ) : (
                  <div className="divide-y divide-lavanda-50">
                    {productosVendidos.map((prod, idx) => (
                      <div
                        key={prod.id || idx}
                        className="px-3 py-2 flex items-center justify-between gap-2.5 hover:bg-lavanda-50/40 transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-extrabold text-tinta-700 truncate uppercase leading-snug">
                            {prod.nombreProd}
                          </p>
                          <p className="text-[11px] font-semibold text-tinta-500 truncate leading-snug mt-0.5">
                            <span className="font-extrabold text-lavanda-500">{prod.vendidos}</span> × ${prod.precioUnitario.toLocaleString()} • 📅 {prod.fechaPedido}
                          </p>
                        </div>

                        <span className="text-xs font-extrabold text-menta-600 bg-menta-50 border border-menta-200 px-2.5 py-1 rounded-lg shrink-0">
                          ${prod.totalProducto.toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

            </div>
          </div>
        )}

        {activeTab === "visitas" && (
          <div className="space-y-3 animate-fadeIn">
            
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-lavanda-50/50 p-2.5 rounded-xl border border-lavanda-100">
              <h3 className="text-xs font-extrabold text-lavanda-600 uppercase tracking-wider flex items-center gap-1.5">
                <span>🌐</span> Rendimiento de Audiencia Web
              </h3>
              
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-extrabold text-tinta-500">Período:</span>
                <select
                  value={filtroPeriodo}
                  onChange={(e) => setFiltroPeriodo(e.target.value)}
                  className="bg-white border border-lavanda-200 rounded-lg px-2.5 py-1 text-xs font-bold text-tinta-700 focus:outline-none focus:border-lavanda-500 shadow-2xs cursor-pointer"
                >
                  <option value="hoy">Diaria (Hoy)</option>
                  <option value="semana">Semanal (7 Días)</option>
                  <option value="mes">Mensual (Mes)</option>
                  <option value="anio">Anual (Año)</option>
                </select>
              </div>
            </div>

            {/* Tarjetas compactas en 2 columnas */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              
              <div className="bg-white/95 backdrop-blur-md p-3 rounded-xl border border-lavanda-100 shadow-2xs flex flex-col justify-between relative overflow-hidden group hover:border-lavanda-300 transition-all">
                <div className="absolute -right-2 -bottom-2 w-12 h-12 bg-lavanda-100/50 rounded-full blur-xs"></div>
                <div className="relative z-10 flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-lavanda-100 text-lavanda-600">Histórico</span>
                  <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-lavanda-500 to-lavanda-500 text-white flex items-center justify-center text-xs shadow-2xs">
                    🌐
                  </div>
                </div>
                <div className="relative z-10 mt-1.5">
                  <p className="text-[11px] text-tinta-500 font-bold uppercase tracking-wider truncate">Visitas Totales</p>
                  <p className="text-base font-extrabold text-lavanda-500 mt-0.5 tracking-tight">
                    {loadingVisitas ? "..." : totalVisitas.toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="bg-white/95 backdrop-blur-md p-3 rounded-xl border border-lavanda-100 shadow-2xs flex flex-col justify-between relative overflow-hidden group hover:border-lavanda-300 transition-all">
                <div className={`absolute -right-2 -bottom-2 w-12 h-12 ${infoFiltro.blob} rounded-full blur-xs`}></div>
                <div className="relative z-10 flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-chicle-100 text-chicle-700">
                    {infoFiltro.badge}
                  </span>
                  <div className={`w-6 h-6 rounded-lg bg-gradient-to-br ${infoFiltro.gradiente} text-white flex items-center justify-center text-xs shadow-2xs`}>
                    📈
                  </div>
                </div>
                <div className="relative z-10 mt-1.5">
                  <p className="text-[11px] text-tinta-500 font-bold uppercase tracking-wider truncate">{infoFiltro.titulo}</p>
                  <p className={`text-base font-extrabold ${infoFiltro.color} mt-0.5 tracking-tight`}>
                    {loadingVisitas ? "..." : infoFiltro.valor.toLocaleString()}
                  </p>
                </div>
              </div>

            </div>

            {/* Gráfico de Trading Profesional Compacto */}
            <div className="bg-tinta-900 p-3 rounded-xl border border-lavanda-600/50 shadow-md space-y-2 text-white">
              <div className="flex items-center justify-between border-b border-tinta-700 pb-1.5">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-menta-400 animate-ping"></span>
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-tinta-100">
                    Terminal XAU / WEB ({filtroPeriodo.toUpperCase()})
                  </h4>
                </div>
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-lavanda-600 text-lavanda-300 border border-lavanda-600">
                  {infoFiltro.subLabel}
                </span>
              </div>

              <div className="relative w-full h-32 md:h-40 bg-tinta-900/80 rounded-lg p-2 border border-tinta-700 overflow-hidden">
                <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} className="w-full h-full overflow-visible">
                  <defs>
                    <linearGradient id="tradingGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#7C69EF" stopOpacity="0.4" />
                      <stop offset="100%" stopColor="#7C69EF" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>

                  {areaSvgString && (
                    <path d={areaSvgString} fill="url(#tradingGradient)" />
                  )}

                  {pathSvgString && (
                    <path 
                      d={pathSvgString} 
                      fill="none" 
                      stroke="#A855F7" 
                      strokeWidth="2.5" 
                      strokeLinecap="round" 
                      strokeLinejoin="round" 
                    />
                  )}

                  {puntosCoordenadas.map((p, idx) => (
                    <g key={idx} className="group/node cursor-pointer">
                      <circle 
                        cx={p.x} 
                        cy={p.y} 
                        r="3.5" 
                        className="fill-lavanda-500 stroke-white stroke-1 transition-all duration-300 group-hover/node:scale-150" 
                      />
                      <foreignObject x={p.x - 36} y={p.y - 34} width="72" height="26" className="overflow-visible opacity-0 group-hover/node:opacity-100 transition-opacity z-30 pointer-events-none">
                        <div className="bg-tinta-900 border border-lavanda-500 text-white text-xs font-bold rounded px-1.5 py-0.5 text-center shadow-md">
                          {p.label}: {p.visitas}
                        </div>
                      </foreignObject>
                    </g>
                  ))}
                </svg>
              </div>

              <div className="flex justify-between px-1 text-xs font-mono font-bold text-tinta-300 overflow-x-auto gap-1.5">
                {datosActualesGrafico.map((item, index) => (
                  <div key={index} className="text-center shrink-0">
                    {item.label}
                  </div>
                ))}
              </div>
            </div>

            {/* Procedencia de Visitas / Redes Sociales */}
            <div className="bg-white/95 backdrop-blur-md p-3 rounded-xl border border-lavanda-100 shadow-2xs space-y-2">
              <div className="flex items-center justify-between border-b border-lavanda-100 pb-1.5">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-tinta-700 flex items-center gap-1.5">
                  <span>🎯</span> Procedencia de Visitas
                </h4>
                <span className="text-xs font-bold text-lavanda-600 bg-lavanda-50 px-2 py-0.5 rounded border border-lavanda-200">
                  Tráfico
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                
                {/* Instagram */}
                <div className="bg-lavanda-50/50 p-2 rounded-lg border border-lavanda-100/80 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-xs">📸</span>
                    <span className="text-xs font-extrabold text-lavanda-600">{calcularPorcentajeFuente(fuentesTráfico.instagram)}%</span>
                  </div>
                  <div className="my-1">
                    <span className="text-xs font-extrabold text-tinta-700 block truncate">Instagram</span>
                    <span className="text-xs font-bold text-tinta-500">{fuentesTráfico.instagram} vis.</span>
                  </div>
                  <div className="w-full bg-lavanda-200/60 h-1 rounded-full overflow-hidden">
                    <div className="bg-gradient-to-r from-chicle-500 to-lavanda-600 h-full rounded-full" style={{ width: `${calcularPorcentajeFuente(fuentesTráfico.instagram)}%` }}></div>
                  </div>
                </div>

                {/* TikTok */}
                <div className="bg-lavanda-50/50 p-2 rounded-lg border border-lavanda-100/80 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-xs">🎵</span>
                    <span className="text-xs font-extrabold text-lavanda-600">{calcularPorcentajeFuente(fuentesTráfico.tiktok)}%</span>
                  </div>
                  <div className="my-1">
                    <span className="text-xs font-extrabold text-tinta-700 block truncate">TikTok</span>
                    <span className="text-xs font-bold text-tinta-500">{fuentesTráfico.tiktok} vis.</span>
                  </div>
                  <div className="w-full bg-lavanda-200/60 h-1 rounded-full overflow-hidden">
                    <div className="bg-gradient-to-r from-tinta-700 to-lavanda-600 h-full rounded-full" style={{ width: `${calcularPorcentajeFuente(fuentesTráfico.tiktok)}%` }}></div>
                  </div>
                </div>

                {/* WhatsApp */}
                <div className="bg-lavanda-50/50 p-2 rounded-lg border border-lavanda-100/80 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-xs">💬</span>
                    <span className="text-xs font-extrabold text-lavanda-600">{calcularPorcentajeFuente(fuentesTráfico.whatsapp)}%</span>
                  </div>
                  <div className="my-1">
                    <span className="text-xs font-extrabold text-tinta-700 block truncate">WhatsApp</span>
                    <span className="text-xs font-bold text-tinta-500">{fuentesTráfico.whatsapp} vis.</span>
                  </div>
                  <div className="w-full bg-lavanda-200/60 h-1 rounded-full overflow-hidden">
                    <div className="bg-gradient-to-r from-menta-500 to-menta-600 h-full rounded-full" style={{ width: `${calcularPorcentajeFuente(fuentesTráfico.whatsapp)}%` }}></div>
                  </div>
                </div>

                {/* Facebook */}
                <div className="bg-lavanda-50/50 p-2 rounded-lg border border-lavanda-100/80 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-xs">👥</span>
                    <span className="text-xs font-extrabold text-lavanda-600">{calcularPorcentajeFuente(fuentesTráfico.facebook)}%</span>
                  </div>
                  <div className="my-1">
                    <span className="text-xs font-extrabold text-tinta-700 block truncate">Facebook</span>
                    <span className="text-xs font-bold text-tinta-500">{fuentesTráfico.facebook} vis.</span>
                  </div>
                  <div className="w-full bg-lavanda-200/60 h-1 rounded-full overflow-hidden">
                    <div className="bg-gradient-to-r from-blue-500 to-lavanda-600 h-full rounded-full" style={{ width: `${calcularPorcentajeFuente(fuentesTráfico.facebook)}%` }}></div>
                  </div>
                </div>

                {/* Directo / Web */}
                <div className="bg-lavanda-50/50 p-2 rounded-lg border border-lavanda-100/80 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-xs">🔗</span>
                    <span className="text-xs font-extrabold text-lavanda-600">{calcularPorcentajeFuente(fuentesTráfico.directo)}%</span>
                  </div>
                  <div className="my-1">
                    <span className="text-xs font-extrabold text-tinta-700 block truncate">Directo / URL</span>
                    <span className="text-xs font-bold text-tinta-500">{fuentesTráfico.directo} vis.</span>
                  </div>
                  <div className="w-full bg-lavanda-200/60 h-1 rounded-full overflow-hidden">
                    <div className="bg-gradient-to-r from-lavanda-400 to-lavanda-500 h-full rounded-full" style={{ width: `${calcularPorcentajeFuente(fuentesTráfico.directo)}%` }}></div>
                  </div>
                </div>

                {/* Otros */}
                <div className="bg-lavanda-50/50 p-2 rounded-lg border border-lavanda-100/80 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-xs">🌐</span>
                    <span className="text-xs font-extrabold text-lavanda-600">{calcularPorcentajeFuente(fuentesTráfico.otros)}%</span>
                  </div>
                  <div className="my-1">
                    <span className="text-xs font-extrabold text-tinta-700 block truncate">Otros / Ref</span>
                    <span className="text-xs font-bold text-tinta-500">{fuentesTráfico.otros} vis.</span>
                  </div>
                  <div className="w-full bg-lavanda-200/60 h-1 rounded-full overflow-hidden">
                    <div className="bg-gradient-to-r from-tinta-300 to-tinta-500 h-full rounded-full" style={{ width: `${calcularPorcentajeFuente(fuentesTráfico.otros)}%` }}></div>
                  </div>
                </div>

              </div>
            </div>

          </div>
        )}

        {activeTab === "vivo" && <EnVivo inventario={inventarioLocal} />}
        {activeTab === "historial" && <HistorialVisitas />}

        {activeTab === "inventario" && (
          <div className="space-y-3 animate-fadeIn">
            <h3 className="text-xs font-extrabold text-lavanda-600 uppercase tracking-wider flex items-center gap-1.5">
              <span>📦</span> Estadísticas del Catálogo e Inventario
            </h3>
            
            {/* Recuadros Cuadrados en Cuadrícula de 2 Columnas en Teléfono */}
            <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              
              <div className="bg-white/95 backdrop-blur-md p-3 rounded-2xl border border-lavanda-100 shadow-2xs aspect-square flex flex-col justify-between items-center text-center">
                <div className="w-full flex items-center justify-between">
                  <span className="text-xs sm:text-xs font-extrabold uppercase tracking-wider text-tinta-300">Catálogo</span>
                  <span className="w-6 h-6 rounded-lg bg-lavanda-50 text-lavanda-600 flex items-center justify-center text-xs font-bold">📋</span>
                </div>
                <div className="my-auto">
                  <p className="text-xs sm:text-[11px] text-tinta-500 font-bold uppercase truncate">Total Productos</p>
                  <p className="text-base sm:text-lg font-extrabold text-tinta-700 mt-0.5">{stockTotalUnidades.toLocaleString()} un.</p>
                </div>
                <div className="w-full flex items-center justify-center gap-1 pt-1 border-t border-lavanda-50 text-xs sm:text-xs font-extrabold text-tinta-500 truncate">
                  <span className="text-menta-600">🟢 {productosActivos}</span>
                  <span>•</span>
                  <span className="text-rose-600">🔴 {productosInactivos}</span>
                </div>
              </div>

              <div className="bg-white/95 backdrop-blur-md p-3 rounded-2xl border border-lavanda-100 shadow-2xs aspect-square flex flex-col justify-between items-center text-center">
                <div className="w-full flex items-center justify-between">
                  <span className="text-xs sm:text-xs font-extrabold uppercase tracking-wider text-tinta-300">Organización</span>
                  <span className="w-6 h-6 rounded-lg bg-lavanda-50 text-lavanda-600 flex items-center justify-center text-xs font-bold">🏷</span>
                </div>
                <div className="my-auto">
                  <p className="text-xs sm:text-[11px] text-tinta-500 font-bold uppercase truncate">Categorías</p>
                  <p className="text-base sm:text-lg font-extrabold text-tinta-700 mt-0.5">{totalCategorias.toLocaleString()}</p>
                </div>
                <p className="w-full text-xs sm:text-xs font-extrabold text-tinta-300 pt-1 border-t border-lavanda-50 truncate">
                  Secciones activas
                </p>
              </div>

              <div className="bg-white/95 backdrop-blur-md p-3 rounded-2xl border border-lavanda-100 shadow-2xs aspect-square flex flex-col justify-between items-center text-center">
                <div className="w-full flex items-center justify-between">
                  <span className="text-xs sm:text-xs font-extrabold uppercase tracking-wider text-tinta-300">Finanzas</span>
                  <span className="w-6 h-6 rounded-lg bg-lavanda-50 text-lavanda-600 flex items-center justify-center text-xs font-bold">💰</span>
                </div>
                <div className="my-auto">
                  <p className="text-xs sm:text-[11px] text-tinta-500 font-bold uppercase truncate">Inversión Stock</p>
                  <p className="text-sm sm:text-base font-extrabold text-lavanda-600 mt-0.5">${valorInventarioCosto.toLocaleString()}</p>
                </div>
                <p className="w-full text-xs sm:text-xs font-extrabold text-tinta-300 pt-1 border-t border-lavanda-50 truncate">
                  Valor mercancía
                </p>
              </div>

              <div className="bg-white/95 backdrop-blur-md p-3 rounded-2xl border border-lavanda-100 shadow-2xs aspect-square flex flex-col justify-between items-center text-center">
                <div className="w-full flex items-center justify-between">
                  <span className="text-xs sm:text-xs font-extrabold uppercase tracking-wider text-tinta-300">Proyección</span>
                  <span className="w-6 h-6 rounded-lg bg-menta-50 text-menta-600 flex items-center justify-center text-xs font-bold">📈</span>
                </div>
                <div className="my-auto">
                  <p className="text-xs sm:text-[11px] text-tinta-500 font-bold uppercase truncate">Ganancias Futuras</p>
                  <p className="text-sm sm:text-base font-extrabold text-menta-600 mt-0.5">${gananciasFuturas.toLocaleString()}</p>
                </div>
                <p className="w-full text-xs sm:text-xs font-extrabold text-menta-600 pt-1 border-t border-lavanda-50 truncate">
                  Margen estimado
                </p>
              </div>

            </div>
          </div>
        )}

      </div>

    </div>
  );
}