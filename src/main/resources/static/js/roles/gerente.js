// Endpoints y constantes usadas por la vista de gerente
const API = { compras: '/api/compras', citas: '/api/citas', productos: '/api/productos', usuarios: '/api/usuarios', servicios: '/api/servicios' };

// Estado local: Caches de datos que usa el panel del gerente
let _compras = [];
let _citas = [];
let _productos = [];
let _usuarios = [];
let _comprasFiltradas = [];
let _citasFiltradas = [];
let _servicios = [];
let _tipoVentasActivo = 'productos';
let _tipoCategoriaGrafico = 'productos';
let _paginaVentasActual = 1;
const VENTAS_POR_PAGINA = 20;
let _anioVentas = new Date().getFullYear();
const MESES_NOMBRES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
let _mesReporteServicios = new Date().getMonth();
let _anioReporteServicios = new Date().getFullYear();

// Inicialización: Valida sesión de gerente, carga datos y configura UI
document.addEventListener('DOMContentLoaded', async () => {
    inicializarEstadoCampana();
    inicializarEstadoSidebar();
    const sesion = obtenerSesion();
    if (!sesion || sesion.rol !== 'gerente') {
        window.location.href = '/inicio';
        return;
    }
    const menu = document.getElementById('gerenteNombreMenu');
    const breadcrumb = document.getElementById('topbarBreadcrumb');
    const nombreCompleto = `${sesion.nombres || ''} ${sesion.apellidos || ''}`.trim();
    if (menu) menu.textContent = nombreCompleto;
    if (breadcrumb) breadcrumb.textContent = `Gerente ${nombreCompleto}`;

    // Reconocimiento de cuenta de Gerente Supremo (Autoridad Suprema del sistema)
    const esSupremo = sesion.esGerenteSupremo === true || (sesion.email && sesion.email.toLowerCase() === 'cmjose21@gmail.com');
    if (esSupremo) {
        document.getElementById('secLabelGestionUsuarios')?.classList.remove('d-none');
        document.getElementById('linkSidebarUsuarios')?.classList.remove('d-none');
    } else {
        document.getElementById('secLabelGestionUsuarios')?.classList.add('d-none');
        document.getElementById('linkSidebarUsuarios')?.classList.add('d-none');
    }

    await cargarTodos();
    iniciarFiltrosVentas();
    iniciarFiltrosUsuarios();
    await actualizarConteoNotificacionesGerente();
    setInterval(actualizarConteoNotificacionesGerente, 15000);
});

// Carga una lista de API sin impedir que se procesen las demás si una falla
async function cargarListaApi(nombre, url) {
    try {
        const respuesta = await fetch(url);
        if (!respuesta.ok) {
            throw new Error(`La API de ${nombre} respondió con estado ${respuesta.status}.`);
        }
        const datos = await respuesta.json();
        if (!Array.isArray(datos)) {
            throw new Error(`La API de ${nombre} devolvió un formato inesperado.`);
        }
        return { datos, error: null };
    } catch (error) {
        console.error(`Error cargando ${nombre}:`, error);
        return { datos: [], error };
    }
}

// Carga en paralelo compras, citas, productos, usuarios y servicios
async function cargarTodos() {
    const resultados = await Promise.all(
        Object.entries(API).map(async ([nombre, url]) => [nombre, await cargarListaApi(nombre, url)])
    );
    const cargas = Object.fromEntries(resultados);
    _compras = cargas.compras.datos;
    _citas = cargas.citas.datos;
    _productos = cargas.productos.datos;
    _usuarios = cargas.usuarios.datos;
    _servicios = cargas.servicios.datos;

    _comprasFiltradas = ordenarVentasDesc(_compras);
    _citasFiltradas = ordenarVentasDesc(_citas);
    _paginaVentasActual = 1;

    const erroresRender = [];
    [
        ['dashboard', renderDashboard],
        ['ventas', renderVentas],
        ['reportes', renderReportes],
        ['gráficos', renderCharts],
        ['usuarios', renderUsuariosGestion]
    ].forEach(([seccion, renderizar]) => {
        try {
            renderizar();
        } catch (error) {
            console.error(`Error mostrando ${seccion} del gerente:`, error);
            erroresRender.push(seccion);
        }
    });

    const erroresCarga = Object.entries(cargas)
        .filter(([, carga]) => carga.error)
        .map(([nombre]) => nombre);
    const errores = [
        ...(erroresCarga.length ? [`No se pudieron cargar: ${erroresCarga.join(', ')}`] : []),
        ...(erroresRender.length ? [`No se pudieron mostrar: ${erroresRender.join(', ')}`] : [])
    ];
    if (errores.length) {
        mostrarToast(`${errores.join('. ')}. Revisa la conexión e inténtalo nuevamente.`, 'error');
    }
}

// Mapa entre nombre de sección y su URL real en el backend
const MAPA_SECCION_URL = {
    dashboard: 'general/resumen',
    ventas: 'analisis/ventas',
    reportes: 'analisis/reportes',
    usuarios: 'gestion/usuarios',
    'asistente-ia': 'analisis/asistente-ia'
};

// Cambia la sección activa del sidebar, sincroniza la URL sin recargar y persiste en localStorage y cookie
function mostrarSeccion(nombre, link) {
    document.querySelectorAll('.admin-section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.sidebar-link').forEach(l => l.classList.remove('active'));
    const sec = document.getElementById('sec-' + nombre);
    if (sec) sec.classList.add('active');
    const linkActivo = link || document.querySelector(`[data-seccion="${nombre}"]`);
    if (linkActivo) linkActivo.classList.add('active');
    if (nombre === 'usuarios') {
        renderUsuariosGestion();
    }
    if (nombre === 'dashboard' || nombre === 'resumen') {
        setTimeout(() => {
            window._chartVentas?.resize();
            window._chartCat?.resize();
        }, 50);
    }
    const sesion = obtenerSesion();
    const segmento = MAPA_SECCION_URL[nombre];
    if (sesion && segmento) {
        history.pushState({ seccion: nombre }, '', `/panel/gerente/${sesion.id}/${segmento}`);
    }
    try {
        localStorage.setItem('ultimaSeccionGerente', nombre);
        document.cookie = `ultimaSeccionGerente=${nombre}; path=/; max-age=31536000; SameSite=Lax`;
    } catch (e) {}
}

// Restaura el estado colapsado del sidebar desde localStorage en pantallas desktop
function inicializarEstadoSidebar() {
    const isMobile = window.matchMedia('(max-width: 991px)').matches;
    if (isMobile) return;
    try {
        if (localStorage.getItem('sidebarColapsado') === 'true') {
            document.getElementById('sidebar')?.classList.add('collapsed');
            document.getElementById('topbar')?.classList.add('collapsed');
            document.getElementById('mainContent')?.classList.add('collapsed');
        } else {
            document.getElementById('sidebar')?.classList.remove('collapsed');
            document.getElementById('topbar')?.classList.remove('collapsed');
            document.getElementById('mainContent')?.classList.remove('collapsed');
        }
    } catch (e) {}
}

// Alterna el estado del sidebar (móvil vs desktop) y persiste en localStorage
function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    const topbar = document.getElementById('topbar');
    const mainContent = document.getElementById('mainContent');
    const overlay = document.getElementById('sidebarOverlay');
    const isMobile = window.matchMedia('(max-width: 991px)').matches;
    if (isMobile) {
        sidebar.classList.toggle('mobile-open');
        overlay?.classList.toggle('show');
    } else {
        const estaColapsado = sidebar.classList.toggle('collapsed');
        topbar?.classList.toggle('collapsed', estaColapsado);
        mainContent?.classList.toggle('collapsed', estaColapsado);
        try {
            localStorage.setItem('sidebarColapsado', estaColapsado ? 'true' : 'false');
        } catch (e) {}
    }
}

// Cierra sidebar en vista móvil
function cerrarSidebarMobile() {
    document.getElementById('sidebar')?.classList.remove('mobile-open');
    document.getElementById('sidebarOverlay')?.classList.remove('show');
}

// Cierra sesión de gerente (wrapper)
function cerrarSesionGerente() {
    cerrarSesion();
}

// Calcula los ingresos de servicios completados, excluyendo servicios cancelados o pendientes
function calcularIngresosServiciosCompletados(citas = _citas) {
    return (citas || []).filter(c => c.estado === 'Completada' && c.servicio?.precioBase).reduce((acc, c) => acc + c.servicio.precioBase, 0);
}

function compraGeneraIngresos(compra) {
    const estado = String(compra?.estado || '').trim().toLowerCase();
    return estado === 'por entregar' || estado === 'entregado';
}

function calcularIngresosCompras(compras) {
    return (compras || [])
        .filter(compraGeneraIngresos)
        .reduce((acc, compra) => acc + (Number(compra.total) || 0), 0);
}

// Suma los ingresos por compras entregadas y los ingresos por servicios completados
function calcularVentasTotales() {
    const ingresosCompras = calcularIngresosCompras(_compras);
    const ingresosServicios = calcularIngresosServiciosCompletados(_citas);
    return ingresosCompras + ingresosServicios;
}

// Parsea de forma segura cualquier string de fecha ISO o YYYY-MM-DD
function parsearFechaYMD(fechaStr) {
    if (!fechaStr) return null;
    const str = String(fechaStr).trim();
    const ymd = str.substring(0, 10);
    const parts = ymd.split('-').map(Number);
    if (parts.length === 3 && !parts.some(Number.isNaN) && parts[0] > 1900 && parts[1] >= 1 && parts[1] <= 12 && parts[2] >= 1 && parts[2] <= 31) {
        return {
            anio: parts[0],
            mes: parts[1],
            dia: parts[2],
            fechaObj: new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0)
        };
    }
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
        return {
            anio: d.getFullYear(),
            mes: d.getMonth() + 1,
            dia: d.getDate(),
            fechaObj: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0)
        };
    }
    return null;
}

// Comprueba si una fecha corresponde a la semana actual del calendario (Lunes a Domingo)
function fechaEstaSemana(fechaISO) {
    const p = parsearFechaYMD(fechaISO);
    if (!p) return false;
    const hoy = new Date();
    const hoyMid = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 0, 0, 0, 0);
    const dia = hoyMid.getDay(); // 0: Dom, 1: Lun, ..., 6: Sab
    const diffLunes = dia === 0 ? -6 : 1 - dia;
    const inicioSemana = new Date(hoyMid);
    inicioSemana.setDate(hoyMid.getDate() + diffLunes);
    inicioSemana.setHours(0, 0, 0, 0);
    const finSemana = new Date(inicioSemana);
    finSemana.setDate(inicioSemana.getDate() + 6);
    finSemana.setHours(23, 59, 59, 999);
    return p.fechaObj >= inicioSemana && p.fechaObj <= finSemana;
}

// Comprueba si una fecha corresponde al mes actual del calendario
function fechaEsteMes(fechaISO) {
    const p = parsearFechaYMD(fechaISO);
    if (!p) return false;
    const hoy = new Date();
    return p.anio === hoy.getFullYear() && p.mes === (hoy.getMonth() + 1);
}

// Comprueba si una fecha corresponde al año actual del calendario
function fechaEsteAnio(fechaISO) {
    const p = parsearFechaYMD(fechaISO);
    if (!p) return false;
    const hoy = new Date();
    return p.anio === hoy.getFullYear();
}

// Obtiene la fecha de registro o primera interacción de un cliente
function obtenerFechaRegistroCliente(usuario) {
    if (!usuario) return null;
    const fechaDirecta = usuario.fechaRegistro || usuario.fechaCreacion || usuario.createdAt || usuario.fecha;
    if (Array.isArray(fechaDirecta) && fechaDirecta.length >= 3) {
        return `${fechaDirecta[0]}-${String(fechaDirecta[1]).padStart(2, '0')}-${String(fechaDirecta[2]).padStart(2, '0')}`;
    }
    if (fechaDirecta) return String(fechaDirecta).substring(0, 10);
    const fechas = [];
    _compras.forEach(c => {
        if (c.usuario?.id === usuario.id && c.fecha) {
            fechas.push(c.fecha.substring(0, 10));
        }
    });
    _citas.forEach(c => {
        if (c.usuario?.id === usuario.id && c.fecha) {
            fechas.push(c.fecha.substring(0, 10));
        }
    });
    if (fechas.length > 0) {
        fechas.sort();
        return fechas[0];
    }
    return null;
}

// Calcula las 4 métricas para un período dado según su función de filtro de fechas
function calcularMetricasPeriodo(filtroFn) {
    const comprasPeriodo = _compras.filter(c => c.fecha && filtroFn(c.fecha));
    const citasCompletadasPeriodo = _citas.filter(c => (c.estado === 'Completada' || c.estado === 'Atendida') && c.fecha && filtroFn(c.fecha));

    const ventasCompras = calcularIngresosCompras(comprasPeriodo);
    const ventasServicios = citasCompletadasPeriodo.reduce((acc, c) => acc + (Number(c.servicio?.precioBase) || 0), 0);
    const ventas = ventasCompras + ventasServicios;

    const citasAtendidas = citasCompletadasPeriodo.length;

    const productosVendidos = comprasPeriodo.reduce((acc, c) => {
        return acc + (c.detalles || []).reduce((s, d) => s + (Number(d.cantidad) || 0), 0);
    }, 0);

    const nuevosClientes = _usuarios.filter(u => {
        const fechaReg = obtenerFechaRegistroCliente(u);
        if (fechaReg) {
            return filtroFn(fechaReg);
        }
        return filtroFn === fechaEsteAnio;
    }).length;

    return {
        ventas,
        citasAtendidas,
        productosVendidos,
        nuevosClientes
    };
}

// Resuelve el texto horario para citas sin hora confirmada
function resolverTextoHoraCita(hora, estado) {
    const textoHora = String(hora || '').trim();
    if (!textoHora || textoHora.toLowerCase().includes('confirmar')) {
        return (estado === 'Pendiente' || !estado) ? 'Por confirmar' : estado;
    }
    return textoHora;
}

// Renderiza KPIs y pequeños resúmenes para el dashboard del gerente
function renderDashboard() {
    const clientesRegistrados = _usuarios.filter(u => obtenerRolMasAlto(u) === 'cliente').length;
    const citasMes = _citas.filter(c => c.fecha && fechaEsteMes(c.fecha)).length;
    const prodActivos = _productos.filter(p => !p.estado || p.estado === 'Activo').length;
    const serviciosActivos = _servicios.filter(s =>
        s.estado === 'Activo' && !String(s.nombre || '').trim().toLowerCase().includes('personalizad')
    ).length;
    const kpis = document.querySelectorAll('#sec-dashboard .kpi-value');
    if (kpis[0]) kpis[0].textContent = clientesRegistrados;
    if (kpis[1]) kpis[1].textContent = citasMes;
    if (kpis[2]) kpis[2].textContent = prodActivos;
    if (kpis[3]) kpis[3].textContent = serviciosActivos;
    const tbodyCitas = document.querySelector('#tablaProximasCitas tbody');
    if (tbodyCitas) {
        const proximas = _citas.filter(c => c.estado === 'Pendiente' || c.estado === 'Confirmada').slice(0, 5);
        if (proximas.length === 0) {
            tbodyCitas.innerHTML = `
            <tr>
                <td colspan="4" class="text-center text-muted py-4 align-middle">No hay citas próximas</td>
            </tr>`;
        } else {
            tbodyCitas.innerHTML = proximas.map(c => `
            <tr>
                <td class="text-center align-middle" style="padding-left: 1.25rem;">
                    <span class="dashboard-data-text cliente-cita-linea">${c.usuario?.nombres || '—'}</span>
                    <span class="dashboard-data-text cliente-cita-linea">${c.usuario?.apellidos || ''}</span>
                </td>
                <td class="text-center align-middle" style="white-space: normal; line-height: 1.35;">
                    <span class="dashboard-data-text">${c.servicio?.nombre || '—'}</span>
                </td>
                <td class="text-center align-middle" style="white-space: normal; line-height: 1.35;">
                    <div class="dashboard-data-text">${c.fecha || '—'}</div>
                    <small class="text-muted">${escapeHtml(resolverTextoHoraCita(c.hora, c.estado))}</small>
                </td>
                <td class="text-center align-middle" style="padding-right: 1.25rem;">
                    <span class="badge ${c.estado === 'Confirmada' ? 'bg-success' : 'bg-warning'} px-2 py-1">${c.estado}</span>
                </td>
            </tr>`).join('');
        }
    }
    const contadorProductos = {};
    _compras.forEach(compra => {
        (compra.detalles || []).forEach(d => {
            const nombre = d.producto?.nombre || 'Producto';
            contadorProductos[nombre] = (contadorProductos[nombre] || 0) + d.cantidad;
        });
    });
    const topProductos = Object.entries(contadorProductos).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const maxVentas = topProductos[0]?.[1] || 1;
    const contenedorTop = document.getElementById('productosMasVendidos');
    if (contenedorTop) {
        if (topProductos.length > 0) {
            contenedorTop.className = 'admin-card-body flex-grow-1';
            contenedorTop.innerHTML = topProductos.map(([nombre, cant], idx) => `
        <div class="${idx === topProductos.length - 1 ? 'mb-0' : 'mb-3'}">
            <div class="d-flex justify-content-between mb-1">
                <span class="dashboard-data-text text-truncate me-2">${nombre}</span>
                <small class="text-muted text-nowrap">${cant} uds.</small>
            </div>
            <div class="progress" style="height:8px;">
                <div class="progress-bar progress-bar-marca" style="width:${Math.round((cant / maxVentas) * 100)}%"></div>
            </div>
        </div>`).join('');
        } else {
            contenedorTop.className = 'admin-card-body flex-grow-1 d-flex flex-column justify-content-center';
            contenedorTop.innerHTML = `<p class="text-muted small text-center py-4 mb-0">No hay compras registradas aún.</p>`;
        }
    }
}

// Alterna entre la tabla de ventas de productos y ventas por servicio
function cambiarTipoVentas(tipo) {
    _tipoVentasActivo = tipo;
    _paginaVentasActual = 1;
    const btnProd = document.getElementById('btnTabVentasProductos');
    const btnServ = document.getElementById('btnTabVentasServicios');
    if (btnProd && btnServ) {
        btnProd.className = tipo === 'productos' ? 'tab-ventas-btn active' : 'tab-ventas-btn';
        btnServ.className = tipo === 'servicios' ? 'tab-ventas-btn active' : 'tab-ventas-btn';
        btnProd.blur();
        btnServ.blur();
    }
    if (tipo === 'productos') {
        _comprasFiltradas = ordenarVentasDesc(_compras);
    } else {
        _citasFiltradas = ordenarVentasDesc(_citas);
    }
    renderVentas();
}

// Inicializa filtros y acciones del panel de ventas (buscar, filtrar, exportar)
function iniciarFiltrosVentas() {
    const inputBusq = document.getElementById('filtroVentasBuscar') || document.querySelector('#sec-ventas input[type="text"]');
    const inputFechaIni = document.getElementById('filtroVentasDesde') || document.querySelectorAll('#sec-ventas input[type="date"]')[0];
    const inputFechaFin = document.getElementById('filtroVentasHasta') || document.querySelectorAll('#sec-ventas input[type="date"]')[1];
    const btnFiltrar = document.getElementById('btnFiltrarVentas') || document.querySelector('#sec-ventas .btn-filtrar-ventas');
    const btnLimpiar = document.getElementById('btnLimpiarFiltrosVentas');
    const btnExportar = document.getElementById('btnExportarVentas');
    const btnExportarServicios = document.getElementById('btnExportarServicios');

    // Validación interactiva de rangos de fecha (de pasado al presente)
    inputFechaIni?.addEventListener('change', () => {
        if (inputFechaIni.value && inputFechaFin) {
            inputFechaFin.min = inputFechaIni.value;
        }
    });
    inputFechaFin?.addEventListener('change', () => {
        if (inputFechaFin.value && inputFechaIni) {
            inputFechaIni.max = inputFechaFin.value;
        }
    });

    inputBusq?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            btnFiltrar?.click();
        }
    });

    // Botón Filtrar: requiere texto de búsqueda y un rango de fechas completo
    btnFiltrar?.addEventListener('click', () => {
        ejecutarFiltroVentas(true);
        btnFiltrar.blur();
    });

    // Botón Limpiar filtros: Restablece campos de búsqueda y fecha, y muestra todos los registros
    btnLimpiar?.addEventListener('click', () => {
        limpiarFiltrosVentas();
        btnLimpiar.blur();
    });
    const btnExportarPdf = document.getElementById('btnExportarVentasPdf');
    const btnExportarServiciosPdf = document.getElementById('btnExportarServiciosPdf');
    if (btnExportar && !btnExportar.dataset.bound) {
        btnExportar.dataset.bound = 'true';
        btnExportar.addEventListener('click', (e) => {
            e.preventDefault();
            btnExportar.blur();
            exportarVentasExcel();
        });
    }
    if (btnExportarServicios && !btnExportarServicios.dataset.bound) {
        btnExportarServicios.dataset.bound = 'true';
        btnExportarServicios.addEventListener('click', (e) => {
            e.preventDefault();
            btnExportarServicios.blur();
            exportarServiciosExcel();
        });
    }
    if (btnExportarPdf && !btnExportarPdf.dataset.bound) {
        btnExportarPdf.dataset.bound = 'true';
        btnExportarPdf.addEventListener('click', (e) => {
            e.preventDefault();
            btnExportarPdf.blur();
            exportarVentasPdf();
        });
    }
    if (btnExportarServiciosPdf && !btnExportarServiciosPdf.dataset.bound) {
        btnExportarServiciosPdf.dataset.bound = 'true';
        btnExportarServiciosPdf.addEventListener('click', (e) => {
            e.preventDefault();
            btnExportarServiciosPdf.blur();
            exportarServiciosPdf();
        });
    }
}

// Limpia los filtros de búsqueda y fechas y restaura la vista completa de la tabla activa
function limpiarFiltrosVentas() {
    const inputBusq = document.getElementById('filtroVentasBuscar');
    const inputFechaIni = document.getElementById('filtroVentasDesde');
    const inputFechaFin = document.getElementById('filtroVentasHasta');
    const hayFiltros = Boolean(
        inputBusq?.value.trim() || inputFechaIni?.value || inputFechaFin?.value
    );
    if (!hayFiltros) {
        mostrarToast('No hay filtros ingresados para limpiar', 'error');
        return;
    }

    if (inputBusq) inputBusq.value = '';
    if (inputFechaIni) {
        inputFechaIni.value = '';
        inputFechaIni.removeAttribute('max');
    }
    if (inputFechaFin) {
        inputFechaFin.value = '';
        inputFechaFin.removeAttribute('min');
    }
    _comprasFiltradas = ordenarVentasDesc(_compras);
    _citasFiltradas = ordenarVentasDesc(_citas);
    _paginaVentasActual = 1;
    renderVentas();
    mostrarToast('Filtros limpiados correctamente', 'success');
}
window.limpiarFiltrosVentas = limpiarFiltrosVentas;

// Ejecuta el filtro de búsqueda y rango de fechas para el apartado activo
function ejecutarFiltroVentas(conToast = false) {
    const inputBusq = document.getElementById('filtroVentasBuscar') || document.querySelector('#sec-ventas input[type="text"]');
    const inputFechaIni = document.getElementById('filtroVentasDesde') || document.querySelectorAll('#sec-ventas input[type="date"]')[0];
    const inputFechaFin = document.getElementById('filtroVentasHasta') || document.querySelectorAll('#sec-ventas input[type="date"]')[1];
    const termino = (inputBusq?.value || '').toLowerCase().trim();
    const desde = inputFechaIni?.value || '';
    const hasta = inputFechaFin?.value || '';
    if (!termino) {
        mostrarToast('Ingrese un cliente, producto o servicio para aplicar el filtro', 'error');
        return;
    }
    if (!desde || !hasta) {
        mostrarToast('Seleccione un rango de fechas completo para procesar el filtro', 'error');
        return;
    }
    if (desde && hasta && desde > hasta) {
        mostrarToast('El rango de fechas no es válido. La fecha inicial debe ser anterior o igual a la final.', 'error');
        return;
    }
    if (_tipoVentasActivo === 'productos') {
        const filtradas = _compras.filter(c => {
            const cliente = `${c.usuario?.nombres || ''} ${c.usuario?.apellidos || ''}`.toLowerCase();
            const productos = (c.detalles || []).map(d => d.producto?.nombre || '').join(' ').toLowerCase();
            const matchTexto = !termino || cliente.includes(termino) || productos.includes(termino);
            const fechaCompra = (c.fecha || '').substring(0, 10);
            const matchDesde = !desde || fechaCompra >= desde;
            const matchHasta = !hasta || fechaCompra <= hasta;
            return matchTexto && matchDesde && matchHasta;
        });
        _comprasFiltradas = ordenarVentasDesc(filtradas);
        _paginaVentasActual = 1;
        renderVentas();
        if (conToast) {
            if (_comprasFiltradas.length > 0) {
                mostrarToast(`Filtro aplicado: ${_comprasFiltradas.length} venta(s) de productos encontrada(s)`, 'success');
            } else {
                mostrarToast('No se encontraron ventas para los criterios seleccionados', 'error');
            }
        }
    } else {
        const filtradas = _citas.filter(c => {
            const cliente = `${c.usuario?.nombres || ''} ${c.usuario?.apellidos || ''}`.toLowerCase();
            const servicio = (c.servicio?.nombre || '').toLowerCase();
            const matchTexto = !termino || cliente.includes(termino) || servicio.includes(termino);
            const fechaCita = (c.fecha || '').substring(0, 10);
            const matchDesde = !desde || fechaCita >= desde;
            const matchHasta = !hasta || fechaCita <= hasta;
            return matchTexto && matchDesde && matchHasta;
        });
        _citasFiltradas = ordenarVentasDesc(filtradas);
        _paginaVentasActual = 1;
        renderVentas();
        if (conToast) {
            if (_citasFiltradas.length > 0) {
                mostrarToast(`Filtro aplicado: ${_citasFiltradas.length} venta(s) de servicios encontrada(s)`, 'success');
            } else {
                mostrarToast('No se encontraron ventas para los criterios seleccionados', 'error');
            }
        }
    }
}

// Muestra fecha y hora en líneas separadas, sin duplicar el estado de la venta
function formatearFechaHora(fechaStr, horaStr = '') {
    if (!fechaStr) return '—';
    const partesFecha = String(fechaStr).trim().split(/[T\s]+/, 2);
    const fecha = partesFecha[0];
    let hora = String(horaStr || partesFecha[1] || '').trim();
    if (hora.toLowerCase().includes('confirmar')) hora = '';
    return `<div>${escapeHtml(fecha)}</div>${hora ? `<div>${escapeHtml(hora.substring(0, 5))}</div>` : ''}`;
}

// Ordena transacciones (ventas de productos o servicios) mostrando la última venta registrada primero
function ordenarVentasDesc(lista) {
    return [...(lista || [])].sort((a, b) => {
        // Criterio 1: Fecha (más reciente primero)
        const fA = (a.fecha || '').substring(0, 10);
        const fB = (b.fecha || '').substring(0, 10);
        if (fA !== fB) {
            return fB.localeCompare(fA);
        }
        // Criterio 2: Hora
        const hA = (a.hora || (a.fecha || '').substring(11)).trim();
        const hB = (b.hora || (b.fecha || '').substring(11)).trim();
        if (hA && hB && hA !== hB) {
            return hB.localeCompare(hA);
        }
        // Criterio 3: ID de transacción descendente (último registro creado en BD primero)
        return (Number(b.id) || 0) - (Number(a.id) || 0);
    });
}

// Actualiza el contenedor del total con diseño en letras limpias (sin bordes ni fondos)
function actualizarTotalVentasUI(totalEl, etiqueta, monto) {
    if (!totalEl) return;
    totalEl.className = 'mb-0 lbl-total-ventas';
    totalEl.innerHTML = `<strong>${etiqueta}</strong> <span class="lbl-total-monto">S/ ${Number(monto || 0).toFixed(2)}</span>`;
}

// Obtiene el monto a cobrar y el estado de pago de una cita (las citas canceladas no generan cobro)
function obtenerDatosPagoCita(cita) {
    const esCancelada = cita?.estado === 'Cancelada';
    const esCompletada = cita?.estado === 'Completada';
    const monto = esCancelada ? 0 : Number(cita?.servicio?.precioBase || 0);
    const metodoPago = esCancelada ? 'Sin cobro' : (cita?.metodoPago || (esCompletada ? 'Efectivo' : 'Pendiente'));
    return { monto, metodoPago };
}

function formatearMetodoPago(metodoPago) {
    return escapeHtml(String(metodoPago || 'No especificado').trim());
}

// Renderiza la tabla de ventas según el tipo activo (Productos o Servicios) con paginación
function renderVentas() {
    const thead = document.getElementById('theadVentas') || document.querySelector('#sec-ventas thead');
    const tbody = document.getElementById('tbodyVentas') || document.querySelector('#sec-ventas tbody');
    const totalEl = document.getElementById('lblTotalVentas') || document.querySelector('#sec-ventas .admin-card-body.border-top p');
    if (!tbody) return;

    if (_tipoVentasActivo === 'productos') {
        if (thead) {
            thead.innerHTML = `
            <tr>
                <th class="text-center" style="width: 9%; padding-left: 1.25rem;">#VENTA</th>
                <th class="text-center" style="width: 16%;">CLIENTE</th>
                <th class="text-center" style="width: 29%;">PRODUCTOS</th>
                <th class="text-center" style="width: 13%;">FECHA</th>
                <th class="text-center" style="width: 10%;">TOTAL</th>
                <th class="text-center" style="width: 11%;">ESTADO</th>
                <th class="text-center" style="width: 12%; padding-right: 1.25rem;">PAGO</th>
            </tr>`;
        }

        if (_comprasFiltradas.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted py-4 align-middle">No hay ventas registradas para este filtro.</td></tr>`;
            actualizarTotalVentasUI(totalEl, 'Total de productos en este mes:', 0);
            renderPaginacionVentas(0);
            return;
        }

        const totalPaginas = Math.max(1, Math.ceil(_comprasFiltradas.length / VENTAS_POR_PAGINA));
        if (_paginaVentasActual > totalPaginas) _paginaVentasActual = totalPaginas;
        if (_paginaVentasActual < 1) _paginaVentasActual = 1;
        const inicio = (_paginaVentasActual - 1) * VENTAS_POR_PAGINA;
        const paginaCompras = _comprasFiltradas.slice(inicio, inicio + VENTAS_POR_PAGINA);

        const badgeEstado = { 'Entregado': 'bg-success', 'Por entregar': 'bg-warning', 'Sin pagar': 'bg-danger' };
        tbody.innerHTML = paginaCompras.map((c) => {
            const productos = (c.detalles || []).map(d => `${d.producto?.nombre || 'Prod.'} x${d.cantidad}`).join(', ') || '—';
            const claseEstado = badgeEstado[c.estado] || 'bg-secondary';
            const metodoPago = c.metodoPago || 'No especificado';
            return `
            <tr>
                <td class="fw-semibold text-center align-middle" style="padding-left: 1.25rem;">#V-${String(c.id).padStart(3, '0')}</td>
                <td class="text-center align-middle" style="white-space: normal; line-height: 1.35;">${escapeHtml(c.usuario?.nombres || '—')}<br>${escapeHtml(c.usuario?.apellidos || '')}</td>
                <td class="text-center align-middle" style="white-space: normal; line-height: 1.35;">${escapeHtml(productos)}</td>
                <td class="text-center align-middle" style="white-space: normal; line-height: 1.35;">${formatearFechaHora(c.fecha, c.hora)}</td>
                <td class="text-center align-middle">S/ ${(Number(c.total) || 0).toFixed(2)}</td>
                <td class="text-center align-middle"><span class="badge ${claseEstado} px-2 py-1">${escapeHtml(c.estado || '—')}</span></td>
                <td class="text-center align-middle" style="padding-right: 1.25rem;">${formatearMetodoPago(metodoPago)}</td>
            </tr>`;
        }).join('');

        const total = calcularIngresosCompras(_comprasFiltradas);
        actualizarTotalVentasUI(totalEl, 'Total de productos en este mes:', total);
        renderPaginacionVentas(_comprasFiltradas.length);

    } else {
        // Modo ventas por servicio
        if (thead) {
            thead.innerHTML = `
            <tr>
                <th class="text-center" style="width: 9%; padding-left: 1.25rem;">#SERVICIO</th>
                <th class="text-center" style="width: 16%;">CLIENTE</th>
                <th class="text-center" style="width: 29%;">SERVICIO</th>
                <th class="text-center" style="width: 13%;">FECHA</th>
                <th class="text-center" style="width: 10%;">TOTAL</th>
                <th class="text-center" style="width: 11%;">ESTADO</th>
                <th class="text-center" style="width: 12%; padding-right: 1.25rem;">PAGO</th>
            </tr>`;
        }

        if (_citasFiltradas.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted py-4 align-middle">No hay ventas registradas para este filtro.</td></tr>`;
            actualizarTotalVentasUI(totalEl, 'Total de servicios en este mes:', 0);
            renderPaginacionVentas(0);
            return;
        }

        const totalPaginas = Math.max(1, Math.ceil(_citasFiltradas.length / VENTAS_POR_PAGINA));
        if (_paginaVentasActual > totalPaginas) _paginaVentasActual = totalPaginas;
        if (_paginaVentasActual < 1) _paginaVentasActual = 1;
        const inicio = (_paginaVentasActual - 1) * VENTAS_POR_PAGINA;
        const paginaCitas = _citasFiltradas.slice(inicio, inicio + VENTAS_POR_PAGINA);

        const badgeEstadoCita = {
            'Completada': 'bg-success',
            'Confirmada': 'bg-primary',
            'Pendiente': 'bg-warning',
            'Cancelada': 'bg-danger'
        };

        tbody.innerHTML = paginaCitas.map((c) => {
            const claseEstado = badgeEstadoCita[c.estado] || 'bg-secondary';
            const { monto, metodoPago } = obtenerDatosPagoCita(c);
            return `
            <tr>
                <td class="fw-semibold text-center align-middle" style="padding-left: 1.25rem;">#S-${String(c.id).padStart(3, '0')}</td>
                <td class="text-center align-middle" style="white-space: normal; line-height: 1.35;">${escapeHtml(c.usuario?.nombres || '—')}<br>${escapeHtml(c.usuario?.apellidos || '')}</td>
                <td class="text-center align-middle" style="white-space: normal; line-height: 1.35;">${escapeHtml(c.servicio?.nombre || '—')}</td>
                <td class="text-center align-middle" style="white-space: normal; line-height: 1.35;">${formatearFechaHora(c.fecha, c.hora)}</td>
                <td class="text-center align-middle">S/ ${monto.toFixed(2)}</td>
                <td class="text-center align-middle"><span class="badge ${claseEstado} px-2 py-1">${escapeHtml(c.estado || '—')}</span></td>
                <td class="text-center align-middle" style="padding-right: 1.25rem;">${formatearMetodoPago(metodoPago)}</td>
            </tr>`;
        }).join('');

        const total = _citasFiltradas.reduce((acc, c) => acc + obtenerDatosPagoCita(c).monto, 0);
        actualizarTotalVentasUI(totalEl, 'Total de servicios en este mes:', total);
        renderPaginacionVentas(_citasFiltradas.length);
    }
}

// Renderiza los controles de paginación numérica a la derecha del total
function renderPaginacionVentas(totalRegistros) {
    const cont = document.getElementById('paginacionVentas');
    if (!cont) return;
    if (!totalRegistros || totalRegistros === 0) {
        cont.innerHTML = '';
        return;
    }
    const totalPaginas = Math.max(1, Math.ceil(totalRegistros / VENTAS_POR_PAGINA));
    const maxBotones = Math.min(5, totalPaginas);
    let html = '';
    for (let i = 1; i <= maxBotones; i++) {
        const activo = i === _paginaVentasActual ? 'active' : '';
        html += `<button type="button" class="btn-paginacion-ventas ${activo}" onclick="irAPaginaVentas(${i})">${i}</button>`;
    }
    if (totalPaginas > 5) {
        html += `<span class="paginacion-resumen-paginas ms-2">… de ${totalPaginas} págs.</span>`;
    }
    cont.innerHTML = html;
}

// Navega a la página indicada en la tabla de ventas
function irAPaginaVentas(pagina) {
    _paginaVentasActual = pagina;
    renderVentas();
}

// Variable de control para evitar descargas duplicadas o peticiones simultáneas
let _exportandoExcel = false;

// Generador modular de hojas Excel profesionales con diseño corporativo, anchos automáticos y formatos numéricos
async function generarExcelProfesional({ titulo, subtitulo, nombreHoja, nombreArchivo, cabeceras, filas, columnaTotalIndex = 0 }) {
    if (typeof ExcelJS !== 'undefined') {
        const workbook = new ExcelJS.Workbook();
        workbook.creator = 'Ricar Autoboutique';
        workbook.created = new Date();
        const worksheet = workbook.addWorksheet(nombreHoja, {
            views: [{ showGridLines: true }]
        });

        const totalCols = cabeceras.length;
        const endColLetter = String.fromCharCode(64 + totalCols);

        // Fila 1: Banner de título corporativo centrado
        worksheet.mergeCells(`A1:${endColLetter}1`);
        const titleCell = worksheet.getCell('A1');
        titleCell.value = titulo;
        titleCell.font = { name: 'Segoe UI', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
        titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0A3D6B' } };
        titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
        worksheet.getRow(1).height = 30;

        // Fila 2: Subtítulo con metadata y filtros centrado
        worksheet.mergeCells(`A2:${endColLetter}2`);
        const subCell = worksheet.getCell('A2');
        subCell.value = subtitulo;
        subCell.font = { name: 'Segoe UI', size: 9, italic: true, color: { argb: 'FF334155' } };
        subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
        subCell.alignment = { vertical: 'middle', horizontal: 'center' };
        worksheet.getRow(2).height = 20;

        // Fila 3: Espaciador
        worksheet.getRow(3).height = 8;

        // Fila 4: Cabeceras de tabla centradas
        const headerRow = worksheet.getRow(4);
        headerRow.values = cabeceras;
        headerRow.height = 26;
        headerRow.eachCell((cell) => {
            cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0A3D6B' } };
            cell.alignment = { vertical: 'middle', horizontal: 'center' };
            cell.border = {
                top: { style: 'thin', color: { argb: 'FF0A3D6B' } },
                left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
                bottom: { style: 'medium', color: { argb: 'FF0A3D6B' } },
                right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
            };
        });

        // Filas de datos (a partir de la fila 5) - TODOS LOS CAMPOS CENTRADOS
        const yaTieneFilaTotal = filas.some(f => f && f[0] === 'TOTAL');
        filas.forEach((datosFila, idx) => {
            const row = worksheet.addRow(datosFila);
            const esFilaTotal = datosFila[0] === 'TOTAL';
            row.height = esFilaTotal ? 26 : 22;
            const bgArgb = esFilaTotal ? 'FFE8F1FF' : (idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC');

            row.eachCell((cell, colNumber) => {
                cell.font = { name: 'Segoe UI', size: esFilaTotal ? 10 : 9.5, bold: esFilaTotal || colNumber === 1, color: { argb: (esFilaTotal || colNumber === 1) ? 'FF0A3D6B' : 'FF1E293B' } };
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
                cell.border = esFilaTotal ? {
                    top: { style: 'thin', color: { argb: 'FF94A3B8' } },
                    left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
                    bottom: { style: 'double', color: { argb: 'FF0A3D6B' } },
                    right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
                } : {
                    top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
                    left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
                    bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
                    right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
                };

                // Todos los campos centrados tanto horizontal como verticalmente
                cell.alignment = { vertical: 'middle', horizontal: 'center' };

                if (colNumber === 1) {
                    cell.font = { name: 'Segoe UI', size: esFilaTotal ? 10 : 9.5, bold: true, color: { argb: 'FF0A3D6B' } };
                } else if (colNumber === columnaTotalIndex || (typeof cell.value === 'number' && (colNumber === 3 || colNumber === 5))) {
                    cell.numFmt = '"S/" #,##0.00';
                    cell.font = { name: 'Segoe UI', size: esFilaTotal ? 10 : 9.5, bold: esFilaTotal || colNumber === columnaTotalIndex, color: { argb: 'FF0A3D6B' } };
                }
            });
        });

        // Fila resumen de total general centrada (solo si no viene ya incluida en las filas)
        if (columnaTotalIndex > 0 && filas.length > 0 && !yaTieneFilaTotal) {
            const totalRowIndex = worksheet.rowCount + 1;
            const totalRow = worksheet.getRow(totalRowIndex);
            totalRow.height = 26;

            const etiquetaColIndex = columnaTotalIndex - 1 > 0 ? columnaTotalIndex - 1 : 1;
            const etiquetaCell = totalRow.getCell(etiquetaColIndex);
            etiquetaCell.value = 'TOTAL:';
            etiquetaCell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FF0A3D6B' } };
            etiquetaCell.alignment = { vertical: 'middle', horizontal: 'center' };

            const totalCell = totalRow.getCell(columnaTotalIndex);
            const totalLetra = String.fromCharCode(64 + columnaTotalIndex);
            totalCell.value = { formula: `SUM(${totalLetra}5:${totalLetra}${totalRowIndex - 1})` };
            totalCell.numFmt = '"S/" #,##0.00';
            totalCell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FF0A3D6B' } };
            totalCell.alignment = { vertical: 'middle', horizontal: 'center' };

            totalRow.eachCell((cell) => {
                cell.alignment = { vertical: 'middle', horizontal: 'center' };
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F1FF' } };
                cell.border = {
                    top: { style: 'thin', color: { argb: 'FF94A3B8' } },
                    bottom: { style: 'double', color: { argb: 'FF0A3D6B' } }
                };
            });
        }

        // Ajuste automático de anchura de columnas
        worksheet.columns.forEach((column) => {
            let maxLen = 12;
            column.eachCell({ includeEmpty: false }, (cell, rowNumber) => {
                if (rowNumber >= 4) {
                    const val = cell.value;
                    const str = val ? (typeof val === 'object' && val.result ? String(val.result) : String(val)) : '';
                    if (str.length > maxLen) {
                        maxLen = str.length;
                    }
                }
            });
            column.width = Math.min(Math.max(maxLen + 4, 15), 55);
        });

        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = nombreArchivo;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
            if (a.parentNode) {
                a.parentNode.removeChild(a);
            }
            window.URL.revokeObjectURL(url);
        }, 200);
        return true;
    } else if (typeof XLSX !== 'undefined') {
        // Soporte alternativo con SheetJS
        const datosObj = filas.map(f => {
            const obj = {};
            cabeceras.forEach((c, idx) => {
                obj[c] = f[idx];
            });
            return obj;
        });
        const hoja = XLSX.utils.json_to_sheet(datosObj);
        hoja['!cols'] = cabeceras.map(() => ({ wch: 22 }));
        const libro = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(libro, hoja, nombreHoja);
        XLSX.writeFile(libro, nombreArchivo);
        return true;
    } else {
        throw new Error('No se encontró ninguna librería de exportación a Excel disponible.');
    }
}

// Exporta las ventas filtradas a Excel analizando la pestaña actualmente seleccionada (Productos o Servicios)
async function exportarVentasExcel() {
    if (_exportandoExcel) return;
    _exportandoExcel = true;

    try {
        // Analiza directamente el botón activo en la interfaz
        const btnServicios = document.getElementById('btnTabVentasServicios');
        const esServicios = btnServicios?.classList.contains('active') || _tipoVentasActivo === 'servicios';
        const ahora = new Date().toLocaleString('es-PE');
        const fechaISO = new Date().toISOString().slice(0, 10);

        if (esServicios) {
            if (!_citasFiltradas || _citasFiltradas.length === 0) {
                mostrarToast('No hay ventas por servicio registradas para exportar a Excel', 'error');
                return;
            }
            const cabeceras = ['# SERVICIO', 'CLIENTE', 'SERVICIO', 'FECHA Y HORA', 'TOTAL', 'ESTADO', 'MÉTODO DE PAGO'];
            const filas = _citasFiltradas.map(c => {
                const { monto, metodoPago } = obtenerDatosPagoCita(c);
                return [
                    `#S-${String(c.id).padStart(3, '0')}`,
                    `${c.usuario?.nombres || ''} ${c.usuario?.apellidos || ''}`.trim() || '—',
                    c.servicio?.nombre || '—',
                    `${c.fecha || ''} ${c.hora || ''}`.trim() || '—',
                    monto,
                    c.estado || '—',
                    metodoPago
                ];
            });
            await generarExcelProfesional({
                titulo: 'RICAR AUTOBOUTIQUE - REGISTRO DE VENTAS POR SERVICIO',
                subtitulo: `Exportado el ${ahora} | Total transacciones: ${filas.length}`,
                nombreHoja: 'Ventas por Servicio',
                nombreArchivo: `ventas_servicios_${fechaISO}.xlsx`,
                cabeceras,
                filas,
                columnaTotalIndex: 5
            });
            mostrarToast('Reporte de ventas por servicio exportado en Excel exitosamente', 'success');
        } else {
            if (!_comprasFiltradas || _comprasFiltradas.length === 0) {
                mostrarToast('No hay ventas de productos registradas para exportar a Excel', 'error');
                return;
            }
            const cabeceras = ['# VENTA', 'CLIENTE', 'PRODUCTOS ADQUIRIDOS', 'FECHA Y HORA', 'TOTAL', 'ESTADO', 'MÉTODO DE PAGO'];
            const filas = _comprasFiltradas.map(c => [
                `#V-${String(c.id).padStart(3, '0')}`,
                `${c.usuario?.nombres || ''} ${c.usuario?.apellidos || ''}`.trim() || '—',
                (c.detalles || []).map(d => `${d.producto?.nombre || 'Prod.'} x${d.cantidad}`).join(', ') || '—',
                `${c.fecha || ''} ${c.hora || ''}`.trim() || '—',
                Number(c.total || 0),
                c.estado || '—',
                c.metodoPago || 'No especificado'
            ]);
            await generarExcelProfesional({
                titulo: 'RICAR AUTOBOUTIQUE - REGISTRO DE VENTAS DE PRODUCTOS',
                subtitulo: `Exportado el ${ahora} | Total transacciones: ${filas.length}`,
                nombreHoja: 'Ventas de Productos',
                nombreArchivo: `ventas_productos_${fechaISO}.xlsx`,
                cabeceras,
                filas,
                columnaTotalIndex: 5
            });
            mostrarToast('Reporte de ventas de productos exportado en Excel exitosamente', 'success');
        }
    } catch (e) {
        console.error('Error al exportar ventas:', e);
        mostrarToast('Error al exportar reporte de ventas a Excel', 'error');
    } finally {
        setTimeout(() => { _exportandoExcel = false; }, 1000);
    }
}

// Exporta reportes por servicio a Excel usando formato corporativo completo y reconociendo el mes actual seleccionado
async function exportarServiciosExcel() {
    if (_exportandoExcel) return;
    _exportandoExcel = true;

    try {
        const datosMes = obtenerDatosServiciosMes(_mesReporteServicios, _anioReporteServicios);
        const nombreMes = MESES_NOMBRES[_mesReporteServicios];

        if (datosMes.servicios.length === 0) {
            mostrarToast('No hay ventas por servicio registradas en este mes para exportar a Excel', 'error');
            return;
        }

        const ahora = new Date().toLocaleString('es-PE');
        const cabeceras = ['SERVICIO', 'CITAS ATENDIDAS', 'INGRESOS', '% DEL TOTAL', 'TENDENCIA'];
        const filas = datosMes.servicios.map(s => [
            s.nombre,
            s.citas,
            Number(s.ingresos || 0),
            `${s.pct}%`,
            s.tendencia
        ]);

        filas.push([
            'TOTAL',
            datosMes.totalCitas,
            Number(datosMes.totalIngresos || 0),
            `${datosMes.promedioPct}%`,
            `${datosMes.maxTendencia} este período`
        ]);

        await generarExcelProfesional({
            titulo: 'RICAR AUTOBOUTIQUE - REPORTE DE VENTAS POR SERVICIO',
            subtitulo: `Período: ${nombreMes} ${_anioReporteServicios} | Exportado el ${ahora} | Servicios evaluados: ${datosMes.servicios.length}`,
            nombreHoja: `Ventas ${nombreMes} ${_anioReporteServicios}`,
            nombreArchivo: `reporte_ventas_servicio_${nombreMes.toLowerCase()}_${_anioReporteServicios}.xlsx`,
            cabeceras,
            filas,
            columnaTotalIndex: 3
        });
        mostrarToast(`Reporte de ventas por servicio de ${nombreMes} exportado en Excel exitosamente`, 'success');
    } catch (e) {
        console.error('Error al exportar reporte de servicios:', e);
        mostrarToast('Error al exportar reporte a Excel', 'error');
    } finally {
        setTimeout(() => { _exportandoExcel = false; }, 1000);
    }
}

// Variable de control para evitar descargas múltiples simultáneas de PDF
let _exportandoPdf = false;

// Generador modular de PDFs profesionales con diseño corporativo y tablas centradas
async function generarPdfProfesional({ titulo, subtitulo, nombreArchivo, cabeceras, filas, columnaTotalIndex = 0 }) {
    if (typeof window.jspdf === 'undefined' || typeof window.jspdf.jsPDF === 'undefined') {
        throw new Error('La librería jsPDF no está disponible. Verifica tu conexión a internet.');
    }

    const { jsPDF } = window.jspdf;
    // Orientación horizontal para visualización óptima de tablas de transacciones
    const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'pt',
        format: 'a4'
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    // 1. Banner superior corporativo
    doc.setFillColor(10, 61, 107); // Azul marino #0A3D6B
    doc.rect(0, 0, pageWidth, 56, 'F');

    // Título principal centrado
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(255, 255, 255);
    doc.text(titulo, pageWidth / 2, 27, { align: 'center' });

    // Subtítulo con metadata centrado
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(215, 230, 250);
    doc.text(subtitulo, pageWidth / 2, 44, { align: 'center' });

    // 2. Mapeo de datos con formato monetario y valores limpios
    const bodyFilas = filas.map(fila => fila.map((val, idx) => {
        if ((idx === 2 || idx === columnaTotalIndex - 1) && typeof val === 'number') {
            return `S/ ${val.toFixed(2)}`;
        }
        return String(val ?? '—');
    }));

    // Fila resumen total al pie de tabla si aplica (solo si no viene ya incluida en filas)
    const yaTieneFilaTotal = filas.some(f => f && f[0] === 'TOTAL');
    let footFilas = [];
    if (columnaTotalIndex > 0 && filas.length > 0 && !yaTieneFilaTotal) {
        const sumaTotal = filas.reduce((acc, f) => acc + (Number(f[columnaTotalIndex - 1]) || 0), 0);
        const footFila = cabeceras.map((_, i) => {
            if (i === columnaTotalIndex - 2) return 'TOTAL:';
            if (i === columnaTotalIndex - 1) return `S/ ${sumaTotal.toFixed(2)}`;
            return '';
        });
        footFilas = [footFila];
    }

    // 3. Renderizado de tabla con AutoTable (todos los campos centrados)
    doc.autoTable({
        head: [cabeceras],
        body: bodyFilas,
        foot: footFilas.length > 0 ? footFilas : undefined,
        startY: 68,
        margin: { top: 68, left: 32, right: 32, bottom: 34 },
        theme: 'grid',
        didParseCell: (data) => {
            if (data.section === 'body' && data.row.raw && data.row.raw[0] === 'TOTAL') {
                data.cell.styles.fontStyle = 'bold';
                data.cell.styles.fillColor = [232, 241, 255];
                data.cell.styles.textColor = [10, 61, 107];
            }
        },
        styles: {
            font: 'helvetica',
            fontSize: 8,
            halign: 'center', // Todos los campos centrados
            valign: 'middle',
            cellPadding: 5.5,
            lineColor: [226, 232, 240],
            lineWidth: 0.6
        },
        headStyles: {
            fillColor: [10, 61, 107], // Azul corporativo
            textColor: [255, 255, 255],
            fontStyle: 'bold',
            fontSize: 8.5,
            halign: 'center',
            cellPadding: 6.5
        },
        alternateRowStyles: {
            fillColor: [248, 250, 252]
        },
        footStyles: {
            fillColor: [232, 241, 255],
            textColor: [10, 61, 107],
            fontStyle: 'bold',
            fontSize: 8.5,
            halign: 'center',
            cellPadding: 6
        },
        didDrawPage: (data) => {
            const totalPaginas = doc.internal.getNumberOfPages();
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.5);
            doc.setTextColor(100, 116, 139);
            doc.text('RICAR AUTOBOUTIQUE S.A.C. — Reporte Oficial de Gestión', 32, pageHeight - 14, { align: 'left' });
            doc.text(`Página ${data.pageNumber} de ${totalPaginas}`, pageWidth - 32, pageHeight - 14, { align: 'right' });
        }
    });

    doc.save(nombreArchivo);
    return true;
}

// Exporta las ventas filtradas a PDF analizando la pestaña actualmente seleccionada (Productos o Servicios)
async function exportarVentasPdf() {
    if (_exportandoPdf) return;
    _exportandoPdf = true;

    try {
        const btnServicios = document.getElementById('btnTabVentasServicios');
        const esServicios = btnServicios?.classList.contains('active') || _tipoVentasActivo === 'servicios';
        const ahora = new Date().toLocaleString('es-PE');
        const fechaISO = new Date().toISOString().slice(0, 10);

        if (esServicios) {
            if (!_citasFiltradas || _citasFiltradas.length === 0) {
                mostrarToast('No hay ventas por servicio registradas para exportar a PDF', 'error');
                return;
            }
            const cabeceras = ['# SERVICIO', 'CLIENTE', 'SERVICIO', 'FECHA Y HORA', 'TOTAL', 'ESTADO', 'MÉTODO DE PAGO'];
            const filas = _citasFiltradas.map(c => {
                const { monto, metodoPago } = obtenerDatosPagoCita(c);
                return [
                    `#S-${String(c.id).padStart(3, '0')}`,
                    `${c.usuario?.nombres || ''} ${c.usuario?.apellidos || ''}`.trim() || '—',
                    c.servicio?.nombre || '—',
                    `${c.fecha || ''} ${c.hora || ''}`.trim() || '—',
                    monto,
                    c.estado || '—',
                    metodoPago
                ];
            });
            await generarPdfProfesional({
                titulo: 'RICAR AUTOBOUTIQUE — REGISTRO DE VENTAS POR SERVICIO',
                subtitulo: `Generado el ${ahora} | Total transacciones: ${filas.length} | Panel de Gerente`,
                nombreArchivo: `ventas_servicios_${fechaISO}.pdf`,
                cabeceras,
                filas,
                columnaTotalIndex: 5
            });
            mostrarToast('Reporte de ventas por servicio exportado en PDF exitosamente', 'success');
        } else {
            if (!_comprasFiltradas || _comprasFiltradas.length === 0) {
                mostrarToast('No hay ventas de productos registradas para exportar a PDF', 'error');
                return;
            }
            const cabeceras = ['# VENTA', 'CLIENTE', 'PRODUCTOS ADQUIRIDOS', 'FECHA Y HORA', 'TOTAL', 'ESTADO', 'MÉTODO DE PAGO'];
            const filas = _comprasFiltradas.map(c => [
                `#V-${String(c.id).padStart(3, '0')}`,
                `${c.usuario?.nombres || ''} ${c.usuario?.apellidos || ''}`.trim() || '—',
                (c.detalles || []).map(d => `${d.producto?.nombre || 'Prod.'} x${d.cantidad}`).join(', ') || '—',
                `${c.fecha || ''} ${c.hora || ''}`.trim() || '—',
                Number(c.total || 0),
                c.estado || '—',
                c.metodoPago || 'No especificado'
            ]);
            await generarPdfProfesional({
                titulo: 'RICAR AUTOBOUTIQUE — REGISTRO DE VENTAS DE PRODUCTOS',
                subtitulo: `Generado el ${ahora} | Total transacciones: ${filas.length} | Panel de Gerente`,
                nombreArchivo: `ventas_productos_${fechaISO}.pdf`,
                cabeceras,
                filas,
                columnaTotalIndex: 5
            });
            mostrarToast('Reporte de ventas de productos exportado en PDF exitosamente', 'success');
        }
    } catch (e) {
        console.error('Error al exportar ventas a PDF:', e);
        mostrarToast('Error al generar el documento PDF', 'error');
    } finally {
        setTimeout(() => { _exportandoPdf = false; }, 1000);
    }
}

// Exporta reportes por servicio a PDF usando formato corporativo completo y reconociendo el mes actual seleccionado
async function exportarServiciosPdf() {
    if (_exportandoPdf) return;
    _exportandoPdf = true;

    try {
        const datosMes = obtenerDatosServiciosMes(_mesReporteServicios, _anioReporteServicios);
        const nombreMes = MESES_NOMBRES[_mesReporteServicios];

        if (datosMes.servicios.length === 0) {
            mostrarToast('No hay ventas por servicio registradas en este mes para exportar a PDF', 'error');
            return;
        }

        const ahora = new Date().toLocaleString('es-PE');
        const cabeceras = ['SERVICIO', 'CITAS ATENDIDAS', 'INGRESOS', '% DEL TOTAL', 'TENDENCIA'];
        const filas = datosMes.servicios.map(s => [
            s.nombre,
            s.citas,
            Number(s.ingresos || 0),
            `${s.pct}%`,
            s.tendencia
        ]);

        filas.push([
            'TOTAL',
            datosMes.totalCitas,
            Number(datosMes.totalIngresos || 0),
            `${datosMes.promedioPct}%`,
            `${datosMes.maxTendencia} este período`
        ]);

        await generarPdfProfesional({
            titulo: 'RICAR AUTOBOUTIQUE — REPORTE DE VENTAS POR SERVICIO',
            subtitulo: `Período: ${nombreMes} ${_anioReporteServicios} | Generado el ${ahora} | Servicios evaluados: ${datosMes.servicios.length} | Panel de Gerente`,
            nombreArchivo: `reporte_ventas_servicio_${nombreMes.toLowerCase()}_${_anioReporteServicios}.pdf`,
            cabeceras,
            filas,
            columnaTotalIndex: 3
        });
        mostrarToast(`Reporte de ventas por servicio de ${nombreMes} exportado en PDF exitosamente`, 'success');
    } catch (e) {
        console.error('Error al exportar reporte de servicios a PDF:', e);
        mostrarToast('Error al generar el documento PDF', 'error');
    } finally {
        setTimeout(() => { _exportandoPdf = false; }, 1000);
    }
}

// Obtiene el agrupado de ventas por servicio para un mes y año específicos
function obtenerDatosServiciosMes(mes, anio) {
    const porServicio = {};
    const citasCompletadas = _citas.filter(c => {
        if ((c.estado !== 'Completada' && c.estado !== 'Atendida') || !c.servicio?.precioBase || !c.fecha) return false;
        const a = parseInt((c.fecha || '').substring(0, 4));
        const m = parseInt((c.fecha || '').substring(5, 7)) - 1;
        return a === anio && m === mes;
    });

    citasCompletadas.forEach(c => {
        const nombre = c.servicio?.nombre || 'Sin nombre';
        const precio = Number(c.servicio.precioBase || 0);
        if (!porServicio[nombre]) {
            porServicio[nombre] = { citas: 0, ingresos: 0 };
        }
        porServicio[nombre].citas++;
        porServicio[nombre].ingresos += precio;
    });

    const serviciosOrdenados = Object.entries(porServicio).sort((a, b) => b[1].citas - a[1].citas);
    const totalCitas = serviciosOrdenados.reduce((acc, [, d]) => acc + d.citas, 0);
    const totalIngresos = serviciosOrdenados.reduce((acc, [, d]) => acc + d.ingresos, 0);
    const maxTendencia = serviciosOrdenados.length > 0 ? Math.max(...serviciosOrdenados.map(([, d]) => d.citas)) : 0;

    const serviciosConPct = serviciosOrdenados.map(([nombre, d]) => {
        const pct = totalIngresos > 0 ? Math.round((d.ingresos / totalIngresos) * 100) : 0;
        return {
            nombre,
            citas: d.citas,
            ingresos: d.ingresos,
            pct,
            tendencia: `${d.citas} este período`
        };
    });

    const sumaPcts = serviciosConPct.reduce((acc, s) => acc + s.pct, 0);
    const promedioPct = serviciosConPct.length > 0 ? Math.round(sumaPcts / serviciosConPct.length) : 0;

    return {
        servicios: serviciosConPct,
        totalCitas,
        totalIngresos,
        promedioPct,
        maxTendencia
    };
}

// Navega mes a mes en la tabla de Ventas por Servicio
function cambiarMesReporteServicios(delta) {
    _mesReporteServicios += delta;
    if (_mesReporteServicios < 0) {
        _mesReporteServicios = 11;
        _anioReporteServicios--;
    } else if (_mesReporteServicios > 11) {
        _mesReporteServicios = 0;
        _anioReporteServicios++;
    }
    renderReportes();
}

// Calcula y renderiza reportes/resúmenes por servicio y métricas
function renderReportes() {
    const metricasSemana = calcularMetricasPeriodo(fechaEstaSemana);
    const metricasMes = calcularMetricasPeriodo(fechaEsteMes);
    const metricasAnio = calcularMetricasPeriodo(fechaEsteAnio);

    const cards = document.querySelectorAll('#sec-reportes .admin-card-body');
    if (cards[0]) {
        const valores = cards[0].querySelectorAll('.fw-bold');
        if (valores[0]) valores[0].textContent = `S/ ${metricasSemana.ventas.toFixed(0)}`;
        if (valores[1]) valores[1].textContent = metricasSemana.citasAtendidas;
        if (valores[2]) valores[2].textContent = `${metricasSemana.productosVendidos} uds.`;
        if (valores[3]) valores[3].textContent = metricasSemana.nuevosClientes;
    }
    if (cards[1]) {
        const valores = cards[1].querySelectorAll('.fw-bold');
        if (valores[0]) valores[0].textContent = `S/ ${metricasMes.ventas.toFixed(0)}`;
        if (valores[1]) valores[1].textContent = metricasMes.citasAtendidas;
        if (valores[2]) valores[2].textContent = `${metricasMes.productosVendidos} uds.`;
        if (valores[3]) valores[3].textContent = metricasMes.nuevosClientes;
    }
    if (cards[2]) {
        const valores = cards[2].querySelectorAll('.fw-bold');
        if (valores[0]) valores[0].textContent = `S/ ${metricasAnio.ventas.toFixed(0)}`;
        if (valores[1]) valores[1].textContent = metricasAnio.citasAtendidas;
        if (valores[2]) valores[2].textContent = `${metricasAnio.productosVendidos} uds.`;
        if (valores[3]) valores[3].textContent = metricasAnio.nuevosClientes;
    }

    const nombreMes = MESES_NOMBRES[_mesReporteServicios];
    const lblTitulo = document.getElementById('lblTituloVentasServicio');
    if (lblTitulo) {
        lblTitulo.textContent = `Ventas por Servicio en ${nombreMes} del ${_anioReporteServicios}`;
    }

    const tbodyServ = document.querySelector('#sec-reportes tbody');
    if (!tbodyServ) return;

    const datosMes = obtenerDatosServiciosMes(_mesReporteServicios, _anioReporteServicios);
    if (datosMes.servicios.length === 0) {
        tbodyServ.innerHTML = `<tr><td colspan="5" class="text-center text-muted py-4 align-middle">No hay ventas por servicio registradas en ${nombreMes} del ${_anioReporteServicios}.</td></tr>`;
        return;
    }

    const filasHtml = datosMes.servicios.map(s => `
        <tr>
            <td class="fw-semibold text-center align-middle" style="padding-left: 1.25rem; white-space: normal; line-height: 1.35;">${s.nombre}</td>
            <td class="text-center align-middle">${s.citas}</td>
            <td class="text-center align-middle"><span class="monto-tabla">S/ ${s.ingresos.toFixed(2)}</span></td>
            <td class="text-center align-middle">${s.pct}%</td>
            <td class="text-center align-middle" style="padding-right: 1.25rem;"><span class="text-muted">${s.tendencia}</span></td>
        </tr>`).join('');

    const filaTotalHtml = `
        <tr class="table-total-row" style="background-color: #f1f5f9;">
            <td class="fw-bold text-center align-middle" style="padding-left: 1.25rem; border-top: 2px solid #56aee8 !important; color: #0a3d6b !important;">TOTAL</td>
            <td class="fw-bold text-center align-middle" style="border-top: 2px solid #56aee8 !important; color: #0a3d6b !important;">${datosMes.totalCitas}</td>
            <td class="fw-bold text-center align-middle" style="border-top: 2px solid #56aee8 !important; color: #0a3d6b !important;"><span class="monto-tabla" style="color: #0a3d6b !important; font-weight: 700;">S/ ${datosMes.totalIngresos.toFixed(2)}</span></td>
            <td class="fw-bold text-center align-middle" style="border-top: 2px solid #56aee8 !important; color: #0a3d6b !important;">${datosMes.promedioPct}%</td>
            <td class="fw-bold text-center align-middle" style="padding-right: 1.25rem; border-top: 2px solid #56aee8 !important; color: #0a3d6b !important;">${datosMes.maxTendencia} este período</td>
        </tr>`;

    tbodyServ.innerHTML = filasHtml + filaTotalHtml;
}

// Cambia el año del gráfico de ventas mensuales
function cambiarAnioVentas(delta) {
    _anioVentas += delta;
    renderCharts();
}

// Construye y actualiza gráficos (ventas por mes con escala incremental, distribución por categoría)
function renderCharts() {
    const lblAnio = document.getElementById('lblAnioVentas');
    if (lblAnio) lblAnio.textContent = _anioVentas;

    const ctxVentas = document.getElementById('chartVentas');
    if (ctxVentas) {
        const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
        const ventasPorMes = Array(12).fill(0);
        _compras.forEach(c => {
            if (!compraGeneraIngresos(c) || !c.fecha) return;
            const anio = parseInt((c.fecha || '').substring(0, 4));
            if (anio !== _anioVentas) return;
            const mes = parseInt((c.fecha || '').substring(5, 7)) - 1;
            if (mes >= 0 && mes < 12) {
                ventasPorMes[mes] += (c.total || 0);
            }
        });
        _citas.filter(c => c.estado === 'Completada' && c.servicio?.precioBase).forEach(c => {
            if (!c.fecha) return;
            const anio = parseInt((c.fecha || '').substring(0, 4));
            if (anio !== _anioVentas) return;
            const mes = parseInt((c.fecha || '').substring(5, 7)) - 1;
            if (mes >= 0 && mes < 12) {
                ventasPorMes[mes] += c.servicio.precioBase;
            }
        });

        // Escala del eje Y: por defecto 0 - 1000 con pasos de 100 (10 pasos exactos); si supera 1000, tope al siguiente múltiplo de 1000 con 10 divisiones
        const maxVenta = Math.max(...ventasPorMes, 0);
        let maxEscala = 1000;
        if (maxVenta > 1000) {
            maxEscala = Math.ceil(maxVenta / 1000) * 1000;
        }
        const stepEscala = Math.round(maxEscala / 10);

        const mesesCompletos = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
        if (window._chartVentas) window._chartVentas.destroy();
        window._chartVentas = new Chart(ctxVentas, {
            type: 'bar',
            data: {
                labels: meses,
                datasets: [{
                    label: 'Ventas (S/)',
                    data: ventasPorMes,
                    backgroundColor: '#56aee8',
                    hoverBackgroundColor: '#0a3d6b',
                    borderColor: '#56aee8',
                    hoverBorderColor: '#0a3d6b',
                    borderWidth: 1,
                    borderRadius: 6
                }]
            },
            plugins: [{
                id: 'ventas-right-boundary',
                afterDraw(chart) {
                    const { ctx, chartArea } = chart;
                    const xScale = chart.scales.x;
                    if (!chartArea || !xScale) return;
                    const x = Math.round(chartArea.right) - 0.5;
                    const tickLength = xScale.options.grid.tickLength;
                    ctx.save();
                    ctx.beginPath();
                    ctx.strokeStyle = 'rgba(0, 0, 0, 0.1)';
                    ctx.lineWidth = 1;
                    ctx.moveTo(x, chartArea.top);
                    ctx.lineTo(x, chartArea.bottom + tickLength);
                    ctx.stroke();
                    ctx.restore();
                }
            }],
            options: {
                responsive: true,
                maintainAspectRatio: false,
                layout: { padding: { left: 12 } },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        enabled: false,
                        external({ chart, tooltip }) {
                            const tooltipEl = document.getElementById('tooltipVentas');
                            if (!tooltipEl) return;
                            const punto = tooltip.dataPoints?.[0];
                            if (tooltip.opacity === 0 || !punto) {
                                tooltipEl.classList.remove('is-visible');
                                tooltipEl.setAttribute('aria-hidden', 'true');
                                return;
                            }
                            const dataset = chart.data.datasets[punto.datasetIndex];
                            const color = Array.isArray(dataset.hoverBackgroundColor)
                                ? dataset.hoverBackgroundColor[punto.dataIndex]
                                : dataset.hoverBackgroundColor;
                            tooltipEl.querySelector('.tooltip-categoria-color').style.backgroundColor = color;
                            tooltipEl.querySelector('.tooltip-ventas-titulo').textContent = mesesCompletos[punto.dataIndex];
                            tooltipEl.querySelector('.tooltip-categoria-text').textContent =
                                `Ventas (S/): ${punto.parsed.y.toFixed(0)}`;

                            const contenedor = chart.canvas.parentElement;
                            const leftAtCursor = chart.canvas.offsetLeft + tooltip.caretX + 8;
                            const topAtCursor = chart.canvas.offsetTop + tooltip.caretY + 8;
                            const maxLeft = Math.max(4, contenedor.clientWidth - tooltipEl.offsetWidth - 4);
                            const maxTop = Math.max(4, contenedor.clientHeight - tooltipEl.offsetHeight - 4);
                            const left = leftAtCursor > maxLeft
                                ? chart.canvas.offsetLeft + tooltip.caretX - tooltipEl.offsetWidth - 8
                                : leftAtCursor;
                            const top = topAtCursor > maxTop
                                ? chart.canvas.offsetTop + tooltip.caretY - tooltipEl.offsetHeight - 8
                                : topAtCursor;
                            tooltipEl.style.left = `${Math.max(4, Math.min(left, maxLeft))}px`;
                            tooltipEl.style.top = `${Math.max(4, Math.min(top, maxTop))}px`;
                            tooltipEl.classList.add('is-visible');
                            tooltipEl.setAttribute('aria-hidden', 'false');
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { tickLength: 8 }
                    },
                    y: {
                        beginAtZero: true,
                        min: 0,
                        max: maxEscala,
                        border: { display: false },
                        grid: { drawBorder: false },
                        ticks: {
                            stepSize: stepEscala,
                            crossAlign: 'far',
                            callback: v => `S/ ${v}`
                        }
                    }
                }
            }
        });

        // Asegura que el gráfico tome el 100% de ancho de inmediato tras la carga inicial
        requestAnimationFrame(() => {
            window._chartVentas?.resize();
        });
        setTimeout(() => {
            window._chartVentas?.resize();
        }, 120);
    }
    const ctxCat = document.getElementById('chartCategorias');
    const legendCatEl = document.getElementById('legendCategorias');
    if (ctxCat) {
        const porCat = {};
        const esGraficoServicios = _tipoCategoriaGrafico === 'servicios';
        const elementos = esGraficoServicios ? _servicios : _productos;
        elementos.forEach(elemento => {
            const cat = (elemento.categoria && elemento.categoria.nombre)
                ? elemento.categoria.nombre
                : (typeof elemento.categoria === 'string' && elemento.categoria.trim())
                    ? elemento.categoria.trim()
                    : 'Sin categoría';
            if (String(cat).trim().toLocaleLowerCase('es') === 'personalizado') return;
            porCat[cat] = (porCat[cat] || 0) + 1;
        });
        const labels = Object.keys(porCat);
        const data = Object.values(porCat);
        const paletaColores = [
            '#56aee8', '#1565c0', '#0a3d6b', '#4caf50',
            '#ff9800', '#e53935', '#9c27b0', '#00bcd4',
            '#3f51b5', '#009688', '#8bc34a', '#ffc107',
            '#ff5722', '#795548', '#607d8b', '#e91e63'
        ];
        const colores = labels.map((_, i) => paletaColores[i % paletaColores.length]);

        if (window._chartCat) window._chartCat.destroy();

        if (labels.length === 0) {
            if (legendCatEl) {
                legendCatEl.className = 'mt-3 pt-3 border-top';
                legendCatEl.textContent = `No hay ${esGraficoServicios ? 'servicios' : 'productos'} ni categorías registradas`;
                legendCatEl.classList.add('text-muted', 'small', 'text-center', 'mb-0', 'py-3');
            }
        } else {
            window._chartCat = new Chart(ctxCat, {
                type: 'doughnut',
                data: {
                    labels,
                    datasets: [{
                        data,
                        backgroundColor: colores,
                        borderWidth: 2,
                        borderColor: '#fff'
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            display: false
                        },
                        tooltip: {
                            enabled: false,
                            external({ chart, tooltip }) {
                                const tooltipEl = document.getElementById('tooltipCategorias');
                                if (!tooltipEl) return;
                                const punto = tooltip.dataPoints?.[0];
                                if (tooltip.opacity === 0 || !punto) {
                                    tooltipEl.classList.remove('is-visible');
                                    tooltipEl.setAttribute('aria-hidden', 'true');
                                    return;
                                }
                                tooltipEl.querySelector('.tooltip-categoria-color').style.backgroundColor = colores[punto.dataIndex];
                                tooltipEl.querySelector('.tooltip-categoria-text').textContent =
                                    `${labels[punto.dataIndex]}: ${data[punto.dataIndex]} ${esGraficoServicios ? 'serv.' : 'prod.'}`;
                                const contenedor = chart.canvas.parentElement;
                                const leftAtCursor = chart.canvas.offsetLeft + tooltip.caretX + 8;
                                const topAtCursor = chart.canvas.offsetTop + tooltip.caretY + 8;
                                const maxLeft = Math.max(4, contenedor.clientWidth - tooltipEl.offsetWidth - 4);
                                const maxTop = Math.max(4, contenedor.clientHeight - tooltipEl.offsetHeight - 4);
                                const left = leftAtCursor > maxLeft
                                    ? chart.canvas.offsetLeft + tooltip.caretX - tooltipEl.offsetWidth - 8
                                    : leftAtCursor;
                                const top = topAtCursor > maxTop
                                    ? chart.canvas.offsetTop + tooltip.caretY - tooltipEl.offsetHeight - 8
                                    : topAtCursor;
                                tooltipEl.style.left = `${Math.max(4, Math.min(left, maxLeft))}px`;
                                tooltipEl.style.top = `${Math.max(4, Math.min(top, maxTop))}px`;
                                tooltipEl.classList.add('is-visible');
                                tooltipEl.setAttribute('aria-hidden', 'false');
                            }
                        }
                    },
                    cutout: '62%'
                }
            });

            if (legendCatEl) {
                const totalCategorias = labels.length;
                const filasPorColumna = Math.max(1, Math.ceil(totalCategorias / 2));
                legendCatEl.style.setProperty('--legend-rows', filasPorColumna);
                legendCatEl.className = 'legend-cat-grid mt-3 pt-3 border-top';
                legendCatEl.replaceChildren();
                labels.forEach((label, idx) => {
                    const item = document.createElement('div');
                    item.className = 'legend-cat-item';
                    item.dataset.index = String(idx);
                    item.title = `${label} (${data[idx]} ${esGraficoServicios ? 'servicios' : 'productos'})`;

                    const color = document.createElement('span');
                    color.className = 'legend-cat-color';
                    color.style.backgroundColor = colores[idx];
                    const text = document.createElement('span');
                    text.className = 'legend-cat-text';
                    text.textContent = label;
                    item.append(color, text);
                    legendCatEl.appendChild(item);
                });

                legendCatEl.querySelectorAll('.legend-cat-item').forEach(item => {
                    item.addEventListener('click', () => {
                        const idx = parseInt(item.getAttribute('data-index'), 10);
                        if (!window._chartCat || isNaN(idx)) return;
                        const isVisible = window._chartCat.getDataVisibility(idx);
                        window._chartCat.toggleDataVisibility(idx);
                        window._chartCat.update();
                        item.classList.toggle('legend-cat-inactive', isVisible);
                    });
                });
            }
        }
    }
    document.getElementById('estadoCargaVentasChart')?.classList.add('d-none');
    document.getElementById('estadoCargaCategoriasChart')?.classList.add('d-none');
}

function cambiarTipoGraficoCategorias(tipo) {
    if (tipo !== 'productos' && tipo !== 'servicios') return;
    _tipoCategoriaGrafico = tipo;
    const btnProductos = document.getElementById('btnCategoriasProductos');
    const btnServicios = document.getElementById('btnCategoriasServicios');
    [btnProductos, btnServicios].forEach((boton, index) => {
        if (!boton) return;
        const activo = (index === 0 ? tipo === 'productos' : tipo === 'servicios');
        boton.classList.toggle('active', activo);
        boton.setAttribute('aria-pressed', String(activo));
    });
    renderCharts();
}

// Abre modal para editar los datos del gerente
function abrirModalEditarDatos() {
    const sesion = obtenerSesion();
    if (!sesion) return;
    document.getElementById('editNombres').value = sesion.nombres || '';
    document.getElementById('editApellidos').value = sesion.apellidos || '';
    document.getElementById('editTelefono').value = sesion.telefono || '';
    document.getElementById('editCiudad').value = sesion.ciudad || '';
    document.getElementById('editDatosError')?.classList.add('d-none');
    limpiarErroresCamposPerfil();
    new bootstrap.Modal(document.getElementById('modalEditarDatos')).show();
}

// Guarda los cambios de datos personales del gerente al backend
async function guardarEdicionDatos() {
    const sesion = obtenerSesion();
    if (!sesion) return;
    const nombres = document.getElementById('editNombres').value.trim();
    const apellidos = document.getElementById('editApellidos').value.trim();
    const telefono = document.getElementById('editTelefono').value.trim();
    const ciudad = document.getElementById('editCiudad').value.trim();
    const errorEl = document.getElementById('editDatosError');
    errorEl?.classList.add('d-none');
    limpiarErroresCamposPerfil();
    const errores = {};
    if (nombres.length < 2 || nombres.length > 50) errores.nombres = 'Usa entre 2 y 50 caracteres.';
    if (apellidos.length < 2 || apellidos.length > 50) errores.apellidos = 'Usa entre 2 y 50 caracteres.';
    if (!/^9(?!87654321)[0-9]{8}$/.test(telefono)) errores.telefono = 'Ingresa 9 dígitos y comienza con 9.';
    if (ciudad.length > 50) errores.ciudad = 'La ciudad no puede superar los 50 caracteres.';
    if (Object.keys(errores).length) {
        mostrarErroresCamposPerfil(errores);
        return;
    }
    try {
        const resp = await fetch(`/api/usuarios/${sesion.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombres, apellidos, telefono, ciudad }) });
        if (!resp.ok) {
            const data = resp.headers.get('content-type')?.includes('application/json') ? await resp.json() : {};
            if (data.fieldErrors) {
                mostrarErroresCamposPerfil(data.fieldErrors);
            } else if (errorEl) {
                errorEl.textContent = data.error || 'Error al guardar los cambios.';
                errorEl.classList.remove('d-none');
            }
            return;
        }
        sesion.nombres = nombres;
        sesion.apellidos = apellidos;
        sesion.telefono = telefono;
        sesion.ciudad = ciudad;
        guardarSesion(sesion);
        const menu = document.getElementById('gerenteNombreMenu');
        const breadcrumb = document.getElementById('topbarBreadcrumb');
        const nombreCompleto = `${nombres} ${apellidos}`.trim();
        if (menu) menu.textContent = nombreCompleto;
        if (breadcrumb) breadcrumb.textContent = `Gerente ${nombreCompleto}`;
        bootstrap.Modal.getInstance(document.getElementById('modalEditarDatos'))?.hide();
        mostrarToast('Datos actualizados correctamente', 'success');
    } catch (e) {
        if (errorEl) {
            errorEl.textContent = 'Error de conexión. Inténtalo nuevamente.';
            errorEl.classList.remove('d-none');
        }
    }
}

// Muestra toasts usando el template existente en la página
function mostrarToast(mensaje, tipo = 'success') {
    const toast = document.getElementById('toastExito');
    const toastMsg = document.getElementById('toastMensaje');
    const toastIcon = document.getElementById('toastIcono');
    if (!toast) return;
    const esExito = tipo === 'success' || tipo === 'info';
    toast.setAttribute('role', esExito ? 'status' : 'alert');
    toast.setAttribute('aria-live', esExito ? 'polite' : 'assertive');
    toast.className = `toast align-items-center border-0 ${esExito ? 'text-bg-success' : 'text-bg-danger'}`;
    if (toastIcon) {
        toastIcon.className = esExito ? 'bi bi-check-circle-fill me-2 fs-5' : 'bi bi-exclamation-triangle-fill me-2 fs-5';
    }
    if (toastMsg) toastMsg.textContent = mensaje;
    new bootstrap.Toast(toast, { delay: 3500 }).show();
}

// Inicializa el estado de la campana desde localStorage si fue silenciada previamente
function inicializarEstadoCampana() {
    const btn = document.getElementById('btnCampana');
    const icono = document.getElementById('iconoCampana');
    const badge = document.getElementById('badgeCampanaNotif');
    if (!btn || !icono) return;

    let silenciada = false;
    try {
        silenciada = localStorage.getItem('notificacionesSilenciadas') === 'true';
    } catch (e) {}

    if (silenciada) {
        btn.classList.add('bell-muted');
        icono.className = 'bi bi-bell-slash';
        actualizarTooltipCampana(btn, 'Notificaciones silenciadas');
        if (badge) badge.classList.add('d-none');
    } else {
        btn.classList.remove('bell-muted');
        icono.className = 'bi bi-bell';
        actualizarTooltipCampana(btn, 'Notificaciones activas');
        if (badge) {
            const count = parseInt(badge.getAttribute('data-count') || '0', 10);
            if (count > 0) badge.classList.remove('d-none');
        }
    }
}

// Alterna el estado de la campana entre activa (bi-bell) y silenciada (bi-bell-slash)
function toggleCampana() {
    const btn = document.getElementById('btnCampana');
    const icono = document.getElementById('iconoCampana');
    if (!btn || !icono) return;
    const silenciada = btn.classList.toggle('bell-muted');
    icono.className = silenciada ? 'bi bi-bell-slash' : 'bi bi-bell';
    actualizarTooltipCampana(btn, silenciada ? 'Notificaciones silenciadas' : 'Notificaciones activas');
    try {
        localStorage.setItem('notificacionesSilenciadas', silenciada ? 'true' : 'false');
    } catch (e) {}

    btn.classList.add('just-clicked');
    btn.addEventListener('mouseleave', () => {
        btn.classList.remove('just-clicked');
    }, { once: true });

    btn.blur();
    const badge = document.getElementById('badgeCampanaNotif');
    if (badge) {
        if (silenciada) {
            badge.classList.add('d-none');
        } else {
            const count = parseInt(badge.getAttribute('data-count') || '0', 10);
            if (count > 0) badge.classList.remove('d-none');
        }
    }
}

function actualizarTooltipCampana(btn, texto) {
    btn.title = texto;
    btn.setAttribute('aria-label', texto);
}

// Conteo de notificaciones de consultas de clientes pendientes (para rol gerente)
async function actualizarConteoNotificacionesGerente() {
    try {
        const resp = await fetch('/api/mensajes/sin-responder/count');
        if (!resp.ok) return;
        const data = await resp.json();
        const count = data.count || 0;
        const badge = document.getElementById('badgeCampanaNotif');
        const btn = document.getElementById('btnCampana');
        if (!badge) return;
        badge.setAttribute('data-count', count);
        badge.textContent = count > 99 ? '+99' : (count > 0 ? String(count) : '0');
        const silenciada = (btn && btn.classList.contains('bell-muted')) || (localStorage.getItem('notificacionesSilenciadas') === 'true');
        if (count > 0 && !silenciada) {
            badge.classList.remove('d-none');
        } else {
            badge.classList.add('d-none');
        }
    } catch (e) {
        // Silencioso
    }
}

// ========================================================
// GESTIÓN DE USUARIOS Y PRIVILEGIOS (AUTORIDAD SUPREMA)
// ========================================================

let _rolFiltroUsuariosActivo = 'cliente';
let _usuarioSeleccionadoPrivilegios = null;

// Extrae de forma limpia y sin duplicados los nombres de roles de un usuario
function normalizarRolesUsuario(u) {
    if (!u) return ['cliente'];
    const resultado = [];
    const procesarRol = (val) => {
        if (!val) return;
        const str = (typeof val === 'object' && val !== null ? (val.nombre || '') : String(val)).toLowerCase().trim();
        if (str && !resultado.includes(str)) {
            resultado.push(str);
        }
    };
    if (Array.isArray(u.roles)) u.roles.forEach(procesarRol);
    if (Array.isArray(u.nombresRoles)) u.nombresRoles.forEach(procesarRol);
    if (u.rol) procesarRol(u.rol);
    return resultado.length > 0 ? resultado : ['cliente'];
}

// Determina el rol más alto en base a la jerarquía: cliente < administrador < gerente
function obtenerRolMasAlto(u) {
    if (!u) return 'cliente';
    const roles = normalizarRolesUsuario(u);
    if (roles.includes('gerente')) return 'gerente';
    if (roles.includes('administrador') || roles.includes('admin')) return 'administrador';
    return 'cliente';
}

// Filtra la lista de usuarios por rol según la jerarquía establecida
function filtrarUsuariosPorRol(rol) {
    _rolFiltroUsuariosActivo = rol;
    document.querySelectorAll('.btn-filtro-rol').forEach(b => b.classList.remove('active'));
    if (rol === 'cliente') document.getElementById('btnFiltroClientes')?.classList.add('active');
    if (rol === 'administrador') document.getElementById('btnFiltroAdmins')?.classList.add('active');
    if (rol === 'gerente') document.getElementById('btnFiltroGerentes')?.classList.add('active');
    renderUsuariosGestion();
}

// Búsqueda en tiempo real dentro de la tabla
function filtrarUsuariosTabla() {
    renderUsuariosGestion();
}

// Renderiza la tabla de usuarios en la sección Gestión - Usuarios
function renderUsuariosGestion() {
    const tbody = document.getElementById('tbodyUsuariosGestion');
    if (!tbody) return;

    const textoBuscar = (document.getElementById('buscarUsuarioGestion')?.value || '').toLowerCase().trim();

    // Filtra la lista según el botón de rol seleccionado y la búsqueda
    const filtrados = _usuarios.filter(u => {
        const masAlto = obtenerRolMasAlto(u);
        if (masAlto !== _rolFiltroUsuariosActivo) return false;
        if (textoBuscar) {
            const nom = `${u.nombres || ''} ${u.apellidos || ''}`.toLowerCase();
            const em = (u.email || '').toLowerCase();
            const tel = (u.telefono || '').toLowerCase();
            return nom.includes(textoBuscar) || em.includes(textoBuscar) || tel.includes(textoBuscar);
        }
        return true;
    });

    // Ordenamiento por estructura de datos: El último usuario registrado es el primero en la lista (ID descendente)
    filtrados.sort((a, b) => (b.id || 0) - (a.id || 0));

    const elMostrados = document.getElementById('conteoUsuariosMostrados');
    if (elMostrados) elMostrados.textContent = filtrados.length;

    // Actualiza la etiqueta singular/plural según el rol filtrado
    const elEtiqueta = document.getElementById('textoTipoUsuarioFiltro');
    if (elEtiqueta) {
        if (_rolFiltroUsuariosActivo === 'cliente') {
            elEtiqueta.textContent = filtrados.length === 1 ? 'cliente' : 'clientes';
        } else if (_rolFiltroUsuariosActivo === 'administrador') {
            elEtiqueta.textContent = filtrados.length === 1 ? 'administrador' : 'administradores';
        } else if (_rolFiltroUsuariosActivo === 'gerente') {
            elEtiqueta.textContent = filtrados.length === 1 ? 'gerente' : 'gerentes';
        } else {
            elEtiqueta.textContent = filtrados.length === 1 ? 'usuario' : 'usuarios';
        }
    }

    if (filtrados.length === 0) {
        const mensajeRol = _rolFiltroUsuariosActivo === 'cliente' ? 'clientes' : (_rolFiltroUsuariosActivo === 'administrador' ? 'administradores' : 'gerentes');
        tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted py-4">No se encontraron ${mensajeRol} en esta categoría.</td></tr>`;
        return;
    }

    tbody.innerHTML = filtrados.map(u => {
        const nombreCompleto = `${u.nombres || ''} ${u.apellidos || ''}`.trim();
        const iniciales = ((u.nombres?.[0] || 'U') + (u.apellidos?.[0] || '')).toUpperCase();
        const masAlto = obtenerRolMasAlto(u);
        const roles = normalizarRolesUsuario(u);
        const esSupremo = u.esGerenteSupremo === true || (u.email && u.email.toLowerCase() === 'cmjose21@gmail.com');

        // Orden de badges: Gerente, Admin, Cliente
        const ordenJerarquia = ['gerente', 'administrador', 'admin', 'cliente'];
        const rolesOrdenados = [...roles].sort((a, b) => {
            const idxA = ordenJerarquia.indexOf(a);
            const idxB = ordenJerarquia.indexOf(b);
            return (idxA !== -1 ? idxA : 99) - (idxB !== -1 ? idxB : 99);
        });

        // Badges de roles
        const badgesRoles = rolesOrdenados.map(r => {
            if (r === 'gerente') return '<span class="badge bg-primary-subtle text-primary border me-1"><i class="bi bi-person-badge me-1"></i>Gerente</span>';
            if (r === 'administrador' || r === 'admin') return '<span class="badge bg-info-subtle text-info-emphasis border me-1"><i class="bi bi-shield me-1"></i>Admin</span>';
            return '<span class="badge bg-secondary-subtle text-secondary border me-1"><i class="bi bi-person me-1"></i>Cliente</span>';
        }).join('');

        // Badge de rol principal
        let badgePrincipal = '<span class="badge bg-secondary-subtle text-secondary border">Cliente</span>';
        if (masAlto === 'gerente') badgePrincipal = '<span class="badge bg-primary text-white">Gerente</span>';
        else if (masAlto === 'administrador') badgePrincipal = '<span class="badge bg-info text-dark">Administrador</span>';

        // Badge de vigencia / privilegio
        let vigenciaHtml = '';
        if (esSupremo) {
            vigenciaHtml = '<span class="badge bg-warning text-dark border"><i class="bi bi-crown me-1"></i>Autoridad Suprema</span>';
        } else if (roles.length === 1 && roles.includes('cliente')) {
            vigenciaHtml = '<span class="badge bg-light text-secondary border">Cuenta estándar</span>';
        } else if (u.privilegioIndefinido === true || !u.fechaFinPrivilegio) {
            vigenciaHtml = '<span class="badge bg-success-subtle text-success border"><i class="bi bi-infinity me-1"></i>Indefinido</span>';
        } else {
            const expira = new Date(u.fechaFinPrivilegio);
            const vencido = !isNaN(expira.getTime()) && Date.now() > expira.getTime();
            if (vencido) {
                vigenciaHtml = '<span class="badge bg-danger-subtle text-danger border"><i class="bi bi-exclamation-triangle me-1"></i>Vencido (Revertido)</span>';
            } else {
                const fechaStr = expira.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
                vigenciaHtml = `<div><span class="badge bg-info-subtle text-primary border"><i class="bi bi-clock me-1"></i>Vence: ${fechaStr}</span></div><div class="small text-muted mt-1">${u.duracionPrivilegio || 'Temporal'}</div>`;
            }
        }

        // Acciones
        let accionesHtml = '';
        if (esSupremo) {
            accionesHtml = '<span class="text-muted small">Protegido</span>';
        } else {
            accionesHtml = `
                <button type="button" class="btn btn-gestionar-privilegios" onclick="abrirModalGestionPrivilegios(${u.id})" title="Configurar roles y vigencia de privilegios">
                    <i class="bi bi-sliders me-1" aria-hidden="true"></i>Privilegios
                </button>
            `;
            if (roles.length > 1 || !roles.includes('cliente')) {
                accionesHtml += `
                    <button type="button" class="btn btn-revocar-cliente ms-1" onclick="revocarPrivilegios(${u.id})" title="Revertir de inmediato a cliente" aria-label="Revertir privilegios de ${nombreCompleto} a cliente">
                        <i class="bi bi-arrow-counterclockwise" aria-hidden="true"></i>
                    </button>
                `;
            }
        }

        return `
            <tr>
                <td class="text-start" style="padding-left: 1.25rem;">
                    <div class="d-flex align-items-center">
                        <div class="admin-avatar me-2" style="width:36px; height:36px; font-size:0.9rem; flex-shrink: 0;">${iniciales}</div>
                        <div class="text-truncate">
                            <div class="fw-semibold text-dark text-truncate">${nombreCompleto}</div>
                            <div class="small text-muted text-truncate">${u.email || ''} ${u.telefono ? '• ' + u.telefono : ''}</div>
                        </div>
                    </div>
                </td>
                <td class="text-center">${badgesRoles}</td>
                <td class="text-center">${badgePrincipal}</td>
                <td class="text-center">${vigenciaHtml}</td>
                <td class="text-center" style="padding-right: 1.25rem;">${accionesHtml}</td>
            </tr>
        `;
    }).join('');
}

// Abre el modal para configurar los privilegios del usuario seleccionado
function abrirModalGestionPrivilegios(id) {
    const u = _usuarios.find(item => item.id === id);
    if (!u) return;
    _usuarioSeleccionadoPrivilegios = u;

    const nombreCompleto = `${u.nombres || ''} ${u.apellidos || ''}`.trim();
    const iniciales = ((u.nombres?.[0] || 'U') + (u.apellidos?.[0] || '')).toUpperCase();
    const roles = normalizarRolesUsuario(u);

    document.getElementById('privUsuarioAvatar').textContent = iniciales;
    document.getElementById('privUsuarioNombre').textContent = nombreCompleto;
    document.getElementById('privUsuarioEmail').textContent = u.email || '';
    document.getElementById('privUsuarioRolActual').textContent = roles.map(r => r.charAt(0).toUpperCase() + r.slice(1)).join(', ');

    // Carga los checkboxes
    document.getElementById('checkRolCliente').checked = roles.includes('cliente');
    document.getElementById('checkRolAdmin').checked = roles.includes('administrador') || roles.includes('admin');
    document.getElementById('checkRolGerente').checked = roles.includes('gerente');

    // Carga vigencia
    if (u.privilegioIndefinido !== false) {
        document.getElementById('vigenciaIndefinida').checked = true;
    } else {
        document.getElementById('vigenciaTemporal').checked = true;
    }

    // Reinicia campos numéricos
    document.getElementById('privAnios').value = '0';
    document.getElementById('privMeses').value = '0';
    document.getElementById('privSemanas').value = '0';
    document.getElementById('privDias').value = '0';
    document.getElementById('privHoras').value = '0';

    document.getElementById('rolesCheckError')?.classList.add('d-none');
    document.getElementById('privilegiosErrorAlert')?.classList.add('d-none');
    document.getElementById('privilegiosExitoAlert')?.classList.add('d-none');

    alCambiarRolesPrivilegio();
    alCambiarTipoVigencia();

    const modal = document.getElementById('modalGestionPrivilegios');
    if (modal) {
        bootstrap.Modal.getOrCreateInstance(modal).show();
    }
}

// Controla la interacción cuando se cambian los checkboxes de roles
function alCambiarRolesPrivilegio() {
    const cCliente = document.getElementById('checkRolCliente')?.checked;
    const cAdmin = document.getElementById('checkRolAdmin')?.checked;
    const cGerente = document.getElementById('checkRolGerente')?.checked;

    const seccionTiempo = document.getElementById('seccionTiempoPrivilegio');
    const rolesError = document.getElementById('rolesCheckError');

    if (!cCliente && !cAdmin && !cGerente) {
        rolesError?.classList.remove('d-none');
        return;
    }
    rolesError?.classList.add('d-none');

    // Si únicamente es cliente, el privilegio es indefinido por defecto
    if (cCliente && !cAdmin && !cGerente) {
        document.getElementById('vigenciaIndefinida').checked = true;
        alCambiarTipoVigencia();
    }
}

// Alterna entre vigencia indefinida y campos de tiempo temporal
function alCambiarTipoVigencia() {
    const esTemporal = document.getElementById('vigenciaTemporal')?.checked;
    const panel = document.getElementById('panelTiempoCampos');
    if (esTemporal) {
        panel?.classList.remove('d-none');
        actualizarPreviewTiempoPrivilegio();
    } else {
        panel?.classList.add('d-none');
    }
}

// Calcula dinámicamente la fecha futura de vencimiento para la vista previa
function actualizarPreviewTiempoPrivilegio() {
    const y = parseInt(document.getElementById('privAnios')?.value || '0', 10) || 0;
    const m = parseInt(document.getElementById('privMeses')?.value || '0', 10) || 0;
    const w = parseInt(document.getElementById('privSemanas')?.value || '0', 10) || 0;
    const d = parseInt(document.getElementById('privDias')?.value || '0', 10) || 0;
    const h = parseInt(document.getElementById('privHoras')?.value || '0', 10) || 0;

    const preview = document.getElementById('previewTextoTiempo');
    if (!preview) return;

    if (y === 0 && m === 0 && w === 0 && d === 0 && h === 0) {
        preview.textContent = 'Ingresa al menos 1 hora, día, semana, mes o año';
        preview.className = 'text-warning small';
        return;
    }

    const ahora = new Date();
    const fechaFin = new Date(ahora.getTime());
    if (y > 0) fechaFin.setFullYear(fechaFin.getFullYear() + y);
    if (m > 0) fechaFin.setMonth(fechaFin.getMonth() + m);
    if (w > 0) fechaFin.setDate(fechaFin.getDate() + (w * 7));
    if (d > 0) fechaFin.setDate(fechaFin.getDate() + d);
    if (h > 0) fechaFin.setHours(fechaFin.getHours() + h);

    const partesTexto = [];
    if (y > 0) partesTexto.push(`${y} ${y === 1 ? 'año' : 'años'}`);
    if (m > 0) partesTexto.push(`${m} ${m === 1 ? 'mes' : 'meses'}`);
    if (w > 0) partesTexto.push(`${w} ${w === 1 ? 'semana' : 'semanas'}`);
    if (d > 0) partesTexto.push(`${d} ${d === 1 ? 'día' : 'días'}`);
    if (h > 0) partesTexto.push(`${h} ${h === 1 ? 'hora' : 'horas'}`);

    const descDuracion = partesTexto.join(', ');
    const fechaFormateada = fechaFin.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

    preview.textContent = `Vence el ${fechaFormateada} (${descDuracion})`;
    preview.className = 'text-primary small fw-semibold';
    preview.setAttribute('data-duracion', descDuracion);
}

// Envía la actualización de privilegios a la API del servidor
async function guardarPrivilegiosUsuario() {
    if (!_usuarioSeleccionadoPrivilegios) return;

    const cCliente = document.getElementById('checkRolCliente')?.checked;
    const cAdmin = document.getElementById('checkRolAdmin')?.checked;
    const cGerente = document.getElementById('checkRolGerente')?.checked;

    const roles = [];
    if (cCliente) roles.push('cliente');
    if (cAdmin) roles.push('administrador');
    if (cGerente) roles.push('gerente');

    if (roles.length === 0) {
        document.getElementById('rolesCheckError')?.classList.remove('d-none');
        return;
    }

    const esIndefinido = document.getElementById('vigenciaIndefinida')?.checked;
    const y = parseInt(document.getElementById('privAnios')?.value || '0', 10) || 0;
    const m = parseInt(document.getElementById('privMeses')?.value || '0', 10) || 0;
    const w = parseInt(document.getElementById('privSemanas')?.value || '0', 10) || 0;
    const d = parseInt(document.getElementById('privDias')?.value || '0', 10) || 0;
    const h = parseInt(document.getElementById('privHoras')?.value || '0', 10) || 0;

    if (!esIndefinido && y === 0 && m === 0 && w === 0 && d === 0 && h === 0) {
        const err = document.getElementById('privilegiosErrorAlert');
        if (err) {
            err.textContent = 'Para una vigencia temporal debes indicar al menos 1 hora, día, semana o mes.';
            err.classList.remove('d-none');
        }
        return;
    }

    const duracionTexto = esIndefinido ? 'Indefinido' : (document.getElementById('previewTextoTiempo')?.getAttribute('data-duracion') || 'Temporal');

    const btn = document.getElementById('btnGuardarPrivilegios');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Guardando...';
    }

    try {
        const resp = await fetch(`/api/usuarios/${_usuarioSeleccionadoPrivilegios.id}/privilegios`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                roles: roles,
                indefinido: esIndefinido,
                anios: y,
                meses: m,
                semanas: w,
                dias: d,
                horas: h,
                duracionTexto: duracionTexto
            })
        });

        if (!resp.ok) {
            const errData = await resp.json().catch(() => ({}));
            const err = document.getElementById('privilegiosErrorAlert');
            if (err) {
                err.textContent = errData.error || 'Error al guardar los privilegios.';
                err.classList.remove('d-none');
            }
            return;
        }

        const data = await resp.json();
        // Actualiza el usuario en la lista local
        _usuarioSeleccionadoPrivilegios.roles = data.roles;
        _usuarioSeleccionadoPrivilegios.rol = data.rol;
        _usuarioSeleccionadoPrivilegios.privilegioIndefinido = data.privilegioIndefinido;
        _usuarioSeleccionadoPrivilegios.fechaFinPrivilegio = data.fechaFinPrivilegio;
        _usuarioSeleccionadoPrivilegios.duracionPrivilegio = data.duracionPrivilegio;

        const exito = document.getElementById('privilegiosExitoAlert');
        if (exito) {
            exito.textContent = '¡Privilegios actualizados con éxito!';
            exito.classList.remove('d-none');
        }

        renderUsuariosGestion();

        setTimeout(() => {
            bootstrap.Modal.getInstance(document.getElementById('modalGestionPrivilegios'))?.hide();
            mostrarToast('Privilegios del usuario actualizados correctamente.');
        }, 900);
    } catch (e) {
        console.error('Error al guardar privilegios:', e);
        const err = document.getElementById('privilegiosErrorAlert');
        if (err) {
            err.textContent = 'Error de conexión con el servidor.';
            err.classList.remove('d-none');
        }
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="bi bi-check2 me-1"></i>Guardar Privilegios';
        }
    }
}

// Variables y control de estado para revocación de privilegios
let _usuarioIdRevocar = null;

// Inicializa los bindings de los filtros de gestión de usuarios (búsqueda bajo demanda sin peticiones por pulsación)
function iniciarFiltrosUsuarios() {
    const input = document.getElementById('buscarUsuarioGestion');
    input?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            ejecutarFiltroUsuarios();
        }
    });
}

// Ejecuta el filtro de búsqueda de usuarios (nombre, correo o teléfono) solo bajo demanda
function ejecutarFiltroUsuarios() {
    renderUsuariosGestion();
}
window.ejecutarFiltroUsuarios = ejecutarFiltroUsuarios;

// Limpia el filtro de búsqueda de usuarios y restaura la lista de la categoría activa
function limpiarFiltroUsuarios() {
    const input = document.getElementById('buscarUsuarioGestion');
    if (input) input.value = '';
    renderUsuariosGestion();
}
window.limpiarFiltroUsuarios = limpiarFiltroUsuarios;

// Abre el modal institucional de confirmación para revocar privilegios y regresar a cliente
function revocarPrivilegios(id) {
    const u = _usuarios.find(item => item.id === id);
    if (!u) return;
    _usuarioIdRevocar = id;

    const nombreCompleto = `${u.nombres || ''} ${u.apellidos || ''}`.trim();
    const iniciales = ((u.nombres?.[0] || 'U') + (u.apellidos?.[0] || '')).toUpperCase();
    const roles = normalizarRolesUsuario(u);

    const elAvatar = document.getElementById('revocarUsuarioAvatar');
    const elNombre = document.getElementById('revocarUsuarioNombre');
    const elEmail = document.getElementById('revocarUsuarioEmail');
    const elRol = document.getElementById('revocarUsuarioRolActual');

    if (elAvatar) elAvatar.textContent = iniciales;
    if (elNombre) elNombre.textContent = nombreCompleto;
    if (elEmail) elEmail.textContent = u.email || '';
    if (elRol) elRol.textContent = roles.map(r => r.charAt(0).toUpperCase() + r.slice(1)).join(', ');

    const modalEl = document.getElementById('modalConfirmarRevocarPrivilegio');
    if (modalEl) {
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
        modal.show();
    }
}

// Ejecuta la revocación de privilegios en el servidor tras confirmación en modal
async function ejecutarRevocacionPrivilegios() {
    if (!_usuarioIdRevocar) return;
    const id = _usuarioIdRevocar;
    const btn = document.getElementById('btnConfirmarRevocacion');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Revocando...';
    }

    try {
        const resp = await fetch(`/api/usuarios/${id}/privilegios`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                roles: ['cliente'],
                indefinido: true,
                duracionTexto: 'Indefinido'
            })
        });

        if (resp.ok) {
            const data = await resp.json();
            const u = _usuarios.find(item => item.id === id);
            if (u) {
                u.roles = data.roles;
                u.rol = data.rol;
                u.privilegioIndefinido = data.privilegioIndefinido;
                u.fechaFinPrivilegio = data.fechaFinPrivilegio;
                u.duracionPrivilegio = data.duracionPrivilegio;
            }
            const modalEl = document.getElementById('modalConfirmarRevocarPrivilegio');
            bootstrap.Modal.getInstance(modalEl)?.hide();
            renderUsuariosGestion();
            mostrarToast('Usuario revertido a rol cliente estándar.');
        } else {
            const errData = await resp.json().catch(() => ({}));
            mostrarToast(errData.error || 'No se pudieron revocar los privilegios.', 'error');
        }
    } catch (e) {
        console.error('Error al revocar privilegios:', e);
        mostrarToast('Error de conexión al revocar privilegios.', 'error');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="bi bi-arrow-counterclockwise me-1"></i>Revocar Privilegios';
        }
        _usuarioIdRevocar = null;
    }
}
