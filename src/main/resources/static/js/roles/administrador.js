// Endpoints de la API usados por el panel de administrador
const API = { categorias: '/api/categorias', productos: '/api/productos', servicios: '/api/servicios', citas: '/api/citas', usuarios: '/api/usuarios', compras: '/api/compras', mensajes: '/api/mensajes' };

// Estado local en memoria: arrays cache y variables de edición
let categorias = [];
let categoriasProductos = [];
let categoriasServicios = [];
let tipoCategoriaActiva = 'PRODUCTO';
let productos = [];
let servicios = [];
let vistaProductos = 'grid';
let productoEdit = null;
let categoriaEdit = null;
let servicioEdit = null;
let _filtrosProductosMemoria = { busqueda: '', categoria: '', estado: '' };
let _todasCitas = [];
let _citasFiltradas = [];
let _paginaCitasActual = 1;
const CITAS_POR_PAGINA = 10;
let _todosClientes = [];
let _todasCompras = [];
let _paginaClientesActual = 1;
const CLIENTES_POR_PAGINA = 10;
let _filtroEstadoCompra = null;
const COMPRAS_MODAL_POR_PAGINA = 5;
let _comprasModalActuales = [];
let _paginaComprasModalActual = 1;
let _mensajesAdmin = [];
let _paginaMensajesActual = 0;
let _totalPaginasMensajes = 1;
let _mensajeAdminSeleccionadoId = null;
let _filtroEstadoMensajes = null;

// Sanitiza cadenas de texto para prevenir inyecciones HTML en el renderizado dinámico
function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Inicialización al cargar la vista de administrador: valida sesión y carga datos
document.addEventListener('DOMContentLoaded', async () => {
    inicializarEstadoCampana();
    inicializarEstadoSidebar();
    const sesion = obtenerSesion();
    if (!sesion || sesion.rol !== 'administrador') {
        window.location.href = '/inicio';
        return;
    }
    const menu = document.getElementById('adminNombreMenu');
    const breadcrumb = document.getElementById('topbarBreadcrumb');
    const nombreCompleto = `${sesion.nombres || ''} ${sesion.apellidos || ''}`.trim();
    if (menu) menu.textContent = nombreCompleto;
    if (breadcrumb) breadcrumb.textContent = `Administrador ${nombreCompleto}`;
    ajustarAnchoCabecerasVista();
    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(ajustarAnchoCabecerasVista);
    }
    iniciarSelectPersonalizado('filtroEstadoCita');
    iniciarSelectPersonalizado('filterCategoria');
    iniciarSelectPersonalizado('filterEstado');
    iniciarSelectPersonalizado('filterCategoriaServicio');
    iniciarSelectPersonalizado('filterEstadoServicio');
    iniciarSelectPersonalizado('filterPrecioServicio');
    iniciarSelectPersonalizado('prodCategoria');
    iniciarSelectPersonalizado('prodEtiqueta');
    iniciarSelectPersonalizado('prodEstado');
    iniciarSelectPersonalizado('servCategoria');
    iniciarSelectPersonalizado('servEstado');
    await cargarCategorias();
    await cargarProductos();
    await cargarCitas();
    await cargarClientes();
    await cargarServicios();
    await actualizarConteoNotificaciones();
    setInterval(actualizarConteoNotificaciones, 15000);
});

// Iguala el ancho horizontal de los tags de título y subtítulo al tamaño del subtítulo de Servicios
function ajustarAnchoCabecerasVista() {
    const subServicios = document.querySelector('#sec-servicios .section-subtitle');
    if (!subServicios) return;
    const medidor = subServicios.cloneNode(true);
    medidor.removeAttribute('id');
    medidor.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;left:-9999px;top:-9999px;width:max-content;max-width:none;white-space:nowrap;';
    document.body.appendChild(medidor);
    const ancho = Math.ceil(medidor.getBoundingClientRect().width);
    medidor.remove();
    if (ancho > 0) {
        document.documentElement.style.setProperty('--ancho-cabecera-vista', `${ancho}px`);
    }
}

// Mapa entre nombre de sección y su URL real en el backend
const MAPA_SECCION_URL = {
    citas: 'reservas/citas',
    productos: 'catalogo/productos',
    servicios: 'catalogo/servicios',
    categorias: 'catalogo/categorias',
    clientes: 'gestion/clientes',
    mensajes: 'gestion/mensajes'
};

// Muestra la sección seleccionada en la UI y carga sus datos si es necesario. Actualiza la URL sin recargar la página.
function mostrarSeccion(nombre, link) {
    document.querySelectorAll('.admin-section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.sidebar-link').forEach(l => l.classList.remove('active'));
    const sec = document.getElementById('sec-' + nombre);
    if (sec) sec.classList.add('active');
    const linkActivo = link || document.querySelector(`[data-seccion="${nombre}"]`);
    if (linkActivo) linkActivo.classList.add('active');
    if (nombre === 'productos') {
        restaurarFiltrosProductosDeMemoria();
        cargarProductos();
    }
    if (nombre === 'categorias') cargarCategorias();
    if (nombre === 'servicios') cargarServicios();
    if (nombre === 'citas') cargarCitas();
    if (nombre === 'clientes') cargarClientes();
    if (nombre === 'mensajes') cargarMensajesAdmin();
    // Sincroniza la URL sin recargar la página y persiste la última sección
    const sesion = obtenerSesion();
    const segmento = MAPA_SECCION_URL[nombre];
    if (sesion && segmento) {
        history.pushState({ seccion: nombre }, '', `/panel/administrador/${sesion.id}/${segmento}`);
    }
    try {
        localStorage.setItem('ultimaSeccionAdmin', nombre);
        document.cookie = `ultimaSeccionAdmin=${nombre}; path=/; max-age=31536000; SameSite=Lax`;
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

// Alterna la visibilidad/estado del sidebar. Soporta comportamiento móvil y desktop y persiste en localStorage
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

// Cierra el sidebar en vista móvil
function cerrarSidebarMobile() {
    document.getElementById('sidebar')?.classList.remove('mobile-open');
    document.getElementById('sidebarOverlay')?.classList.remove('show');
}

// Cierra la sesión del administrador (wrapper a la función global cerrarSesion)
function cerrarSesionAdmin() {
    cerrarSesion();
}

// Ordena elementos mostrando primero el registro más reciente (lógica LIFO / mayor a menor según ID)
function ordenarPorIdDesc(lista) {
    return [...(lista || [])].sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));
}

// Carga categorías desde la API (productos y servicios normalizados en 3FN) y actualiza la vista
async function cargarCategorias() {
    try {
        const [respProd, respServ] = await Promise.all([
            fetch(`${API.categorias}?tipo=producto`),
            fetch(`${API.categorias}?tipo=servicio`)
        ]);
        categoriasProductos = ordenarPorIdDesc(await respProd.json());
        const rawCategoriasServicios = ordenarPorIdDesc(await respServ.json());
        categoriasServicios = rawCategoriasServicios.filter(c => c && c.nombre && !c.nombre.toLowerCase().includes('personalizad'));
        categorias = categoriasProductos;
        renderCategorias();
        actualizarSelectCategorias();
        actualizarSelectCategoriasServicio(servicios);
    } catch (e) {
        console.error('Error cargando categorías:', e);
    }
}

// Carga productos desde la API y renderiza la cuadrícula de administración
async function cargarProductos() {
    try {
        const resp = await fetch(API.productos);
        productos = ordenarPorIdDesc(await resp.json());
        restaurarFiltrosProductosDeMemoria();
        renderProductos(productos);
        if (categorias.length > 0) {
            renderCategorias();
        }
    } catch (e) {
        console.error('Error cargando productos:', e);
    }
}

// Cambia entre categorías de productos y servicios con los estilos de interacción idénticos a Mensajes
function cambiarFiltroCategoria(tipo) {
    tipoCategoriaActiva = tipo;
    const btnProd = document.getElementById('btnFiltroCatProductos');
    const btnServ = document.getElementById('btnFiltroCatServicios');
    if (tipo === 'PRODUCTO') {
        if (btnProd) btnProd.classList.add('active');
        if (btnServ) btnServ.classList.remove('active');
    } else {
        if (btnServ) btnServ.classList.add('active');
        if (btnProd) btnProd.classList.remove('active');
    }
    renderCategorias();
}

// Renderiza tarjetas de categorías en el dashboard del admin según el tipo activo (Productos o Servicios)
function renderCategorias() {
    const grid = document.getElementById('gridCategorias');
    if (!grid) return;
    const contador = document.getElementById('infoCategorias');
    const esProducto = tipoCategoriaActiva === 'PRODUCTO';
    const lista = esProducto ? categoriasProductos : categoriasServicios;

    if (contador) {
        contador.textContent = `${lista.length} categorías de ${esProducto ? 'productos' : 'servicios'} activas`;
    }

    const iconos = {
        'herramienta': 'bi-wrench-adjustable', 'repuesto': 'bi-cpu', 'aceite': 'bi-droplet-half',
        'perno': 'bi-nut', 'filtro': 'bi-funnel', 'lubricaci': 'bi-droplet-half',
        'mantenimiento': 'bi-tools', 'diagn': 'bi-pc-display', 'electr': 'bi-lightning-charge',
        'seguridad': 'bi-shield-check', 'personaliz': 'bi-stars', 'freno': 'bi-disc',
        'suspensi': 'bi-truck', 'iluminaci': 'bi-lightbulb'
    };
    const colores = ['blue', 'green', 'orange', 'cyan', 'purple'];

    if (lista.length === 0) {
        grid.innerHTML = `<div class="col-12 text-center py-5 text-muted"><i class="bi bi-tag display-4 d-block mb-3"></i>No hay categorías de ${esProducto ? 'productos' : 'servicios'}. Crea la primera.</div>`;
        return;
    }

    grid.innerHTML = lista.map((cat, i) => {
        const key = cat.nombre.toLowerCase();
        const iconKey = Object.keys(iconos).find(k => key.includes(k));
        const icono = iconKey ? iconos[iconKey] : (esProducto ? 'bi-tag' : 'bi-gear-fill');
        const color = colores[i % colores.length];
        const total = esProducto
            ? productos.filter(p => p.categoria?.id === cat.id).length
            : servicios.filter(s => {
                if (s.categoriaServicio?.id) return s.categoriaServicio.id === cat.id;
                return (s.categoria || '').trim().toLowerCase() === cat.nombre.trim().toLowerCase();
            }).length;

        const tipoItem = esProducto ? 'PRODUCTO' : 'SERVICIO';
        const labelItem = esProducto ? 'productos' : 'servicios';

        return `<div class="col-sm-6 col-lg-3 d-flex">
            <div class="admin-card category-card p-4 text-center h-100 d-flex flex-column">
                <div class="kpi-icon ${color} mx-auto mb-3" style="width:52px;height:52px;font-size:1.4rem;"><i class="bi ${icono}"></i></div>
                <h6 class="fw-bold mb-1">${escaparHtml(cat.nombre)}</h6>
                <div class="text-primary fw-bold fs-5 mb-0">${total}</div>
                <span class="fw-bold text-uppercase" style="color: var(--color-celeste, #0284c7); font-size: 0.75rem; letter-spacing: 0.5px;">${labelItem}</span>
                <p class="category-description text-muted small mt-2 mb-2 flex-grow-1" style="text-align: justify; text-justify: inter-word;">${escaparHtml(cat.descripcion || '')}</p>
                <div class="d-flex gap-2 mt-auto pt-2 card-actions w-100">
                    <button class="btn btn-sm btn-outline-primary btn-editar-cat flex-fill" onclick="abrirEditarCategoria(${cat.id}, '${tipoItem}')"><i class="bi bi-pencil me-1"></i>Editar</button>
                    <button class="btn btn-sm btn-outline-danger" onclick="eliminarCategoria(${cat.id}, '${cat.nombre.replace(/'/g, "\\'")}', '${tipoItem}')"><i class="bi bi-trash"></i></button>
                </div>
            </div>
        </div>`;
    }).join('');
}

// Rellena un <select> preservando su selección previa si sigue disponible y reconstruye su desplegable personalizado
function actualizarOpcionesSelect(selectId, opcionesHtml) {
    const select = document.getElementById(selectId);
    if (!select) return;
    const valorPrevio = select.value;
    select.innerHTML = opcionesHtml;
    if (valorPrevio && Array.from(select.options).some(o => o.value === valorPrevio)) {
        select.value = valorPrevio;
    }
    reconstruirOpcionesSelectPersonalizado(selectId);
}

// Actualiza selects relacionados con categorías (producto y filtro)
function actualizarSelectCategorias() {
    const listaCatHtml = categoriasProductos.map(c => `<option value="${c.id}">${c.nombre}</option>`).join('');
    actualizarOpcionesSelect('prodCategoria', '<option value="">Seleccionar...</option>' + listaCatHtml);
    actualizarOpcionesSelect('filterCategoria', '<option value="">Todas las categorías</option>' + listaCatHtml);
    if (_filtrosProductosMemoria && _filtrosProductosMemoria.categoria) {
        const sel = document.getElementById('filterCategoria');
        if (sel && Array.from(sel.options).some(o => o.value === _filtrosProductosMemoria.categoria)) {
            sel.value = _filtrosProductosMemoria.categoria;
            sincronizarSelectPersonalizado('filterCategoria');
        }
    }
}

// Abre modal para crear una nueva categoría preseleccionando el tipo activo
function abrirNuevaCategoria() {
    categoriaEdit = null;
    document.getElementById('catNombre').value = '';
    document.getElementById('catDescripcion').value = '';
    const selTipo = document.getElementById('catTipo');
    if (selTipo) selTipo.value = tipoCategoriaActiva;
    document.getElementById('modalCategoriaTitulo').innerHTML = `<i class="bi bi-tag me-2"></i>Nueva Categoría de ${tipoCategoriaActiva === 'PRODUCTO' ? 'Producto' : 'Servicio'}`;
    new bootstrap.Modal(document.getElementById('modalCategoria')).show();
}

// Abre modal para editar una categoría existente
function abrirEditarCategoria(id, tipo) {
    const esServ = (tipo || tipoCategoriaActiva) === 'SERVICIO';
    const lista = esServ ? categoriasServicios : categoriasProductos;
    const cat = lista.find(c => c.id === id);
    if (!cat) return;
    categoriaEdit = { id, tipo: esServ ? 'SERVICIO' : 'PRODUCTO' };
    document.getElementById('catNombre').value = cat.nombre;
    document.getElementById('catDescripcion').value = cat.descripcion || '';
    const selTipo = document.getElementById('catTipo');
    if (selTipo) selTipo.value = esServ ? 'SERVICIO' : 'PRODUCTO';
    document.getElementById('modalCategoriaTitulo').innerHTML = `<i class="bi bi-pencil me-2"></i>Editar Categoría de ${esServ ? 'Servicio' : 'Producto'}`;
    new bootstrap.Modal(document.getElementById('modalCategoria')).show();
}

// Crea o actualiza una categoría mediante la API
async function guardarCategoria() {
    const nombre = document.getElementById('catNombre').value.trim();
    const descripcion = document.getElementById('catDescripcion').value.trim();
    const selTipo = document.getElementById('catTipo');
    const tipo = selTipo ? selTipo.value : (categoriaEdit ? categoriaEdit.tipo : tipoCategoriaActiva);

    if (!nombre) {
        mostrarToast('El nombre es obligatorio', 'error');
        return;
    }
    const body = { nombre, descripcion, tipo };
    const id = categoriaEdit ? (typeof categoriaEdit === 'object' ? categoriaEdit.id : categoriaEdit) : null;
    const url = id ? `${API.categorias}/${id}` : API.categorias;
    const method = id ? 'PUT' : 'POST';
    try {
        const resp = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        if (resp.status === 409) {
            mostrarToast('Ya existe una categoría con ese nombre', 'error');
            return;
        }
        if (!resp.ok) {
            const err = await resp.json();
            mostrarToast(err.error || 'Error al guardar', 'error');
            return;
        }
        bootstrap.Modal.getInstance(document.getElementById('modalCategoria'))?.hide();
        mostrarToast(id ? 'Categoría actualizada' : 'Categoría creada', 'success');
        categoriaEdit = null;
        await cargarCategorias();
    } catch (e) {
        mostrarToast('Error de conexión', 'error');
    }
}

// Escapa caracteres HTML especiales antes de insertar texto en plantillas HTML
function escaparHtml(texto) {
    return String(texto ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Muestra modal genérico de confirmación/acción adaptando icono, color, título y botones
function mostrarModalAccion({ titulo, mensaje, icono = 'bi-trash3', colorIcono = 'red', textoBtn = 'Eliminar', claseBtn = 'btn-danger', textoBtnCancelar = 'Cancelar', mostrarCamposEstado = false, labelMotivo = 'Motivo', placeholderMotivo = 'Describe la razón...', esVerde = false, onConfirmar }) {
    const modalEl = document.getElementById('modalEliminar');
    const iconoCont = document.getElementById('iconoModalEliminarContenedor');
    const iconoEl = document.getElementById('iconoModalEliminar');
    const tituloEl = document.getElementById('tituloModalEliminar');
    const mensajeEl = document.getElementById('nombreEliminar');
    const btn = document.getElementById('btnConfirmarEliminar');
    const btnCancelar = modalEl?.querySelector('[data-bs-dismiss="modal"]');
    const contCampos = document.getElementById('contenedorCamposEstadoUsuario');
    const dialogEl = document.getElementById('dialogModalEliminar');
    const labelMotivoEl = document.getElementById('labelMotivoEstado');
    const textoMotivoEl = document.getElementById('textoMotivoEstado');
    const inputGrp = contCampos?.querySelector('.input-group');

    if (mostrarCamposEstado) {
        if (contCampos) contCampos.classList.remove('d-none');
        if (dialogEl) dialogEl.classList.add('modal-confirmacion-ext');
        if (labelMotivoEl) labelMotivoEl.textContent = labelMotivo;
        if (textoMotivoEl) {
            textoMotivoEl.value = '';
            textoMotivoEl.placeholder = placeholderMotivo;
            textoMotivoEl.className = `form-control campo-estado-usuario ${esVerde ? 'campo-estado-verde' : 'campo-estado-rojo'}`;
        }
        if (inputGrp) inputGrp.className = `input-group ${esVerde ? 'input-group-verde' : 'input-group-rojo'}`;
        limpiarImagenArchivo('estado');
    } else {
        if (contCampos) contCampos.classList.add('d-none');
        if (dialogEl) dialogEl.classList.remove('modal-confirmacion-ext');
    }

    if (iconoCont) iconoCont.className = `kpi-icon ${colorIcono} mx-auto mb-3`;
    if (iconoEl) iconoEl.className = `bi ${icono}`;
    if (tituloEl) tituloEl.textContent = titulo;
    if (mensajeEl) mensajeEl.innerHTML = mensaje;
    if (btnCancelar) {
        btnCancelar.textContent = textoBtnCancelar;
        btnCancelar.blur();
    }
    if (btn) {
        btn.disabled = false;
        btn.textContent = textoBtn;
        btn.className = `btn ${claseBtn} px-4 fw-semibold`;
        btn.blur();
        btn.onclick = () => {
            btn.blur();
            if (typeof onConfirmar === 'function') onConfirmar();
        };
    }
    if (modalEl) {
        bootstrap.Modal.getOrCreateInstance(modalEl).show();
    }
}

// Solicita confirmación y elimina una categoría por id y tipo (Producto o Servicio)
async function eliminarCategoria(id, nombre, tipo) {
    const tipoFinal = tipo || tipoCategoriaActiva;
    const esServ = tipoFinal === 'SERVICIO';
    mostrarModalAccion({
        titulo: '¿Confirmar eliminación?',
        mensaje: `¿Eliminar la categoría "${escaparHtml(nombre)}"? Sus ${esServ ? 'servicios' : 'productos'} también podrían ser afectados.`,
        icono: 'bi-trash3',
        colorIcono: 'red',
        textoBtn: 'Eliminar',
        claseBtn: 'btn-danger',
        onConfirmar: async () => {
            try {
                const resp = await fetch(`${API.categorias}/${id}?tipo=${tipoFinal.toLowerCase()}`, { method: 'DELETE' });
                if (!resp.ok) {
                    const err = await resp.json();
                    mostrarToast(err.error || 'No se pudo eliminar', 'error');
                    return;
                }
                bootstrap.Modal.getInstance(document.getElementById('modalEliminar'))?.hide();
                mostrarToast('Categoría eliminada', 'success');
                await cargarCategorias();
            } catch (e) {
                mostrarToast('Error de conexión', 'error');
            }
        }
    });
}

// Renderiza la lista de productos para la vista de administrador
function renderProductos(productos) {
    const grid = document.getElementById('productGrid');
    if (!grid) return;
    const bajo = productos.filter(p => p.stock <= 5).length;
    const info = document.getElementById('infoProductos');
    if (info) info.textContent = `${productos.length} productos · ${bajo} con stock bajo`;
    if (productos.length === 0) {
        grid.innerHTML = `<div class="col-12 text-center py-5 text-muted"><i class="bi bi-box-seam display-4 d-block mb-3"></i>No hay productos. Crea el primero.</div>`;
        return;
    }

    if (vistaProductos === 'list') {
        grid.innerHTML = `
            <div class="col-12">
                <div class="admin-card product-list-card shadow-sm">
                    ${productos.map(p => {
                        const stockClass = p.stock <= 5 ? 'text-danger' : 'text-muted';
                        const badgeClass = p.stock <= 5 ? 'bg-danger' : 'bg-primary';
                        const badgeTxt = p.stock <= 5 ? 'Stock bajo' : (p.etiqueta || '');
                        const isInactive = p.estado === 'Inactivo';
                        const nombreSafe = (p.nombre || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
                        return `<div class="product-list-row prod-item ${isInactive ? 'opacity-75' : ''}" data-estado="${p.estado || 'Activo'}" data-categoria-id="${p.categoria?.id || ''}" data-stock="${p.stock}">
                            <div class="product-list-img-box">
                                ${p.imagen ? `<img src="${p.imagen}" alt="${nombreSafe}">` : `<i class="bi bi-box-seam product-icon-list"></i>`}
                            </div>
                            <div class="product-list-info flex-grow-1 min-w-0">
                                <div class="product-category mb-1">${p.categoria?.nombre || 'Sin categoría'}</div>
                                <div class="d-flex justify-content-between align-items-center gap-3 my-1">
                                    <div class="product-name product-name-list mb-0" title="${nombreSafe}">${p.nombre}</div>
                                    <div class="product-list-meta-actions d-flex align-items-center gap-2 flex-shrink-0">
                                        ${badgeTxt ? `<span class="badge ${badgeClass} prod-list-badge">${badgeTxt}</span>` : ''}
                                        ${!isInactive 
                                            ? '<span class="badge bg-success-subtle text-success small border border-success-subtle prod-list-status">Activo</span>' 
                                            : '<span class="badge bg-secondary-subtle text-secondary small border border-secondary-subtle prod-list-status"><i class="bi bi-eye-slash me-1"></i>Inactivo</span>'}
                                        <button class="btn btn-sm btn-outline-primary btn-editar-prod" title="Editar" onclick="abrirEditarProducto(${p.id})"><i class="bi bi-pencil"></i></button>
                                        <button class="btn btn-sm btn-outline-danger" title="Eliminar" onclick="confirmarEliminarProducto(${p.id},'${nombreSafe}')"><i class="bi bi-trash"></i></button>
                                    </div>
                                </div>
                                <div class="d-flex align-items-center gap-2 mt-1">
                                    <span class="product-price">S/ ${p.precio.toFixed(2)}</span>
                                    <small class="${stockClass}">Stock: <strong>${p.stock}</strong> unidades</small>
                                </div>
                            </div>
                        </div>`;
                    }).join('')}
                </div>
            </div>`;
    } else {
        grid.innerHTML = productos.map(p => {
            const stockClass = p.stock <= 5 ? 'text-danger' : 'text-muted';
            const badgeClass = p.stock <= 5 ? 'bg-danger' : 'bg-primary';
            const badgeTxt = p.stock <= 5 ? 'Stock bajo' : (p.etiqueta || '');
            const isInactive = p.estado === 'Inactivo';
            const nombreSafe = (p.nombre || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
            return `<div class="col-6 col-md-4 col-xl-3 prod-item" data-estado="${p.estado || 'Activo'}" data-categoria-id="${p.categoria?.id || ''}" data-stock="${p.stock}">
                <div class="product-admin-card h-100 ${isInactive ? 'opacity-75' : ''}">
                    <div class="product-img-box">
                        ${p.imagen ? `<img src="${p.imagen}" alt="${p.nombre}" style="width:100%;height:100%;object-fit:cover;">` : `<i class="bi bi-box-seam product-icon"></i>`}
                        ${isInactive ? `<span class="badge bg-secondary position-absolute top-0 start-0 m-2" style="font-size:0.7rem;"><i class="bi bi-eye-slash me-1"></i>Inactivo</span>` : ''}
                        ${badgeTxt ? `<span class="badge ${badgeClass} badge-new">${badgeTxt}</span>` : ''}
                    </div>
                    <div class="product-admin-body">
                        <p class="product-category">${p.categoria?.nombre || 'Sin categoría'}</p>
                        <div class="product-name mb-1">${p.nombre}</div>
                        <div class="d-flex justify-content-between align-items-center">
                            <span class="product-price">S/ ${p.precio.toFixed(2)}</span>
                            ${!isInactive ? '<span class="badge bg-success-subtle text-success small" style="font-size:0.7rem;">Activo</span>' : ''}
                        </div>
                        <small class="${stockClass}">Stock: <strong>${p.stock}</strong> unidades</small>
                    </div>
                    <div class="product-admin-actions">
                        <button class="btn btn-sm btn-outline-primary btn-editar-prod flex-fill" onclick="abrirEditarProducto(${p.id})"><i class="bi bi-pencil me-1"></i>Editar</button>
                        <button class="btn btn-sm btn-outline-danger" onclick="confirmarEliminarProducto(${p.id},'${nombreSafe}')"><i class="bi bi-trash"></i></button>
                    </div>
                </div>
            </div>`;
        }).join('');
    }
    filtrarProductos();
}

// Sincroniza visualmente los desplegables personalizados del modal de producto
function sincronizarSelectsProducto() {
    ['prodCategoria', 'prodEtiqueta', 'prodEstado'].forEach(sincronizarSelectPersonalizado);
}

// Prepara y abre el modal para crear un nuevo producto
function abrirNuevoProducto() {
    if (categorias.length === 0) {
        mostrarToast('Crea al menos una categoría antes de agregar productos', 'error');
        return;
    }
    productoEdit = null;
    document.getElementById('modalProductoTitulo').textContent = 'Nuevo Producto';
    document.getElementById('formProducto').reset();
    limpiarImagenArchivo('prod');
    document.getElementById('prodCategoria').value = '';
    const estadoEl = document.getElementById('prodEstado');
    if (estadoEl) estadoEl.value = 'Activo';
    sincronizarSelectsProducto();
    new bootstrap.Modal(document.getElementById('modalProducto')).show();
}

// Carga un producto por id y abre el modal en modo edición
async function abrirEditarProducto(id) {
    try {
        const resp = await fetch(`${API.productos}/${id}`);
        const producto = await resp.json();
        productoEdit = id;
        document.getElementById('modalProductoTitulo').textContent = 'Editar Producto';
        document.getElementById('prodNombre').value = producto.nombre;
        document.getElementById('prodPrecio').value = producto.precio;
        document.getElementById('prodStock').value = producto.stock;
        document.getElementById('prodDescripcion').value = producto.descripcion || '';
        document.getElementById('prodEtiqueta').value = producto.etiqueta || '';
        const estadoEl = document.getElementById('prodEstado');
        if (estadoEl) estadoEl.value = producto.estado || 'Activo';
        document.getElementById('prodImagen').value = producto.imagen || '';
        limpiarImagenArchivo('prod');
        if (producto.categoria && producto.categoria.id) {
            document.getElementById('prodCategoria').value = String(producto.categoria.id);
        } else {
            document.getElementById('prodCategoria').value = '';
        }
        sincronizarSelectsProducto();
        new bootstrap.Modal(document.getElementById('modalProducto')).show();
    } catch (e) {
        mostrarToast('Error al cargar el producto', 'error');
    }
}

// Guarda (POST/PUT) un producto usando los campos del formulario
async function guardarProducto() {
    const nombre = document.getElementById('prodNombre').value.trim();
    const precio = parseFloat(document.getElementById('prodPrecio').value);
    const stock = parseInt(document.getElementById('prodStock').value);
    const descripcion = document.getElementById('prodDescripcion').value.trim();
    const etiqueta = document.getElementById('prodEtiqueta').value;
    const estado = document.getElementById('prodEstado')?.value || 'Activo';
    const catId = document.getElementById('prodCategoria').value;
    const urlImagen = document.getElementById('prodImagen').value.trim();
    const archivoInput = document.getElementById('prodImagenArchivo');
    const tieneArchivo = Boolean(archivoInput && archivoInput.files && archivoInput.files.length > 0);

    if (urlImagen && tieneArchivo) {
        mostrarToast('Solo debes seleccionar una opción de imagen: URL o importar imagen local', 'error');
        return;
    }

    if (!nombre || isNaN(precio) || isNaN(stock) || !catId) {
        mostrarToast('Completa todos los campos obligatorios, incluyendo la categoría', 'error');
        return;
    }

    let imagen = urlImagen;
    if (tieneArchivo) {
        try {
            imagen = await subirArchivoLocal(archivoInput.files[0]);
        } catch (err) {
            mostrarToast('Error al procesar la imagen importada', 'error');
            return;
        }
    }

    const body = {
        nombre, precio, stock, descripcion, etiqueta, estado, imagen, categoria: { id: parseInt(catId) }
    };
    const url = productoEdit ? `${API.productos}/${productoEdit}` : API.productos;
    const method = productoEdit ? 'PUT' : 'POST';
    try {
        const resp = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        if (!resp.ok) {
            const err = await resp.json();
            mostrarToast(err.error || 'Error al guardar', 'error');
            return;
        }
        bootstrap.Modal.getInstance(document.getElementById('modalProducto'))?.hide();
        mostrarToast(productoEdit ? 'Producto actualizado' : 'Producto creado', 'success');
        await cargarProductos();
    } catch (e) {
        mostrarToast('Error de conexión', 'error');
    }
}

// Pide confirmación para eliminar un producto y lo elimina si confirma
function confirmarEliminarProducto(id, nombre) {
    mostrarModalAccion({
        titulo: '¿Confirmar eliminación?',
        mensaje: `¿Eliminar el producto "${nombre}"? Esta acción no se puede deshacer.`,
        icono: 'bi-trash3',
        colorIcono: 'red',
        textoBtn: 'Eliminar',
        claseBtn: 'btn-danger',
        onConfirmar: async () => {
            try {
                const resp = await fetch(`${API.productos}/${id}`, { method: 'DELETE' });
                if (!resp.ok) {
                    mostrarToast('No se pudo eliminar', 'error');
                    return;
                }
                bootstrap.Modal.getInstance(document.getElementById('modalEliminar'))?.hide();
                mostrarToast('Producto eliminado', 'success');
                await cargarProductos();
            } catch (e) {
                mostrarToast('Error de conexión', 'error');
            }
        }
    });
}

// Guarda los filtros activos de productos en memoria y sessionStorage
function guardarFiltrosProductosEnMemoria() {
    const busqueda = document.getElementById('searchProducto')?.value || '';
    const categoria = document.getElementById('filterCategoria')?.value || '';
    const estado = document.getElementById('filterEstado')?.value || '';
    _filtrosProductosMemoria = { busqueda, categoria, estado };
    try {
        sessionStorage.setItem('filtrosProductosAdmin', JSON.stringify(_filtrosProductosMemoria));
    } catch (e) {}
}

// Restaura los filtros de productos desde la memoria/sessionStorage hacia los controles de la UI
function restaurarFiltrosProductosDeMemoria() {
    try {
        const stored = sessionStorage.getItem('filtrosProductosAdmin');
        if (stored) {
            _filtrosProductosMemoria = Object.assign(_filtrosProductosMemoria, JSON.parse(stored));
        }
    } catch (e) {}

    const inputBusqueda = document.getElementById('searchProducto');
    const selectCat = document.getElementById('filterCategoria');
    const selectEstado = document.getElementById('filterEstado');

    if (inputBusqueda && _filtrosProductosMemoria.busqueda !== undefined) {
        inputBusqueda.value = _filtrosProductosMemoria.busqueda;
    }
    if (selectCat && _filtrosProductosMemoria.categoria !== undefined) {
        if (Array.from(selectCat.options).some(o => o.value === _filtrosProductosMemoria.categoria)) {
            selectCat.value = _filtrosProductosMemoria.categoria;
            sincronizarSelectPersonalizado('filterCategoria');
        }
    }
    if (selectEstado && _filtrosProductosMemoria.estado !== undefined) {
        if (Array.from(selectEstado.options).some(o => o.value === _filtrosProductosMemoria.estado)) {
            selectEstado.value = _filtrosProductosMemoria.estado;
            sincronizarSelectPersonalizado('filterEstado');
        }
    }
}

// Filtra la grilla de productos por búsqueda, categoría y estado
function filtrarProductos() {
    guardarFiltrosProductosEnMemoria();

    const busqueda = (document.getElementById('searchProducto')?.value || '').toLowerCase().trim();
    const catFiltro = document.getElementById('filterCategoria')?.value || '';
    const estadoFiltro = document.getElementById('filterEstado')?.value || '';
    const grid = document.getElementById('productGrid');
    if (!grid) return;

    const items = grid.querySelectorAll('.prod-item');
    let visibles = 0;

    items.forEach(item => {
        const nombre = item.querySelector('.product-name')?.textContent.toLowerCase() || '';
        const cat = item.querySelector('.product-category')?.textContent.trim() || '';
        const catId = item.dataset.categoriaId || '';
        const stockTxt = item.dataset.stock !== undefined ? item.dataset.stock : (item.querySelector('small strong')?.textContent || '999');
        const stock = parseInt(stockTxt);
        const itemEstado = item.dataset.estado || 'Activo';

        const matchBusq = !busqueda || nombre.includes(busqueda);
        const matchCat = !catFiltro
            || (catId && catId === catFiltro)
            || categorias.find(c => String(c.id) === catFiltro && (cat.includes(c.nombre) || cat.toLowerCase().includes(c.nombre.toLowerCase())));
        const matchEstado = !estadoFiltro
            || (estadoFiltro === 'low' && stock <= 5)
            || (estadoFiltro === 'Activo' && itemEstado !== 'Inactivo')
            || (estadoFiltro === 'Inactivo' && itemEstado === 'Inactivo');

        const esVisible = Boolean(matchBusq && matchCat && matchEstado);
        item.style.display = esVisible ? '' : 'none';
        if (esVisible) visibles++;
    });

    let emptyMsg = document.getElementById('gridProductosVacio');
    if (visibles === 0 && items.length > 0) {
        if (!emptyMsg) {
            emptyMsg = document.createElement('div');
            emptyMsg.id = 'gridProductosVacio';
            emptyMsg.className = 'col-12 text-center py-5 text-muted';
            emptyMsg.innerHTML = '<i class="bi bi-search me-2"></i>No se encontraron productos con los filtros seleccionados.';
            grid.appendChild(emptyMsg);
        } else {
            emptyMsg.style.display = '';
        }
        if (vistaProductos === 'list') {
            const listCardCol = grid.querySelector('.product-list-card')?.closest('.col-12');
            if (listCardCol) listCardCol.style.display = 'none';
        }
    } else {
        if (emptyMsg) {
            emptyMsg.style.display = 'none';
        }
        if (vistaProductos === 'list') {
            const listCardCol = grid.querySelector('.product-list-card')?.closest('.col-12');
            if (listCardCol) listCardCol.style.display = '';
        }
    }

    actualizarBordesExtremosLista();
}

// Asegura que el primer y último producto visible en formato lista conserven esquinas redondeadas
function actualizarBordesExtremosLista() {
    if (vistaProductos !== 'list') return;
    const filas = Array.from(document.querySelectorAll('.product-list-card .product-list-row'));
    filas.forEach(f => f.classList.remove('is-first-item', 'is-last-item'));
    const visibles = filas.filter(f => f.style.display !== 'none');
    if (visibles.length > 0) {
        visibles[0].classList.add('is-first-item');
        visibles[visibles.length - 1].classList.add('is-last-item');
    }
}

// Cambia el modo de vista de productos (grid / list)
function setVista(tipo) {
    vistaProductos = tipo;
    const btnGrid = document.getElementById('btnGrid');
    const btnList = document.getElementById('btnList');
    if (tipo === 'list') {
        btnList?.classList.add('active');
        btnGrid?.classList.remove('active');
    } else {
        btnGrid?.classList.add('active');
        btnList?.classList.remove('active');
    }
    renderProductos(productos);
    filtrarProductos();
}

// Carga servicios desde la API, sincroniza su filtro de categorías y renderiza
async function cargarServicios() {
    try {
        const resp = await fetch(API.servicios);
        const data = await resp.json();
        servicios = ordenarPorIdDesc(data);
        actualizarSelectCategoriasServicio(servicios);
        renderServicios(servicios);
        renderCategorias();
    } catch (e) {
        console.error('Error cargando servicios:', e);
    }
}

// Actualiza los desplegables de filtro y formulario de categorías de servicio con las categorías normalizadas en 3FN
function actualizarSelectCategoriasServicio(servicios) {
    const catSet = new Set();
    const catModalSet = new Set();
    if (Array.isArray(categoriasServicios)) {
        categoriasServicios.forEach(cs => {
            if (cs && cs.nombre && !cs.nombre.toLowerCase().includes('personalizad')) {
                catSet.add(cs.nombre.trim());
                catModalSet.add(cs.nombre.trim());
            }
        });
    }
    if (Array.isArray(servicios)) {
        servicios
            .filter(s => s && s.nombre && !s.nombre.toLowerCase().includes('personalizad'))
            .forEach(s => {
                const cat = (s.categoria || '').trim();
                if (cat) catSet.add(cat);
            });
    }
    const categoriasOrdenadas = Array.from(catSet).sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
    const opcionesHtml = '<option value="">Todas las categorías</option>' +
        categoriasOrdenadas.map(c => `<option value="${escaparHtml(c)}">${escaparHtml(c)}</option>`).join('');
    actualizarOpcionesSelect('filterCategoriaServicio', opcionesHtml);

    const categoriasModalOrdenadas = Array.from(catModalSet).sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
    const opcionesModalHtml = '<option value="">Seleccionar...</option>' +
        categoriasModalOrdenadas.map(c => `<option value="${escaparHtml(c)}">${escaparHtml(c)}</option>`).join('');
    actualizarOpcionesSelect('servCategoria', opcionesModalHtml);
}

// Obtiene la duración en horas de un servicio (maneja registros en horas o heredados en minutos)
function obtenerHorasServicio(s) {
    if (!s) return 1;
    const val = typeof s === 'object' ? Number(s.duracionHoras ?? s.duracionMinutos) : Number(s);
    if (isNaN(val) || val < 1) return 1;
    if (val >= 15) {
        return Math.max(1, Math.round(val / 60));
    }
    return Math.max(1, Math.floor(val));
}

// Formatea la duración para mostrar en las tarjetas (ej: "1 hr" o "2 hrs")
function formatearDuracionServicio(s) {
    const horas = obtenerHorasServicio(s);
    return horas === 1 ? '1 hr' : `${horas} hrs`;
}

// Renderiza tarjetas de servicios en el panel de admin (sin tarjeta de agregar servicio duplicada)
function renderServicios(servicios) {
    const grid = document.getElementById('gridServicios');
    if (!grid) return;
    const iconos = { 'aceite': 'bi-droplet-fill', 'eléctric': 'bi-battery-charging', 'manten': 'bi-gear-fill', 'diagnós': 'bi-speedometer2', 'alineac': 'bi-arrows-angle-expand', 'freno': 'bi-shield-check', 'aire': 'bi-wind', 'combustible': 'bi-fuel-pump-fill', 'refriger': 'bi-thermometer-half', 'motor': 'bi-wrench-adjustable', 'revisión': 'bi-car-front-fill' };
    const cards = servicios
        .filter(s => !s.nombre.toLowerCase().includes('personalizad'))
        .map(s => {
        const key = s.nombre.toLowerCase();
        const iconKey = Object.keys(iconos).find(k => key.includes(k));
        const icono = iconKey ? iconos[iconKey] : 'bi-gear-fill';
        const badge = s.estado === 'Activo' ? 'status-active' : 'status-inactive';
        const iconoEstado = s.estado === 'Activo' ? 'bi-check-circle-fill' : 'bi-pause-circle-fill';
        const imgThumb = s.imagen
            ? `<div class="service-admin-thumb"><img src="${s.imagen}" alt="${s.nombre}"></div>`
            : `<div class="service-admin-thumb service-admin-thumb-empty"><i class="bi ${icono}" aria-hidden="true"></i></div>`;
        return `<div class="col-sm-6 col-xl-4 d-flex serv-item" data-nombre="${s.nombre.toLowerCase()}" data-categoria="${(s.categoria || '').trim().toLowerCase()}" data-estado="${s.estado}" data-precio="${s.precioBase}">
            <div class="service-admin-card h-100 d-flex flex-column w-100">
                ${imgThumb}
                <div class="d-flex align-items-start gap-3 mb-3">
                    <div class="service-icon"><i class="bi ${icono}" aria-hidden="true"></i></div>
                    <div class="flex-grow-1">
                        <h6 class="fw-bold mb-0">${s.nombre}</h6>
                        ${s.categoria ? `<span class="service-category-badge">${s.categoria}</span>` : ''}
                    </div>
                    <span class="status-badge ${badge}" role="status"><i class="bi ${iconoEstado} me-1" aria-hidden="true"></i>${s.estado}</span>
                </div>
                <p class="text-muted small mb-3 flex-grow-1">${s.descripcion || 'Sin descripción.'}</p>
                <div class="d-flex justify-content-between mb-3">
                    <div><small class="text-muted d-block">Precio</small><strong class="text-primary">S/ ${s.precioBase.toFixed(2)}</strong></div>
                    <div><small class="text-muted d-block">Duración</small><strong>${formatearDuracionServicio(s)}</strong></div>
                </div>
                <div class="d-flex gap-2 card-actions">
                    <button class="btn btn-sm btn-outline-primary btn-editar-serv flex-fill" onclick="abrirEditarServicio(${s.id})" title="Editar servicio"><i class="bi bi-pencil me-1" aria-hidden="true"></i>Editar</button>
                    <button class="btn btn-sm btn-outline-danger" onclick="confirmarEliminarServicio(${s.id},'${s.nombre.replace(/'/g, "\\'")}')" title="Eliminar servicio" aria-label="Eliminar servicio ${escaparHtml(s.nombre)}"><i class="bi bi-trash" aria-hidden="true"></i></button>
                </div>
            </div>
        </div>`;
    }).join('');
    grid.innerHTML = cards || '<div class="col-12 text-center py-5 text-muted" role="status"><i class="bi bi-gear display-4 d-block mb-3" aria-hidden="true"></i>No hay servicios. Crea el primero.</div>';
    filtrarServicios();
}

// Filtra la grilla de servicios por búsqueda, categoría (reconocida dinámicamente de las cards), estado y rango de precio
function filtrarServicios() {
    const busqueda = (document.getElementById('searchServicio')?.value || '').toLowerCase().trim();
    const catFiltro = (document.getElementById('filterCategoriaServicio')?.value || '').toLowerCase().trim();
    const estadoFiltro = document.getElementById('filterEstadoServicio')?.value || '';
    const precioFiltro = document.getElementById('filterPrecioServicio')?.value || '';

    let minPrecio = 0;
    let maxPrecio = Infinity;
    if (precioFiltro) {
        if (precioFiltro.includes('+')) {
            minPrecio = parseFloat(precioFiltro) || 400;
        } else if (precioFiltro.includes('-')) {
            const partes = precioFiltro.split('-').map(Number);
            minPrecio = partes[0] || 0;
            maxPrecio = partes[1] || Infinity;
        }
    }

    const items = document.querySelectorAll('#gridServicios .serv-item');
    let visibles = 0;
    items.forEach(item => {
        const nombre = item.dataset.nombre || '';
        const cat = item.dataset.categoria || '';
        const estado = item.dataset.estado || 'Activo';
        const precio = parseFloat(item.dataset.precio || '0');

        const matchBusq = !busqueda || nombre.includes(busqueda);
        const matchCat = !catFiltro || cat === catFiltro || cat.includes(catFiltro);
        const matchEstado = !estadoFiltro || estado === estadoFiltro;
        const matchPrecio = precio >= minPrecio && precio <= maxPrecio;

        const esVisible = matchBusq && matchCat && matchEstado && matchPrecio;
        item.style.setProperty('display', esVisible ? 'flex' : 'none', 'important');
        if (esVisible) visibles++;
    });

    let emptyMsg = document.getElementById('gridServiciosVacio');
    if (visibles === 0 && items.length > 0) {
        if (!emptyMsg) {
            emptyMsg = document.createElement('div');
            emptyMsg.id = 'gridServiciosVacio';
            emptyMsg.className = 'col-12 text-center py-5 text-muted';
            emptyMsg.innerHTML = '<i class="bi bi-search me-2"></i>No se encontraron servicios con los filtros seleccionados.';
            document.getElementById('gridServicios')?.appendChild(emptyMsg);
        } else {
            emptyMsg.style.display = '';
        }
    } else if (emptyMsg) {
        emptyMsg.style.display = 'none';
    }
}
window.filtrarServicios = filtrarServicios;

// Limpia el input de archivo de imagen importada y su campo de texto visible
function limpiarImagenArchivo(tipo) {
    if (tipo === 'prod') {
        const input = document.getElementById('prodImagenArchivo');
        if (input) input.value = '';
        const textoEl = document.getElementById('prodImagenArchivoTexto');
        if (textoEl) textoEl.value = '';
    } else if (tipo === 'serv') {
        const input = document.getElementById('servImagenArchivo');
        if (input) input.value = '';
        const textoEl = document.getElementById('servImagenArchivoTexto');
        if (textoEl) textoEl.value = '';
    } else if (tipo === 'estado') {
        const input = document.getElementById('estadoImagenArchivo');
        if (input) input.value = '';
        const textoEl = document.getElementById('estadoImagenArchivoTexto');
        if (textoEl) textoEl.value = '';
    } else if (tipo === 'respApelacion') {
        const input = document.getElementById('respApelacionImagenArchivo');
        if (input) input.value = '';
        const textoEl = document.getElementById('respApelacionImagenArchivoTexto');
        if (textoEl) textoEl.value = '';
    }
}
window.limpiarImagenArchivo = limpiarImagenArchivo;

// Actualiza el texto visible del archivo seleccionado al importar
function actualizarNombreArchivo(input, tipo) {
    const nombre = (input && input.files && input.files[0]) ? input.files[0].name : '';
    const textoEl = document.getElementById(`${tipo}ImagenArchivoTexto`);
    if (textoEl) {
        textoEl.value = nombre;
    }
}
window.actualizarNombreArchivo = actualizarNombreArchivo;

// Convierte un archivo de imagen seleccionado a Data URL (Base64) de forma local
async function subirArchivoLocal(file) {
    if (!file) return '';
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen'));
        reader.readAsDataURL(file);
    });
}

// Abre modal para crear un nuevo servicio (valida existencia previa de categorías de servicio)
function abrirNuevoServicio() {
    if (!Array.isArray(categoriasServicios) || categoriasServicios.length === 0) {
        mostrarToast('Crea al menos una categoría de servicio antes de agregar servicios', 'error');
        return;
    }
    servicioEdit = null;
    document.getElementById('modalServicioTitulo').innerHTML = '<i class="bi bi-gear-fill me-2" aria-hidden="true"></i>Nuevo Servicio';
    document.getElementById('formServicio').reset();
    limpiarImagenArchivo('serv');
    actualizarSelectCategoriasServicio(typeof servicios !== 'undefined' ? servicios : []);
    document.getElementById('servCategoria').value = '';
    document.getElementById('servDuracion').value = '1';
    document.getElementById('servEstado').value = 'Activo';
    document.getElementById('servImagen').value = '';
    sincronizarSelectPersonalizado('servCategoria');
    sincronizarSelectPersonalizado('servEstado');
    new bootstrap.Modal(document.getElementById('modalServicio')).show();
}

// Carga datos de un servicio y abre modal en modo edición
async function abrirEditarServicio(id) {
    try {
        const resp = await fetch(`${API.servicios}/${id}`);
        if (!resp.ok) {
            throw new Error('Servicio no encontrado');
        }
        const servicio = await resp.json();
        if (!servicio || !servicio.id) {
            throw new Error('Datos de servicio inválidos');
        }
        servicioEdit = id;
        document.getElementById('modalServicioTitulo').innerHTML = '<i class="bi bi-pencil me-2" aria-hidden="true"></i>Editar Servicio';
        document.getElementById('servNombre').value = servicio.nombre || '';
        actualizarSelectCategoriasServicio(typeof servicios !== 'undefined' ? servicios : []);
        const selectCat = document.getElementById('servCategoria');
        const catActual = (servicio.categoria || '').trim();
        if (selectCat && catActual && !Array.from(selectCat.options).some(o => o.value === catActual)) {
            const opt = document.createElement('option');
            opt.value = catActual;
            opt.textContent = catActual;
            selectCat.appendChild(opt);
            reconstruirOpcionesSelectPersonalizado('servCategoria');
        }
        if (selectCat) selectCat.value = catActual;
        document.getElementById('servPrecio').value = servicio.precioBase ?? '';
        document.getElementById('servDuracion').value = obtenerHorasServicio(servicio);
        document.getElementById('servDescripcion').value = servicio.descripcion || '';
        document.getElementById('servEstado').value = servicio.estado || 'Activo';
        document.getElementById('servImagen').value = servicio.imagen || '';
        limpiarImagenArchivo('serv');
        sincronizarSelectPersonalizado('servCategoria');
        sincronizarSelectPersonalizado('servEstado');
        new bootstrap.Modal(document.getElementById('modalServicio')).show();
    } catch (e) {
        console.error(e);
        mostrarToast('Error al cargar el servicio', 'error');
    }
}

// Crea o actualiza un servicio via API
async function guardarServicio() {
    const nombre = document.getElementById('servNombre').value.trim();
    const categoria = document.getElementById('servCategoria').value.trim();
    const precio = parseFloat(document.getElementById('servPrecio').value);
    const duracion = parseInt(document.getElementById('servDuracion').value);
    const desc = document.getElementById('servDescripcion').value.trim();
    const estado = document.getElementById('servEstado').value;
    const urlImagen = document.getElementById('servImagen')?.value.trim() || '';
    const archivoInput = document.getElementById('servImagenArchivo');
    const tieneArchivo = Boolean(archivoInput && archivoInput.files && archivoInput.files.length > 0);

    if (urlImagen && tieneArchivo) {
        mostrarToast('Solo debes seleccionar una opción de imagen: URL o importar imagen local', 'error');
        return;
    }

    if (!nombre || !categoria || isNaN(precio) || isNaN(duracion) || duracion < 1) {
        const msgError = !categoria
            ? 'Selecciona una categoría para el servicio'
            : (duracion < 1 ? 'La duración debe ser al menos de 1 hora' : 'Completa los campos obligatorios');
        mostrarToast(msgError, 'error');
        return;
    }

    let imagen = urlImagen;
    if (tieneArchivo) {
        try {
            imagen = await subirArchivoLocal(archivoInput.files[0]);
        } catch (err) {
            mostrarToast('Error al procesar la imagen importada', 'error');
            return;
        }
    }

    const body = { nombre, categoria, precioBase: precio, duracionMinutos: duracion, descripcion: desc, estado, imagen };
    const url = servicioEdit ? `${API.servicios}/${servicioEdit}` : API.servicios;
    const method = servicioEdit ? 'PUT' : 'POST';
    try {
        const resp = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        if (!resp.ok) {
            const err = await resp.json();
            mostrarToast(err.error || 'Error al guardar', 'error');
            return;
        }
        bootstrap.Modal.getInstance(document.getElementById('modalServicio'))?.hide();
        mostrarToast(servicioEdit ? 'Servicio actualizado' : 'Servicio creado', 'success');
        await cargarServicios();
    } catch (e) {
        mostrarToast('Error de conexión', 'error');
    }
}

// Confirma y elimina un servicio
async function confirmarEliminarServicio(id, nombre) {
    mostrarModalAccion({
        titulo: '¿Confirmar eliminación?',
        mensaje: `¿Eliminar el servicio "${nombre}"?`,
        icono: 'bi-trash3',
        colorIcono: 'red',
        textoBtn: 'Eliminar',
        claseBtn: 'btn-danger',
        onConfirmar: async () => {
            try {
                await fetch(`${API.servicios}/${id}`, { method: 'DELETE' });
                bootstrap.Modal.getInstance(document.getElementById('modalEliminar'))?.hide();
                mostrarToast('Servicio eliminado', 'success');
                await cargarServicios();
            } catch (e) {
                mostrarToast('Error de conexión', 'error');
            }
        }
    });
}

// Ordena las citas mostrando primero la reserva más reciente (LIFO visual por ID descendente)
function ordenarCitasDesc(lista) {
    return ordenarPorIdDesc(lista);
}

// Carga todas las citas y actualiza la tabla y KPI's
async function cargarCitas() {
    try {
        const resp = await fetch(API.citas);
        _todasCitas = ordenarCitasDesc(await resp.json());
        actualizarKPIsCitas(_todasCitas);
        filtrarCitasTabla(false);
    } catch (e) {
        console.error('Error cargando citas:', e);
    }
}

// Comprueba si una fecha (YYYY-MM-DD) pertenece a la semana actual del calendario (Lunes a Domingo)
function fechaEstaSemana(fechaISO) {
    if (!fechaISO) return false;
    const partes = String(fechaISO).substring(0, 10).split('-').map(Number);
    if (partes.length !== 3 || partes.some(Number.isNaN)) return false;
    const fecha = new Date(partes[0], partes[1] - 1, partes[2], 0, 0, 0, 0);
    const hoy = new Date();
    const hoyMid = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 0, 0, 0, 0);
    const dia = hoyMid.getDay(); // 0: Dom, 1: Lun, ..., 6: Sab
    const diffLunes = dia === 0 ? -6 : 1 - dia;
    const inicioSemana = new Date(hoyMid);
    inicioSemana.setDate(hoyMid.getDate() + diffLunes);
    const finSemana = new Date(inicioSemana);
    finSemana.setDate(inicioSemana.getDate() + 6);
    finSemana.setHours(23, 59, 59, 999);
    return fecha >= inicioSemana && fecha <= finSemana;
}

// Control de periodo seleccionado para métricas de Citas ('semana' por defecto, 'mes' o 'anio')
let _periodoKpiCitas = 'semana';

function cambiarPeriodoKpiCitas(periodo) {
    _periodoKpiCitas = periodo;
    const btnSemana = document.getElementById('btnPeriodoCitaSemana');
    const btnMes = document.getElementById('btnPeriodoCitaMes');
    const btnAnio = document.getElementById('btnPeriodoCitaAnio');
    [btnSemana, btnMes, btnAnio].forEach(b => {
        if (b) b.classList.remove('active');
    });
    if (periodo === 'semana' && btnSemana) btnSemana.classList.add('active');
    if (periodo === 'mes' && btnMes) btnMes.classList.add('active');
    if (periodo === 'anio' && btnAnio) btnAnio.classList.add('active');
    actualizarKPIsCitas(_todasCitas);
}
window.cambiarPeriodoKpiCitas = cambiarPeriodoKpiCitas;

// Calcula y actualiza KPIs de citas: pendientes, confirmadas, completadas y canceladas en total de la semana, mes o año
function actualizarKPIsCitas(citas) {
    const lista = citas || [];
    const hoy = new Date();
    const anioActual = hoy.getFullYear();
    const mesActual = hoy.getMonth() + 1;

    let citasFiltradasPeriodo = [];
    let sufijoLabel = 'esta semana';
    let nombrePeriodo = 'Semana';

    if (_periodoKpiCitas === 'anio') {
        sufijoLabel = 'este año';
        nombrePeriodo = 'Año';
        citasFiltradasPeriodo = lista.filter(c => {
            if (!c.fecha) return false;
            const p = c.fecha.split('-');
            return parseInt(p[0], 10) === anioActual;
        });
    } else if (_periodoKpiCitas === 'mes') {
        sufijoLabel = 'este mes';
        nombrePeriodo = 'Mes';
        citasFiltradasPeriodo = lista.filter(c => {
            if (!c.fecha) return false;
            const p = c.fecha.split('-');
            return parseInt(p[0], 10) === anioActual && parseInt(p[1], 10) === mesActual;
        });
    } else {
        // 'semana' por defecto
        sufijoLabel = 'esta semana';
        nombrePeriodo = 'Semana';
        citasFiltradasPeriodo = lista.filter(c => fechaEstaSemana(c.fecha));
    }

    const pendientes  = citasFiltradasPeriodo.filter(c => c.estado === 'Pendiente').length;
    const confirmadas = citasFiltradasPeriodo.filter(c => c.estado === 'Confirmada').length;
    const completadas = citasFiltradasPeriodo.filter(c => c.estado === 'Completada').length;
    const canceladas  = citasFiltradasPeriodo.filter(c => c.estado === 'Cancelada').length;

    const set = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
    };
    set('kpiPendientes', pendientes);
    set('kpiConfirmadas', confirmadas);
    set('kpiCompletadas', completadas);
    set('kpiCanceladas', canceladas);

    const setLabel = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
    };
    setLabel('labelKpiPendientes', `Pendientes (${nombrePeriodo})`);
    setLabel('labelKpiConfirmadas', `Confirmadas ${sufijoLabel}`);
    setLabel('labelKpiCompletadas', `Completadas ${sufijoLabel}`);
    setLabel('labelKpiCanceladas', `Canceladas ${sufijoLabel}`);

    // Badge en sidebar y texto de info muestran el total de citas pendientes globales
    const totalPendientesGlobal = lista.filter(c => c.estado === 'Pendiente').length;
    const badge = document.getElementById('badgePendientes');
    if (badge) badge.textContent = totalPendientesGlobal > 0 ? totalPendientesGlobal : '';
    const info = document.getElementById('infoCitas');
    if (info) info.textContent = `${totalPendientesGlobal} pendientes de confirmar`;
}

// Resuelve el texto de horario para una cita, sincronizando "Por confirmar" con su estado real
function resolverTextoHoraCita(hora, estado) {
    const h = (hora || '').trim();
    if (!h || h.toLowerCase().includes('confirmar')) {
        return (estado === 'Pendiente' || !estado) ? 'Por confirmar' : estado;
    }
    return h;
}

// Renderiza la tabla de citas paginada (10 por página) con acciones condicionales según estado
function renderCitas(citas) {
    const tbody = document.getElementById('tablaCitas');
    if (!tbody) return;
    _citasFiltradas = citas || [];
    if (_citasFiltradas.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted py-4">No hay citas registradas</td></tr>`;
        renderPaginacionCitas(0);
        return;
    }

    const totalPaginas = Math.max(1, Math.ceil(_citasFiltradas.length / CITAS_POR_PAGINA));
    if (_paginaCitasActual > totalPaginas) _paginaCitasActual = totalPaginas;
    if (_paginaCitasActual < 1) _paginaCitasActual = 1;
    const inicio = (_paginaCitasActual - 1) * CITAS_POR_PAGINA;
    const paginaCitas = _citasFiltradas.slice(inicio, inicio + CITAS_POR_PAGINA);

    const estadoBadge = { 'Pendiente': 'status-pending', 'Confirmada': 'status-confirmed', 'Completada': 'status-completed', 'Cancelada': 'status-inactive' };
    tbody.innerHTML = paginaCitas.map(c => {
        const esPersonalizado = (c.servicio?.nombre || c.servicio || '').toLowerCase().includes('personalizad') ||
                                (c.notas && c.notas.toLowerCase().includes('servicio personalizado'));
        const nombreServicio = esPersonalizado ? 'Personalizado' : (c.servicio?.nombre || c.servicio || '');
        const horaDisplay = resolverTextoHoraCita(c.hora, c.estado);
        const tieneMensaje = Boolean(c.notas && c.notas.trim().length > 0);

        let btnOjito = '';
        if (esPersonalizado) {
            btnOjito = `<button type="button" class="btn btn-xs btn-outline-celeste accion-btn" title="Ver detalles de solicitud personalizada" onclick="abrirModalDetallePersonalizado(${c.id}); this.blur();"><i class="bi bi-eye"></i></button>`;
        } else if (tieneMensaje) {
            btnOjito = `<button type="button" class="btn btn-xs btn-outline-celeste accion-btn" title="Ver descripción del problema del cliente" onclick="abrirModalDetalleMensajeCita(${c.id}); this.blur();"><i class="bi bi-eye"></i></button>`;
        } else {
            btnOjito = `<button type="button" class="btn btn-xs btn-outline-celeste accion-btn" disabled title="Sin descripción adicional del cliente"><i class="bi bi-eye"></i></button>`;
        }

        return `
    <tr>
        <td class="text-muted fw-semibold">#S-${String(c.id).padStart(3, '0')}</td>
        <td>
            <div class="fw-semibold">${c.usuario?.nombres || ''} ${c.usuario?.apellidos || ''}</div>
            <div class="text-muted" style="font-size:.72rem">${c.usuario?.telefono || ''}</div>
        </td>
        <td>${nombreServicio}</td>
        <td><div>${horaDisplay}</div><small class="text-muted">${c.fecha || ''}</small></td>
        <td><small>${c.vehiculo || ''}</small></td>
        <td><span class="status-badge ${estadoBadge[c.estado] || ''}">${c.estado}</span></td>
        <td>
            <div class="d-flex gap-1 align-items-center">
                ${btnOjito}
                ${c.estado === 'Pendiente' ? `<button class="btn btn-xs btn-outline-success accion-btn" title="Confirmar" onclick="cambiarEstadoCita(${c.id},'Confirmada')"><i class="bi bi-check-lg"></i></button>` : ''}
                ${c.estado === 'Confirmada' ? `<button class="btn btn-xs btn-outline-success accion-btn" title="Marcar como completada" onclick="cambiarEstadoCita(${c.id},'Completada')"><i class="bi bi-check2-all"></i></button>` : ''}
                ${c.estado !== 'Cancelada' && c.estado !== 'Completada' ? `<button class="btn btn-xs btn-outline-danger accion-btn" title="Cancelar" onclick="cambiarEstadoCita(${c.id},'Cancelada')"><i class="bi bi-x"></i></button>` : ''}
            </div>
        </td>
    </tr>`;
    }).join('');
    renderPaginacionCitas(_citasFiltradas.length);
}

// Extrae campos estructurados de las notas guardadas en una solicitud de servicio personalizado
function parsearNotasPersonalizado(notas) {
    if (!notas) return {};
    const getVal = (label) => {
        const regex = new RegExp(`(?:${label})\\s*:\\s*([^\\n]+)`, 'i');
        const match = notas.match(regex);
        return match ? match[1].trim() : '';
    };

    let desc = '';
    const descMatch = notas.match(/Descripción\s*:\s*([\s\S]*?)(?=(?:Contacto preferido|$))/i);
    if (descMatch) {
        desc = descMatch[1].trim();
    } else {
        desc = getVal('Descripción');
    }

    if (!desc && notas.trim() && !notas.includes(':')) {
        desc = notas.replace(/Solicitud de servicio personalizado\.?/gi, '').trim();
    }

    return {
        tipoVehiculo: getVal('Tipo'),
        kilometraje: getVal('Kilometraje'),
        areas: getVal('Áreas afectadas') || getVal('Areas afectadas') || getVal('Área') || getVal('Area'),
        cuando: getVal('Ocurre') || getVal('¿Cuándo ocurre el problema\\?') || getVal('Cuando ocurre'),
        urgencia: getVal('Urgencia'),
        descripcion: desc,
        contactoPref: getVal('Contacto preferido') || getVal('Contacto')
    };
}

// Abre el modal con la descripción del problema / mensaje enviado por el cliente para citas estándar
function abrirModalDetalleMensajeCita(id) {
    const cita = _todasCitas.find(c => Number(c.id) === Number(id));
    if (!cita) return;

    const elCodigo = document.getElementById('detMensajeCitaCodigo');
    if (elCodigo) elCodigo.textContent = `#S-${String(cita.id).padStart(3, '0')}`;

    const nombreCliente = `${cita.usuario?.nombres || ''} ${cita.usuario?.apellidos || ''}`.trim() || 'Cliente';
    const vehiculo = cita.vehiculo || 'Vehículo';

    const elCliente = document.getElementById('detMensajeCitaCliente');
    if (elCliente) elCliente.textContent = `${nombreCliente} • ${vehiculo}`;

    const elServicio = document.getElementById('detMensajeCitaServicio');
    if (elServicio) elServicio.textContent = cita.servicio?.nombre || cita.servicio || 'Servicio General';

    const horaDisplay = resolverTextoHoraCita(cita.hora, cita.estado);
    const elFechaHora = document.getElementById('detMensajeCitaFechaHora');
    if (elFechaHora) elFechaHora.textContent = `${cita.fecha || ''} ${horaDisplay ? '(' + horaDisplay + ')' : ''}`.trim() || '—';

    const elVehiculo = document.getElementById('detMensajeCitaVehiculo');
    if (elVehiculo) elVehiculo.textContent = vehiculo;

    const elTel = document.getElementById('detMensajeCitaTelefono');
    if (elTel) elTel.textContent = cita.usuario?.telefono || 'No registrado';

    const elTexto = document.getElementById('detMensajeCitaTexto');
    if (elTexto) {
        const texto = (cita.notas && cita.notas.trim()) ? cita.notas.trim() : 'Sin descripción adicional.';
        elTexto.textContent = texto;
    }

    const modalEl = document.getElementById('modalDetalleMensajeCita');
    if (modalEl && typeof bootstrap !== 'undefined') {
        const modal = bootstrap.Modal.getInstance(modalEl) || new bootstrap.Modal(modalEl);
        modal.show();
    }
}

// Abre el modal con los detalles adicionales de una solicitud de servicio personalizado
function abrirModalDetallePersonalizado(id) {
    const cita = _todasCitas.find(c => Number(c.id) === Number(id));
    if (!cita) return;

    const elCodigo = document.getElementById('detCitaCodigo');
    if (elCodigo) elCodigo.textContent = `#S-${String(cita.id).padStart(3, '0')}`;

    const elCliente = document.getElementById('detCitaCliente');
    if (elCliente) {
        const nombreCliente = `${cita.usuario?.nombres || ''} ${cita.usuario?.apellidos || ''}`.trim() || 'Cliente';
        const vehiculo = cita.vehiculo || 'Vehículo';
        elCliente.textContent = `${nombreCliente} • ${vehiculo}`;
    }

    const tel = cita.usuario?.telefono || 'No registrado';
    const elTel = document.getElementById('detCitaTelefono');
    if (elTel) elTel.textContent = tel;

    const parsed = parsearNotasPersonalizado(cita.notas || '');

    const elTipo = document.getElementById('detCitaTipoVehiculo');
    if (elTipo) elTipo.textContent = parsed.tipoVehiculo || 'No especificado';

    const elKm = document.getElementById('detCitaKm');
    if (elKm) elKm.textContent = parsed.kilometraje || 'No especificado';

    const elAreas = document.getElementById('detCitaAreas');
    if (elAreas) {
        if (parsed.areas && parsed.areas !== 'No especificado') {
            const lista = parsed.areas.split(',').map(a => a.trim()).filter(Boolean);
            elAreas.innerHTML = lista.map(a => `<span class="badge bg-light text-primary border border-primary-subtle fw-semibold px-2 py-1"><i class="bi bi-check2-circle me-1"></i>${a}</span>`).join('');
        } else {
            elAreas.innerHTML = '<span class="badge bg-light text-muted border px-2 py-1">No especificado</span>';
        }
    }

    const elCuando = document.getElementById('detCitaCuando');
    if (elCuando) elCuando.textContent = parsed.cuando || 'No especificado';

    const elUrg = document.getElementById('detCitaUrgencia');
    if (elUrg) {
        const urgLower = (parsed.urgencia || '').toLowerCase();
        if (urgLower.includes('alta') || urgLower.includes('urgente')) {
            elUrg.innerHTML = '<span class="badge bg-danger px-2 py-1"><i class="bi bi-exclamation-triangle-fill me-1"></i>Urgente</span>';
        } else if (urgLower.includes('media') || urgLower.includes('semana')) {
            elUrg.innerHTML = '<span class="badge bg-warning text-dark px-2 py-1"><i class="bi bi-clock me-1"></i>Esta semana</span>';
        } else if (urgLower.includes('baja') || urgLower.includes('esperar')) {
            elUrg.innerHTML = '<span class="badge bg-success px-2 py-1"><i class="bi bi-check-circle me-1"></i>Puede esperar</span>';
        } else {
            elUrg.innerHTML = `<span class="badge bg-secondary px-2 py-1">${parsed.urgencia || 'No especificado'}</span>`;
        }
    }

    const elDesc = document.getElementById('detCitaDescripcion');
    if (elDesc) elDesc.textContent = parsed.descripcion || 'Sin descripción adicional.';

    const elPref = document.getElementById('detCitaContactoPref');
    if (elPref) {
        const prefLower = (parsed.contactoPref || '').toLowerCase();
        if (prefLower.includes('whats')) {
            elPref.innerHTML = '<span class="badge bg-success-subtle text-success border border-success-subtle fw-semibold px-2 py-1"><i class="bi bi-whatsapp me-1"></i>WhatsApp</span>';
        } else if (prefLower.includes('llama') || prefLower.includes('tel')) {
            elPref.innerHTML = '<span class="badge bg-primary-subtle text-primary border border-primary-subtle fw-semibold px-2 py-1"><i class="bi bi-telephone-fill me-1"></i>Llamada telefónica</span>';
        } else if (prefLower.includes('email') || prefLower.includes('correo')) {
            elPref.innerHTML = '<span class="badge bg-info-subtle text-info-emphasis border border-info-subtle fw-semibold px-2 py-1"><i class="bi bi-envelope-fill me-1"></i>Correo electrónico</span>';
        } else {
            elPref.innerHTML = `<span class="badge bg-light text-dark border px-2 py-1">${parsed.contactoPref || 'No especificado'}</span>`;
        }
    }

    abrirModal('modalDetallePersonalizado');
}

// Renderiza botones de paginación numerados de 1 en 1 reutilizando el estilo unificado de citas
function renderBotonesPaginacion(contenedorId, totalRegistros, porPagina, paginaActual, fnNavegacion) {
    const cont = document.getElementById(contenedorId);
    if (!cont) return;
    if (!totalRegistros || totalRegistros === 0) {
        cont.innerHTML = '';
        return;
    }
    const totalPaginas = Math.max(1, Math.ceil(totalRegistros / porPagina));
    let html = '';
    for (let i = 1; i <= totalPaginas; i++) {
        const activo = i === paginaActual ? 'active' : '';
        html += `<button type="button" class="btn-paginacion-citas ${activo}" onclick="${fnNavegacion}(${i})">${i}</button>`;
    }
    cont.innerHTML = html;
}

// Renderiza los números de página crecientes de 1 en 1 a la derecha del resumen de citas
function renderPaginacionCitas(totalRegistros) {
    renderBotonesPaginacion('paginacionCitas', totalRegistros, CITAS_POR_PAGINA, _paginaCitasActual, 'irAPaginaCitas');
}

// Cambia a la página seleccionada en la tabla de citas
function irAPaginaCitas(pagina) {
    _paginaCitasActual = pagina;
    renderCitas(_citasFiltradas);
}

// Determina si la fecha (y hora límite si corresponde al día actual) de una cita ya expiró
function esCitaExpirada(cita) {
    if (!cita || !cita.fecha) return false;
    const partes = String(cita.fecha).substring(0, 10).split('-').map(Number);
    if (partes.length !== 3 || partes.some(Number.isNaN)) return false;

    const hoy = new Date();
    const fechaCita = new Date(partes[0], partes[1] - 1, partes[2]);
    const fechaHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());

    if (fechaCita < fechaHoy) return true;
    if (fechaCita.getTime() === fechaHoy.getTime() && cita.hora) {
        const coincidencias = String(cita.hora).match(/\b(\d{1,2}):(\d{2})\b/g);
        if (coincidencias && coincidencias.length > 0) {
            const [hh, mm] = coincidencias[coincidencias.length - 1].split(':').map(Number);
            if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
                const limite = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), hh, mm, 0, 0);
                return hoy > limite;
            }
        }
    }
    return false;
}

// Calcula el instante exacto (+1 minuto tras finalizar la hora de la cita) para habilitar el estado Completada
function obtenerLimiteFinalizacionCita(cita) {
    if (!cita || !cita.fecha) return null;
    const partes = String(cita.fecha).substring(0, 10).split('-').map(Number);
    if (partes.length !== 3 || partes.some(Number.isNaN)) return null;

    const [anio, mes, dia] = partes;
    if (cita.hora) {
        const coincidencias = String(cita.hora).match(/\b(\d{1,2}):(\d{2})\b/g);
        if (coincidencias && coincidencias.length > 0) {
            const [hh, mm] = coincidencias[coincidencias.length - 1].split(':').map(Number);
            if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
                return new Date(anio, mes - 1, dia, hh, mm + 1, 0, 0);
            }
        }
    }
    return new Date(anio, mes - 1, dia + 1, 0, 0, 0, 0);
}

// Indica si ya pasó el horario programado (+1 minuto) para poder completar la cita
function haFinalizadoHorarioCita(cita) {
    const limite = obtenerLimiteFinalizacionCita(cita);
    return limite ? new Date() >= limite : false;
}

// Valida reglas de fecha/horario y solicita confirmación mediante modal antes de cambiar el estado de la cita
function cambiarEstadoCita(id, nuevoEstado) {
    const cita = _todasCitas.find(c => Number(c.id) === Number(id));
    const expirada = esCitaExpirada(cita);
    // Si la cita está pendiente y su fecha ya expiró, no se puede aceptar/confirmar; solo cancelar
    if (expirada && nuevoEstado !== 'Cancelada' && (!cita || cita.estado === 'Pendiente' || nuevoEstado === 'Confirmada')) {
        mostrarToast('La fecha solicitada ya expiró. Solo puedes cancelar esta cita.', 'warning');
        return;
    }
    // Solo permite marcar como Completada una vez pasado el horario programado (+1 min)
    if (nuevoEstado === 'Completada' && cita && !haFinalizadoHorarioCita(cita)) {
        const limite = obtenerLimiteFinalizacionCita(cita);
        const hhmm = limite ? `${String(limite.getHours()).padStart(2, '0')}:${String(limite.getMinutes()).padStart(2, '0')}` : '';
        const fechaTexto = limite ? `${String(limite.getDate()).padStart(2, '0')}-${String(limite.getMonth() + 1).padStart(2, '0')}-${limite.getFullYear()}` : '';
        const mensajeHorario = (hhmm && fechaTexto)
            ? `Aún no culmina la fecha y hora de la cita.\nPodrás completarla a partir de las\n${hhmm} del ${fechaTexto}.`
            : 'Aún no culmina la fecha y hora de la cita.';
        mostrarToast(mensajeHorario, 'warning');
        return;
    }

    const codigoCita = `<strong class="text-nowrap">#S-${String(id).padStart(3, '0')}</strong>`;
    const clienteNombre = escaparHtml(`${cita?.usuario?.nombres || ''} ${cita?.usuario?.apellidos || ''}`.trim());
    const clienteLinea = clienteNombre ? `de <strong>${clienteNombre}</strong>?<br>` : '?<br>';

    const configPorEstado = {
        Confirmada: {
            titulo: '¿Confirmar cita?',
            mensaje: `¿Seguro que deseas confirmar la cita ${codigoCita}<br>${clienteLinea}Esta acción no se podrá deshacer.`,
            icono: 'bi-check2-circle',
            colorIcono: 'green',
            textoBtn: 'Sí, confirmar',
            claseBtn: 'btn-success',
            textoBtnCancelar: 'Cancelar'
        },
        Completada: {
            titulo: '¿Completar cita?',
            mensaje: `¿Seguro que deseas completar la cita ${codigoCita}<br>${clienteLinea}Esta acción no se podrá deshacer.`,
            icono: 'bi-check2-all',
            colorIcono: 'blue',
            textoBtn: 'Sí, completar',
            claseBtn: 'btn-primary',
            textoBtnCancelar: 'Cancelar'
        },
        Cancelada: {
            titulo: '¿Cancelar cita?',
            mensaje: `¿Seguro que deseas cancelar la cita ${codigoCita}<br>${clienteLinea}Esta acción no se podrá deshacer.`,
            icono: 'bi-calendar-x',
            colorIcono: 'red',
            textoBtn: 'Sí, cancelar',
            claseBtn: 'btn-danger',
            textoBtnCancelar: 'Volver',
            mostrarCamposEstado: true,
            labelMotivo: 'Motivo de cancelación',
            placeholderMotivo: 'Describe la razón de la cancelación de la cita...',
            esRojo: true
        }
    };

    const cfg = configPorEstado[nuevoEstado];
    if (!cfg) {
        ejecutarCambioEstadoCita(id, nuevoEstado, expirada);
        return;
    }

    mostrarModalAccion({
        ...cfg,
        onConfirmar: () => ejecutarCambioEstadoCita(id, nuevoEstado, expirada)
    });
}

// Envía la actualización confirmada de estado de la cita al backend y refresca la vista
async function ejecutarCambioEstadoCita(id, nuevoEstado, expirada) {
    const btn = document.getElementById('btnConfirmarEliminar');
    if (btn) btn.disabled = true;
    try {
        let payload = { estado: nuevoEstado };
        if (nuevoEstado === 'Cancelada') {
            const motivo = (document.getElementById('textoMotivoEstado')?.value || '').trim();
            let imagenEvidencia = '';
            const fileInput = document.getElementById('estadoImagenArchivo');
            if (fileInput && fileInput.files && fileInput.files.length > 0) {
                try {
                    imagenEvidencia = await subirArchivoLocal(fileInput.files[0]);
                } catch (err) {
                    mostrarToast('Error al procesar la imagen de evidencia', 'error');
                    return;
                }
            }
            const sesion = (typeof obtenerSesion === 'function') ? obtenerSesion() : null;
            const nombreAdmin = sesion ? `${sesion.nombres || ''} ${sesion.apellidos || ''}`.trim() : 'Administrador';
            payload.motivoCancelacion = motivo;
            payload.evidenciaCancelacion = imagenEvidencia;
            payload.canceladoPor = `${nombreAdmin} (Administrador)`;
        }

        const resp = await fetch(`${API.citas}/${id}/estado`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        bootstrap.Modal.getInstance(document.getElementById('modalEliminar'))?.hide();
        limpiarImagenArchivo('estado');
        if (!resp.ok) {
            const errData = await resp.json().catch(() => ({}));
            mostrarToast(errData.error || 'Error al actualizar la cita', resp.status === 400 ? 'warning' : 'error');
            return;
        }
        if (nuevoEstado === 'Cancelada') {
            mostrarToast(expirada ? 'Cita cancelada por fecha expirada' : 'Cita cancelada correctamente', 'success');
        } else {
            mostrarToast(`Cita marcada como ${nuevoEstado}`, 'success');
        }
        await cargarCitas();
    } catch (e) {
        console.error('Error al cambiar estado de cita:', e);
        bootstrap.Modal.getInstance(document.getElementById('modalEliminar'))?.hide();
        mostrarToast('Error de conexión', 'error');
    } finally {
        if (btn) btn.disabled = false;
    }
}

// Filtra las citas mostradas en la tabla por búsqueda, estado y fecha
function filtrarCitasTabla(resetPagina = true) {
    const busqueda = (document.getElementById('filtroCitas')?.value || '').toLowerCase();
    const estadoFiltro = document.getElementById('filtroEstadoCita')?.value || '';
    const fechaFiltro = document.getElementById('filtroFechaCita')?.value || '';
    const hayFiltro = Boolean(busqueda || estadoFiltro || fechaFiltro);
    if (resetPagina) {
        _paginaCitasActual = 1;
    }
    const filtradas = hayFiltro ? _todasCitas.filter(c => {
        const cliente = `${c.usuario?.nombres || ''} ${c.usuario?.apellidos || ''}`.toLowerCase();
        const esPers = (c.servicio?.nombre || c.servicio || '').toLowerCase().includes('personalizad') ||
                       (c.notas && c.notas.toLowerCase().includes('servicio personalizado'));
        const servicio = (esPers ? 'personalizado' : (c.servicio?.nombre || '')).toLowerCase();
        const matchBusq = !busqueda || cliente.includes(busqueda) || servicio.includes(busqueda);
        const matchEstado = !estadoFiltro || c.estado === estadoFiltro;
        const matchFecha = !fechaFiltro || String(c.fecha) === fechaFiltro;
        return matchBusq && matchEstado && matchFecha;
    }) : _todasCitas;
    renderCitas(filtradas);
    const info = document.getElementById('infoPaginacionCitas');
    if (info) {
        info.textContent = hayFiltro ? `Mostrando ${filtradas.length} de ${_todasCitas.length} citas` : 'Mostrando todas las citas';
    }
}

// Cierra todos los selects desplegados (tanto inline como portales en body)
function cerrarTodosSelectsPersonalizados() {
    document.querySelectorAll('.custom-select-wrapper.open').forEach(w => {
        w.classList.remove('open');
        w.querySelector('.custom-select-trigger')?.setAttribute('aria-expanded', 'false');
    });
    document.querySelectorAll('.custom-select-menu-portal.open').forEach(m => {
        m.classList.remove('open');
    });
}

// Elimina menús portales de un propietario dado (ej. al re-renderizar o cerrar modal)
function limpiarPortalesSelect(owner) {
    document.querySelectorAll(`.custom-select-menu-portal[data-portal-owner="${owner}"]`).forEach(m => m.remove());
}

// Resuelve el elemento <select> a partir de su ID o referencia directa
function resolverElementoSelect(selectTarget) {
    return typeof selectTarget === 'string' ? document.getElementById(selectTarget) : selectTarget;
}

// Posiciona un menú portal sobre la pantalla alineado con su botón disparador
function posicionarMenuPortal(trigger, menu) {
    const rect = trigger.getBoundingClientRect();
    menu.style.left = `${rect.left}px`;
    menu.style.width = `${rect.width}px`;
    menu.classList.add('open');

    const espacioAbajo = window.innerHeight - rect.bottom - 12;
    const espacioArriba = rect.top - 12;
    const desplegarAbajo = espacioAbajo >= 150 || espacioAbajo >= espacioArriba;
    const altoMax = Math.min(240, Math.max(120, desplegarAbajo ? espacioAbajo : espacioArriba));
    menu.style.maxHeight = `${altoMax}px`;

    if (desplegarAbajo) {
        menu.style.top = `${rect.bottom + 2}px`;
    } else {
        const topPos = Math.max(8, rect.top - menu.offsetHeight - 2);
        menu.style.top = `${topPos}px`;
    }
}

// Sincroniza el estado visual de un select personalizado con el <select> nativo
function sincronizarSelectPersonalizado(selectTarget) {
    const select = resolverElementoSelect(selectTarget);
    const refs = select?._customRefs;
    const wrapper = refs?.wrapper || select?.closest('.custom-select-wrapper');
    const menu = refs?.menu || wrapper?.querySelector('.custom-select-menu');
    if (!select || !wrapper || !menu) return;
    const texto = wrapper.querySelector('.custom-select-label');
    const opcionActual = select.options[select.selectedIndex];
    if (texto) texto.textContent = opcionActual ? opcionActual.textContent : '';
    menu.querySelectorAll('.custom-select-option').forEach(li => {
        const activa = li.dataset.value === select.value;
        li.classList.toggle('selected', activa);
        li.setAttribute('aria-selected', activa ? 'true' : 'false');
    });
}

// Reconstruye la lista de opciones del menú personalizado cuando cambia dinámicamente el <select>
function reconstruirOpcionesSelectPersonalizado(selectTarget) {
    const select = resolverElementoSelect(selectTarget);
    const refs = select?._customRefs;
    const wrapper = refs?.wrapper || select?.closest('.custom-select-wrapper');
    const menu = refs?.menu || wrapper?.querySelector('.custom-select-menu');
    const trigger = refs?.trigger || wrapper?.querySelector('.custom-select-trigger');
    if (!select || !wrapper || !menu || !trigger) return;

    menu.innerHTML = '';
    Array.from(select.options).forEach(opt => {
        const li = document.createElement('li');
        li.className = 'custom-select-option';
        li.setAttribute('role', 'option');
        li.dataset.value = opt.value;
        li.textContent = opt.textContent;
        li.addEventListener('click', e => {
            e.stopPropagation();
            if (select.value !== opt.value) {
                select.value = opt.value;
                select.dispatchEvent(new Event('change', { bubbles: true }));
            }
            sincronizarSelectPersonalizado(select);
            cerrarTodosSelectsPersonalizados();
        });
        menu.appendChild(li);
    });
    sincronizarSelectPersonalizado(select);
}

// Reemplaza visualmente un <select> por un desplegable con esquinas redondeadas manteniendo el <select> sincronizado
function iniciarSelectPersonalizado(selectTarget, opciones = {}) {
    const select = resolverElementoSelect(selectTarget);
    if (!select || select.dataset.customInit === 'true') return;
    select.dataset.customInit = 'true';

    const usarPortal = Boolean(opciones.portal);
    const wrapper = document.createElement('div');
    wrapper.className = `custom-select-wrapper${opciones.wrapperClass ? ' ' + opciones.wrapperClass : ''}`;
    select.parentNode.insertBefore(wrapper, select);
    wrapper.appendChild(select);
    select.classList.add('custom-select-native');
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'custom-select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.innerHTML = '<span class="custom-select-label"></span><i class="bi bi-chevron-down custom-select-arrow"></i>';

    const menu = document.createElement('ul');
    menu.className = `custom-select-menu${usarPortal ? ' custom-select-menu-portal' : ''}`;
    menu.setAttribute('role', 'listbox');
    if (usarPortal && opciones.portalOwner) {
        menu.dataset.portalOwner = opciones.portalOwner;
    }

    select._customRefs = { wrapper, trigger, menu, portal: usarPortal };
    wrapper.appendChild(trigger);
    if (usarPortal) {
        document.body.appendChild(menu);
    } else {
        wrapper.appendChild(menu);
    }
    reconstruirOpcionesSelectPersonalizado(select);

    trigger.addEventListener('click', e => {
        e.stopPropagation();
        const abierto = wrapper.classList.contains('open');
        cerrarTodosSelectsPersonalizados();
        if (!abierto) {
            wrapper.classList.add('open');
            trigger.setAttribute('aria-expanded', 'true');
            if (usarPortal) {
                posicionarMenuPortal(trigger, menu);
            }
        }
    });

    trigger.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
            cerrarTodosSelectsPersonalizados();
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            const delta = e.key === 'ArrowDown' ? 1 : -1;
            const nextIdx = Math.max(0, Math.min(select.options.length - 1, select.selectedIndex + delta));
            if (nextIdx !== select.selectedIndex) {
                select.selectedIndex = nextIdx;
                select.dispatchEvent(new Event('change', { bubbles: true }));
                sincronizarSelectPersonalizado(select);
            }
        }
    });

    select.addEventListener('change', () => sincronizarSelectPersonalizado(select));

    if (!document.body.dataset.customSelectListeners) {
        document.body.dataset.customSelectListeners = 'true';
        document.addEventListener('click', e => {
            if (!e.target.closest('.custom-select-wrapper') && !e.target.closest('.custom-select-menu')) {
                cerrarTodosSelectsPersonalizados();
            }
        });
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape') {
                cerrarTodosSelectsPersonalizados();
            }
        });
        window.addEventListener('resize', cerrarTodosSelectsPersonalizados);
        document.addEventListener('scroll', e => {
            if (!e.target?.closest?.('.custom-select-menu')) {
                cerrarTodosSelectsPersonalizados();
            }
        }, true);
    }
}

// Limpia los filtros de la tabla de citas y restaura la vista completa
function limpiarFiltrosCitas() {
    const f1 = document.getElementById('filtroCitas');
    const f2 = document.getElementById('filtroEstadoCita');
    const f3 = document.getElementById('filtroFechaCita');
    if (f1) f1.value = '';
    if (f2) f2.value = '';
    if (f3) f3.value = '';
    sincronizarSelectPersonalizado('filtroEstadoCita');
    _paginaCitasActual = 1;
    renderCitas(_todasCitas);
    const info = document.getElementById('infoPaginacionCitas');
    if (info) info.textContent = 'Mostrando todas las citas';
}

// Carga todos los usuarios (clientes) ordenados del último registrado al primero y las compras asociadas
async function cargarClientes() {
    try {
        const resp = await fetch(API.usuarios);
        _todosClientes = ordenarCitasDesc(await resp.json());
        const respCompras = await fetch(API.compras);
        _todasCompras = respCompras.ok ? await respCompras.json() : [];
        _paginaClientesActual = 1;
        renderClientes(obtenerClientesFiltrados());
    } catch (e) {
        console.error('Error cargando clientes:', e);
    }
}

// Calcula el gasto total de un cliente (compras entregadas + citas completadas)
function calcularGastoCliente(idCliente) {
    const gastoCompras = _todasCompras.filter(c => c.usuario?.id === idCliente && c.estado === 'Entregado').reduce((acc, c) => acc + (c.total || 0), 0);
    const gastoCitas = _todasCitas.filter(c => c.usuario?.id === idCliente && c.servicio?.precioBase && c.estado === 'Completada').reduce((acc, c) => acc + c.servicio.precioBase, 0);
    return gastoCompras + gastoCitas;
}

// Obtiene el rol base con el que fue creada la cuenta (el rol más alto en la jerarquía: gerente > administrador > cliente)
function obtenerRolCreado(usuario) {
    if (!usuario) return 'cliente';
    if (usuario.rolBase) return String(usuario.rolBase).toLowerCase();
    const roles = Array.isArray(usuario.roles)
        ? usuario.roles.map(r => (typeof r === 'string' ? r : (r.nombre || '')).toLowerCase())
        : (usuario.nombresRoles || []).map(r => String(r).toLowerCase());
    if (roles.includes('gerente') || usuario.rol === 'gerente') return 'gerente';
    if (roles.includes('administrador') || usuario.rol === 'administrador') return 'administrador';
    return 'cliente';
}

// Determina si el usuario logueado tiene permisos para inhabilitar o habilitar la cuenta de un cliente
function puedeModificarEstadoCliente(cliente) {
    const sesion = obtenerSesion();
    if (!sesion || !cliente) return false;

    // Un usuario nunca puede inhabilitar su propia cuenta
    if (Number(sesion.id) === Number(cliente.id)) return false;

    const rolCreadoSesion = obtenerRolCreado(sesion);
    const rolCreadoCliente = obtenerRolCreado(cliente);

    // Un usuario con cuenta creada como gerente no podrá inhabilitar a otro gerente, solo a administrador o cliente
    if (rolCreadoSesion === 'gerente') {
        return rolCreadoCliente !== 'gerente';
    }

    // Un usuario con cuenta creada como administrador no podrá inhabilitar a un gerente o administrador, solo clientes
    if (rolCreadoSesion === 'administrador') {
        return rolCreadoCliente === 'cliente';
    }

    return false;
}

let _filtroApelacionActivo = false;
let _clienteApelacionActual = null;

// Renderiza la tabla de clientes con paginación y acciones (ver compras, inhabilitar/habilitar)
function renderClientes(clientes) {
    const tbody = document.getElementById('tablaClientes');
    if (!tbody) return;
    const info = document.getElementById('infoClientes');
    if (info) {
        if (_filtroApelacionActivo) {
            info.textContent = `${clientes.length} de ${_todosClientes.length} clientes (apelaciones pendientes)`;
        } else if (_filtroEstadoCompra) {
            info.textContent = `${clientes.length} de ${_todosClientes.length} clientes (${_filtroEstadoCompra.toLowerCase()})`;
        } else {
            info.textContent = `${clientes.length} clientes en total`;
        }
    }
    actualizarBotonesFiltroCompras();
    if (clientes.length === 0) {
        const msjVacio = _filtroApelacionActivo 
            ? 'No hay clientes con apelaciones pendientes de revisión'
            : (_filtroEstadoCompra ? 'No hay clientes con última compra en estado "' + _filtroEstadoCompra + '"' : 'No hay clientes registrados');
        tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted py-4">${msjVacio}</td></tr>`;
        renderPaginacionClientes(clientes);
        return;
    }
    const totalPaginas = Math.max(1, Math.ceil(clientes.length / CLIENTES_POR_PAGINA));
    if (_paginaClientesActual > totalPaginas) _paginaClientesActual = totalPaginas;
    const inicio = (_paginaClientesActual - 1) * CLIENTES_POR_PAGINA;
    const paginaClientes = clientes.slice(inicio, inicio + CLIENTES_POR_PAGINA);
    tbody.innerHTML = paginaClientes.map((c, i) => {
        const citasCliente = _todasCitas.filter(cita => cita.usuario?.id === c.id);
        const numCitas = citasCliente.length;
        const ultimaCita = citasCliente.length > 0 ? citasCliente.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))[0].fecha : '—';
        const gastoTotal = calcularGastoCliente(c.id);

        const puedeModificar = puedeModificarEstadoCliente(c);
        const esInactivo = (c.estado || 'Activo') === 'Inactivo';
        const tieneApelacionPendiente = esInactivo && (c.estadoApelacion || '').toUpperCase() === 'PENDIENTE';
        const badgeClase = esInactivo ? 'status-inactive' : 'status-active';
        const textoEstado = esInactivo ? 'Inactivo' : 'Activo';

        // Botón de Apelación / Notificación en columna de acción (a la izquierda de compras)
        const btnApelacion = esInactivo ? `
            <button class="btn btn-sm btn-outline-celeste btn-accion-apelacion position-relative me-1" 
                    title="${tieneApelacionPendiente ? 'Evaluar apelación pendiente del cliente' : 'Ver caso de inhabilitación / apelación'}" 
                    onclick="abrirModalApelacionAdmin(${c.id})">
                <i class="bi bi-chat-left-text"></i>
                ${tieneApelacionPendiente ? '<span class="position-absolute top-0 start-100 translate-middle p-1 bg-danger border border-light rounded-circle"><span class="visually-hidden">Apelación pendiente</span></span>' : ''}
            </button>
        ` : `
            <button class="btn btn-sm btn-outline-secondary btn-accion-apelacion me-1 opacity-50" 
                    title="Función disponible cuando la cuenta esté inhabilitada" disabled>
                <i class="bi bi-chat-left-text"></i>
            </button>
        `;

        const btnEstado = puedeModificar ? `
            <button class="btn btn-sm ${esInactivo ? 'btn-outline-success' : 'btn-outline-danger'}" 
                    title="${esInactivo ? 'Habilitar usuario' : 'Inhabilitar usuario'}" 
                    onclick="confirmarCambiarEstadoCliente(${c.id}, '${(c.nombres + ' ' + c.apellidos).replace(/'/g, "\\'")}', '${c.estado || 'Activo'}')">
                <i class="bi ${esInactivo ? 'bi-person-check' : 'bi-person-x'}"></i>
            </button>
        ` : '';

        return `<tr>
            <td class="text-muted fw-semibold">#C-${String(c.id).padStart(3, '0')}</td>
            <td>
                <div class="fw-semibold">${c.nombres} ${c.apellidos}</div>
                <small class="text-muted">${c.email || ''}</small>
            </td>
            <td><small>${c.telefono || '—'}</small></td>
            <td>${numCitas}</td>
            <td>S/ ${gastoTotal.toFixed(2)}</td>
            <td><small>${ultimaCita}</small></td>
            <td><span class="status-badge ${badgeClase}">${textoEstado}</span></td>
            <td>
                ${btnApelacion}
                <button class="btn btn-sm btn-outline-celeste btn-compras-cliente me-1" title="Ver compras" onclick="verComprasCliente(${c.id}, '${(c.nombres + ' ' + c.apellidos).replace(/'/g, "\\'")}')"><i class="bi bi-bag"></i></button>
                ${btnEstado}
            </td>
        </tr>`;
    }).join('');
    renderPaginacionClientes(clientes);
}

// Genera los controles de paginación para la lista de clientes a la derecha del buscador con estilo unificado
function renderPaginacionClientes(clientes) {
    renderBotonesPaginacion('paginacionClientes', (clientes || []).length, CLIENTES_POR_PAGINA, _paginaClientesActual, 'irAPaginaClientes');
}

// Obtiene los clientes filtrados según el texto buscado, filtro de apelación pendiente o filtro de última compra
function obtenerClientesFiltrados() {
    const busqueda = (document.getElementById('searchCliente')?.value || '').toLowerCase().trim();
    let lista = _todosClientes.filter(c => {
        if (busqueda) {
            const nombre = `${c.nombres || ''} ${c.apellidos || ''}`.toLowerCase();
            const tel = (c.telefono || '').toLowerCase();
            const email = (c.email || '').toLowerCase();
            const matchBusq = nombre.includes(busqueda) || tel.includes(busqueda) || email.includes(busqueda);
            if (!matchBusq) return false;
        }
        if (_filtroApelacionActivo) {
            const esInactivo = (c.estado || 'Activo').toLowerCase() === 'inactivo';
            const tieneApelacionPendiente = (c.estadoApelacion || '').toUpperCase() === 'PENDIENTE';
            return esInactivo && tieneApelacionPendiente;
        }
        if (_filtroEstadoCompra) {
            // Busca las compras del cliente ordenadas de la última a la primera (LIFO / mayor ID primero)
            const comprasCliente = _todasCompras
                .filter(comp => comp.usuario?.id === c.id)
                .sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));
            // Si no tiene compras, no califica para el filtro
            if (comprasCliente.length === 0) return false;
            // Se evalúa ÚNICAMENTE la última compra realizada (cabecera del historial)
            const ultimaCompra = comprasCliente[0];
            const estadoUltima = (ultimaCompra.estado || '').toLowerCase().trim();
            const estadoBuscado = _filtroEstadoCompra.toLowerCase().trim();
            if (estadoUltima !== estadoBuscado) return false;
        }
        return true;
    });

    if (_filtroApelacionActivo) {
        // FIFO: El primer cliente que apeló (más antiguo en llegar) va primero en la lista
        return lista.sort((a, b) => new Date(a.fechaApelacion || 0) - new Date(b.fechaApelacion || 0));
    }

    if (_filtroEstadoCompra) {
        // LIFO: El último cliente en ser atendido (última compra realizada) primero
        return lista.sort((a, b) => {
            const ca = _todasCompras.filter(co => co.usuario?.id === a.id).sort((x, y) => (Number(y.id) || 0) - (Number(x.id) || 0))[0];
            const cb = _todasCompras.filter(co => co.usuario?.id === b.id).sort((x, y) => (Number(y.id) || 0) - (Number(x.id) || 0))[0];
            return (Number(cb?.id) || 0) - (Number(ca?.id) || 0);
        });
    }

    return lista;
}

// Activa o desactiva el filtro de clientes con apelaciones pendientes
function toggleFiltroApelacion() {
    _filtroApelacionActivo = !_filtroApelacionActivo;
    if (_filtroApelacionActivo) {
        _filtroEstadoCompra = null;
    }
    actualizarBotonesFiltroCompras();
    _paginaClientesActual = 1;
    renderClientes(obtenerClientesFiltrados());
}
window.toggleFiltroApelacion = toggleFiltroApelacion;

// Activa o desactiva el filtro de clientes según el estado de su última compra
function toggleFiltroCompras(estado) {
    _filtroApelacionActivo = false;
    if (_filtroEstadoCompra === estado) {
        _filtroEstadoCompra = null;
    } else {
        _filtroEstadoCompra = estado;
    }
    actualizarBotonesFiltroCompras();
    _paginaClientesActual = 1;
    renderClientes(obtenerClientesFiltrados());
}

// Sincroniza la clase active de los botones de filtro de compra y apelación
function actualizarBotonesFiltroCompras() {
    const btnApel = document.getElementById('btnFiltroApelacion');
    if (btnApel) {
        btnApel.classList.toggle('active', Boolean(_filtroApelacionActivo));
    }
    const mapa = [
        { id: 'btnFiltroPorEntregar', estado: 'Por entregar' },
        { id: 'btnFiltroEntregado', estado: 'Entregado' },
        { id: 'btnFiltroSinPagar', estado: 'Sin pagar' }
    ];
    mapa.forEach(item => {
        const btn = document.getElementById(item.id);
        if (!btn) return;
        if (_filtroEstadoCompra === item.estado) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
}

// Navega a la página indicada en la paginación de clientes
function irAPaginaClientes(pagina) {
    _paginaClientesActual = pagina;
    renderClientes(obtenerClientesFiltrados());
}

// Filtra la lista completa de clientes por nombre, teléfono o email
function filtrarClientesTabla() {
    _paginaClientesActual = 1;
    renderClientes(obtenerClientesFiltrados());
}

// Solicita confirmación para inhabilitar o habilitar un cliente y actualiza su estado con motivo y evidencia
function confirmarCambiarEstadoCliente(id, nombre, estadoActual) {
    const esInactivo = estadoActual === 'Inactivo';
    const nuevoEstado = esInactivo ? 'Activo' : 'Inactivo';
    const accion = esInactivo ? 'Habilitar' : 'Inhabilitar';

    mostrarModalAccion({
        titulo: `¿${accion} usuario?`,
        mensaje: esInactivo
            ? `¿Deseas habilitar al usuario "${nombre}" para que pueda acceder nuevamente al sistema?`
            : `¿Deseas inhabilitar al usuario "${nombre}"? No podrá acceder a su cuenta mientras permanezca inhabilitado.`,
        icono: esInactivo ? 'bi-person-check' : 'bi-person-x',
        colorIcono: esInactivo ? 'green' : 'red',
        textoBtn: accion,
        claseBtn: esInactivo ? 'btn-success' : 'btn-danger',
        mostrarCamposEstado: true,
        labelMotivo: esInactivo ? 'Motivo de habilitación / Resolución (opcional)' : 'Motivo',
        placeholderMotivo: 'Describe la razón...',
        esVerde: esInactivo,
        onConfirmar: async () => {
            const textoMotivo = document.getElementById('textoMotivoEstado');
            const motivo = (textoMotivo?.value || '').trim();
            if (!esInactivo && !motivo) {
                mostrarToast('Debes ingresar un motivo de inhabilitación', 'error');
                return;
            }
            let imagenEvidencia = '';
            const fileInput = document.getElementById('estadoImagenArchivo');
            if (fileInput && fileInput.files && fileInput.files.length > 0) {
                try {
                    imagenEvidencia = await subirArchivoLocal(fileInput.files[0]);
                } catch (err) {
                    mostrarToast('Error al procesar la imagen de evidencia', 'error');
                    return;
                }
            }
            try {
                const resp = await fetch(`${API.usuarios}/${id}/estado`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        estado: nuevoEstado,
                        motivo: motivo,
                        evidencia: imagenEvidencia
                    })
                });
                if (!resp.ok) {
                    const err = await resp.json().catch(() => ({}));
                    mostrarToast(err.error || `No se pudo ${accion.toLowerCase()} al usuario`, 'error');
                    return;
                }
                bootstrap.Modal.getInstance(document.getElementById('modalEliminar'))?.hide();
                limpiarImagenArchivo('estado');
                mostrarToast(`Usuario "${nombre}" marcado como ${nuevoEstado}`, 'success');
                await cargarClientes();
            } catch (e) {
                console.error('Error al cambiar estado de cliente:', e);
                mostrarToast('Error de conexión', 'error');
            }
        }
    });
}

// Abre el modal para revisar la apelación de un cliente y redactar respuesta de administración
function abrirModalApelacionAdmin(id) {
    const cliente = _todosClientes.find(c => c.id === id);
    if (!cliente) return;
    _clienteApelacionActual = cliente;

    const nombreEl = document.getElementById('apelacionClienteNombre');
    if (nombreEl) nombreEl.textContent = `${cliente.nombres} ${cliente.apellidos}`;

    const fechaBloqEl = document.getElementById('apelacionFechaBloqueo');
    if (fechaBloqEl) {
        fechaBloqEl.textContent = cliente.fechaBloqueo ? cliente.fechaBloqueo.replace('T', ' ').substring(0, 16) : 'Fecha no registrada';
    }

    const motivoBloqEl = document.getElementById('apelacionMotivoBloqueo');
    if (motivoBloqEl) {
        motivoBloqEl.textContent = cliente.motivoBloqueo || 'Sin motivo especificado.';
    }

    const contEvidBloq = document.getElementById('apelacionEvidenciaBloqueoContenedor');
    const imgEvidBloq = document.getElementById('apelacionEvidenciaBloqueoImg');
    if (contEvidBloq && imgEvidBloq) {
        if (cliente.evidenciaBloqueo) {
            imgEvidBloq.src = cliente.evidenciaBloqueo;
            contEvidBloq.classList.remove('d-none');
        } else {
            contEvidBloq.classList.add('d-none');
        }
    }

    const fechaEnvioEl = document.getElementById('apelacionFechaEnvio');
    if (fechaEnvioEl) {
        fechaEnvioEl.textContent = cliente.fechaApelacion ? cliente.fechaApelacion.replace('T', ' ').substring(0, 16) : '';
    }

    const msgClienteEl = document.getElementById('apelacionMensajeCliente');
    if (msgClienteEl) {
        msgClienteEl.textContent = cliente.mensajeApelacion || 'El cliente aún no ha enviado un mensaje de apelación para la revisión de su cuenta.';
    }

    // Historial de respuesta previa
    const contRespPrevia = document.getElementById('contenedorRespuestaPreviaAdmin');
    const fechaRespPrevia = document.getElementById('apelacionFechaUltimaRespuesta');
    const textoRespPrevia = document.getElementById('apelacionTextoUltimaRespuesta');
    const contEvidResp = document.getElementById('apelacionEvidenciaRespuestaContenedor');
    const imgEvidResp = document.getElementById('apelacionEvidenciaRespuestaImg');

    if (contRespPrevia) {
        if (cliente.respuestaApelacion) {
            contRespPrevia.classList.remove('d-none');
            if (fechaRespPrevia) fechaRespPrevia.textContent = cliente.fechaRespuestaApelacion ? cliente.fechaRespuestaApelacion.replace('T', ' ').substring(0, 16) : '';
            if (textoRespPrevia) textoRespPrevia.textContent = cliente.respuestaApelacion;
            if (contEvidResp && imgEvidResp) {
                if (cliente.evidenciaRespuesta) {
                    imgEvidResp.src = cliente.evidenciaRespuesta;
                    contEvidResp.classList.remove('d-none');
                } else {
                    contEvidResp.classList.add('d-none');
                }
            }
        } else {
            contRespPrevia.classList.add('d-none');
        }
    }

    // Limpieza de campos del formulario
    const txtResp = document.getElementById('textoRespuestaApelacionAdmin');
    if (txtResp) txtResp.value = '';
    limpiarImagenArchivo('respApelacion');

    const modal = new bootstrap.Modal(document.getElementById('modalApelacionAdmin'));
    modal.show();
}
window.abrirModalApelacionAdmin = abrirModalApelacionAdmin;

// Guarda la resolución de apelación (Mantener inactivo o Habilitar)
async function guardarResolucionApelacion(decision) {
    if (!_clienteApelacionActual) return;
    const txtResp = document.getElementById('textoRespuestaApelacionAdmin');
    const respuesta = (txtResp?.value || '').trim();
    if (!respuesta) {
        mostrarToast('Por favor escribe una respuesta para el cliente', 'error');
        return;
    }

    let evidencia = '';
    const fileInput = document.getElementById('respApelacionImagenArchivo');
    if (fileInput && fileInput.files && fileInput.files.length > 0) {
        try {
            evidencia = await subirArchivoLocal(fileInput.files[0]);
        } catch (err) {
            mostrarToast('Error al procesar la imagen de evidencia', 'error');
            return;
        }
    }

    try {
        const resp = await fetch(`${API.usuarios}/${_clienteApelacionActual.id}/responder-apelacion`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                respuesta: respuesta,
                evidencia: evidencia,
                decision: decision
            })
        });
        if (!resp.ok) {
            const err = await resp.json().catch(() => ({}));
            mostrarToast(err.error || 'Error al guardar la resolución', 'error');
            return;
        }
        bootstrap.Modal.getInstance(document.getElementById('modalApelacionAdmin'))?.hide();
        mostrarToast(decision === 'HABILITAR' ? 'Cuenta habilitada y respuesta enviada con éxito' : 'Respuesta enviada y cuenta mantenida inhabilitada', 'success');
        await cargarClientes();
    } catch (e) {
        mostrarToast('Error de conexión al enviar respuesta', 'error');
    }
}
window.guardarResolucionApelacion = guardarResolucionApelacion;

// Muestra el modal con el historial de compras de un cliente (semana actual, última compra primero, paginado si > 5)
function verComprasCliente(idCliente, nombre) {
    document.getElementById('nombreClienteCompras').textContent = nombre;
    const modalEl = document.getElementById('modalComprasCliente');
    if (modalEl && !modalEl.dataset.comprasCleanup) {
        modalEl.dataset.comprasCleanup = 'true';
        modalEl.addEventListener('hidden.bs.modal', () => limpiarPortalesSelect('compras'));
    }
    const comprasCliente = _todasCompras
        .filter(c => c.usuario?.id === idCliente)
        .sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));

    // Solo se muestran las compras de la semana actual para evitar acumulación
    _comprasModalActuales = comprasCliente.filter(c => fechaEstaSemana(c.fecha));
    _paginaComprasModalActual = 1;
    renderTablaComprasCliente();
    bootstrap.Modal.getOrCreateInstance(modalEl).show();
}

// Renderiza tabla con las compras de un cliente y select para cambiar estado
function renderTablaComprasCliente() {
    limpiarPortalesSelect('compras');
    const tbody = document.getElementById('tablaComprasCliente');
    if (!tbody) return;
    if (!_comprasModalActuales || _comprasModalActuales.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-4">No hay compras registradas esta semana</td></tr>`;
        renderPaginacionComprasModal(0);
        return;
    }

    const totalPaginas = Math.max(1, Math.ceil(_comprasModalActuales.length / COMPRAS_MODAL_POR_PAGINA));
    if (_paginaComprasModalActual > totalPaginas) _paginaComprasModalActual = totalPaginas;
    if (_paginaComprasModalActual < 1) _paginaComprasModalActual = 1;
    const inicio = (_paginaComprasModalActual - 1) * COMPRAS_MODAL_POR_PAGINA;
    const paginaCompras = _comprasModalActuales.slice(inicio, inicio + COMPRAS_MODAL_POR_PAGINA);

    const badgeEstado = { 'Entregado': 'bg-success', 'Por entregar': 'bg-warning', 'Sin pagar': 'bg-danger' };
    tbody.innerHTML = paginaCompras.map(c => {
        const productos = (c.detalles || []).map(d => `${d.producto?.nombre || 'Prod.'} x${d.cantidad}`).join(', ') || '—';
        const claseEstado = badgeEstado[c.estado] || 'bg-secondary';
        const opciones = ['Por entregar', 'Entregado', 'Sin pagar'].map(e => `<option value="${e}" ${e === c.estado ? 'selected' : ''}>${e}</option>`).join('');
        return `<tr>
            <td class="fw-semibold col-compra-id">#C-${String(c.id).padStart(3, '0')}</td>
            <td><small>${productos}</small></td>
            <td class="fw-semibold text-primary col-compra-total">S/ ${(c.total || 0).toFixed(2)}</td>
            <td class="col-compra-pago"><span class="badge bg-info text-dark">${c.metodoPago || 'No especificado'}</span></td>
            <td class="col-compra-estado"><span class="badge ${claseEstado}" id="badgeEstadoCompra-${c.id}">${c.estado}</span></td>
            <td><select id="selectEstadoCompra-${c.id}" class="form-select form-select-sm" onchange="cambiarEstadoCompra(${c.id}, this.value)">${opciones}</select></td>
        </tr>`;
    }).join('');

    renderPaginacionComprasModal(_comprasModalActuales.length);

    paginaCompras.forEach(c => iniciarSelectPersonalizado(`selectEstadoCompra-${c.id}`, {
        portal: true,
        portalOwner: 'compras',
        wrapperClass: 'modal-compras-select'
    }));
}

// Renderiza paginación en el footer del modal sólo si sobrepasa 5 compras
function renderPaginacionComprasModal(totalRegistros) {
    const cont = document.getElementById('paginacionComprasModal');
    if (!cont) return;
    if (!totalRegistros || totalRegistros <= COMPRAS_MODAL_POR_PAGINA) {
        cont.innerHTML = '';
        return;
    }
    renderBotonesPaginacion('paginacionComprasModal', totalRegistros, COMPRAS_MODAL_POR_PAGINA, _paginaComprasModalActual, 'irAPaginaComprasModal');
}

// Cambia de página dentro del modal de compras
function irAPaginaComprasModal(pagina) {
    _paginaComprasModalActual = pagina;
    renderTablaComprasCliente();
}

// Cambia el estado de una compra y actualiza el badge en la tabla
async function cambiarEstadoCompra(idCompra, nuevoEstado) {
    try {
        const resp = await fetch(`${API.compras}/${idCompra}/estado`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estado: nuevoEstado }) });
        if (!resp.ok) {
            mostrarToast('Error al actualizar el estado de la compra', 'error');
            return;
        }
        const badge = document.getElementById(`badgeEstadoCompra-${idCompra}`);
        if (badge) {
            const claseMap = { 'Entregado': 'bg-success', 'Por entregar': 'bg-warning', 'Sin pagar': 'bg-danger' };
            badge.className = `badge ${claseMap[nuevoEstado] || 'bg-secondary'}`;
            badge.textContent = nuevoEstado;
        }
        const compra = _todasCompras.find(c => c.id === idCompra);
        if (compra) compra.estado = nuevoEstado;
        const compraModal = _comprasModalActuales.find(c => c.id === idCompra);
        if (compraModal) compraModal.estado = nuevoEstado;
        mostrarToast(`Compra marcada como ${nuevoEstado}`, 'success');
        await cargarClientes();
    } catch (e) {
        mostrarToast('Error de conexión', 'error');
    }
}

// Muestra un toast genérico para feedback (success | warning | error)
function mostrarToast(mensaje, tipo = 'success') {
    const toast = document.getElementById('toastExito');
    const toastMsg = document.getElementById('toastMensaje');
    const toastIcon = document.getElementById('toastIcono');
    if (!toast) return;
    const estilos = {
        success: { fondo: 'text-bg-success', icono: 'bi-check-circle-fill', cierreBlanco: true, delay: 3500, role: 'status', live: 'polite' },
        info: { fondo: 'text-bg-success', icono: 'bi-check-circle-fill', cierreBlanco: true, delay: 3500, role: 'status', live: 'polite' },
        warning: { fondo: 'text-bg-warning text-dark', icono: 'bi-exclamation-triangle-fill', cierreBlanco: false, delay: 4500, role: 'alert', live: 'assertive' },
        error: { fondo: 'text-bg-danger', icono: 'bi-exclamation-triangle-fill', cierreBlanco: true, delay: 3500, role: 'alert', live: 'assertive' }
    };
    const cfg = estilos[tipo] || estilos.error;
    toast.setAttribute('role', cfg.role);
    toast.setAttribute('aria-live', cfg.live);
    toast.className = `toast align-items-center border-0 ${cfg.fondo}`;
    if (toastIcon) {
        toastIcon.className = `bi ${cfg.icono} me-2 fs-5`;
    }
    const btnCerrar = toast.querySelector('.btn-close');
    if (btnCerrar) {
        btnCerrar.classList.toggle('btn-close-white', cfg.cierreBlanco);
    }
    if (toastMsg) {
        toastMsg.style.whiteSpace = 'pre-line';
        toastMsg.textContent = mensaje;
    }
    bootstrap.Toast.getInstance(toast)?.dispose();
    new bootstrap.Toast(toast, { delay: cfg.delay }).show();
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
        btn.title = 'Notificaciones silenciadas';
        btn.setAttribute('aria-label', 'Notificaciones silenciadas');
        if (badge) badge.classList.add('d-none');
    } else {
        btn.classList.remove('bell-muted');
        icono.className = 'bi bi-bell';
        btn.title = 'Notificaciones activas';
        btn.setAttribute('aria-label', 'Notificaciones activas');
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
    btn.title = silenciada ? 'Notificaciones silenciadas' : 'Notificaciones activas';
    btn.setAttribute('aria-label', btn.title);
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

// Abre modal para editar los datos del administrador (nombre, teléfono, ciudad)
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

// Envía actualización de datos personales del administrador al backend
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
        const menu = document.getElementById('adminNombreMenu');
        const breadcrumb = document.getElementById('topbarBreadcrumb');
        const nombreCompleto = `${nombres} ${apellidos}`.trim();
        if (menu) menu.textContent = nombreCompleto;
        if (breadcrumb) breadcrumb.textContent = `Administrador ${nombreCompleto}`;
        bootstrap.Modal.getInstance(document.getElementById('modalEditarDatos'))?.hide();
        mostrarToast('Datos actualizados correctamente', 'success');
    } catch (e) {
        if (errorEl) {
            errorEl.textContent = 'Error de conexión. Inténtalo nuevamente.';
            errorEl.classList.remove('d-none');
        }
    }
}

// -------------------------------------------------------------------------
// GESTIÓN DE MENSAJES Y CONSULTAS DE CLIENTES (FIFO)
// -------------------------------------------------------------------------

// Formatea fechas ISO de forma segura
function formatearFechaMensaje(val) {
    if (!val) return '---';
    try {
        let d;
        if (Array.isArray(val)) {
            d = new Date(val[0], val[1] - 1, val[2], val[3] || 0, val[4] || 0);
        } else {
            d = new Date(val);
        }
        if (isNaN(d.getTime())) return String(val);
        const dia = String(d.getDate()).padStart(2, '0');
        const mes = String(d.getMonth() + 1).padStart(2, '0');
        const anio = d.getFullYear();
        const horas = String(d.getHours()).padStart(2, '0');
        const minutos = String(d.getMinutes()).padStart(2, '0');
        return `${dia}/${mes}/${anio} ${horas}:${minutos}`;
    } catch (e) {
        return String(val);
    }
}

// Actualiza el conteo de consultas pendientes en la campana (+99 máx) y en el sidebar
async function actualizarConteoNotificaciones() {
    try {
        const resp = await fetch('/api/mensajes/sin-responder/count');
        if (!resp.ok) return;
        const data = await resp.json();
        const count = data.count || 0;
        const badgeCampana = document.getElementById('badgeCampanaNotif');
        const badgeSidebar = document.getElementById('badgeMensajesPendientes');
        const btnCampana = document.getElementById('btnCampana');

        const textoConteo = count > 99 ? '+99' : (count > 0 ? String(count) : '0');

        if (badgeSidebar) {
            badgeSidebar.textContent = textoConteo;
            badgeSidebar.style.display = count > 0 ? 'inline-block' : 'none';
        }

        if (badgeCampana) {
            badgeCampana.setAttribute('data-count', count);
            badgeCampana.textContent = textoConteo;
            const estaSilenciada = (btnCampana && btnCampana.classList.contains('bell-muted')) || (localStorage.getItem('notificacionesSilenciadas') === 'true');
            if (count > 0 && !estaSilenciada) {
                badgeCampana.classList.remove('d-none');
            } else {
                badgeCampana.classList.add('d-none');
            }
        }

        const infoMensajes = document.getElementById('infoMensajes');
        if (infoMensajes) {
            infoMensajes.textContent = `${count} ${count === 1 ? 'consulta' : 'consultas'} por responder`;
        }
    } catch (e) {
        // Silencioso
    }
}

// Carga consultas paginadas desde la API (20 registros por página, orden FIFO)
async function cargarMensajesAdmin(pagina = 0) {
    _paginaMensajesActual = pagina;
    const listaEl = document.getElementById('listaMensajesBandeja');
    if (listaEl && _mensajesAdmin.length === 0) {
        listaEl.innerHTML = `
            <div class="text-center py-5 text-muted">
                <div class="spinner-border spinner-border-sm me-2"></div>Cargando mensajes...
            </div>
        `;
    }
    try {
        let url = `/api/mensajes?page=${pagina}&size=20`;
        if (_filtroEstadoMensajes === 'pendiente') {
            url += '&respondido=false';
        } else if (_filtroEstadoMensajes === 'respondido') {
            url += '&respondido=true';
        }
        const resp = await fetch(url);
        if (!resp.ok) throw new Error('Error al cargar mensajes');
        const data = await resp.json();
        let lista = data.content || [];
        // Filtro de seguridad en memoria si la API retorna ambos estados
        if (_filtroEstadoMensajes === 'pendiente') {
            lista = lista.filter(m => !m.respondido);
        } else if (_filtroEstadoMensajes === 'respondido') {
            lista = lista.filter(m => m.respondido);
        }
        // Orden de atención:
        // 1. Mensajes PENDIENTES SIEMPRE PRIMERO en la cabecera (el primero en ser atendido).
        // 2. Entre pendientes: el primero en llegar va primero (orden de llegada FIFO ASC).
        // 3. Una vez atendido pasa al final/abajo de la lista entre los respondidos.
        // 4. Entre respondidos: el último en ser respondido se muestra en la cabecera de respondidos (DESC).
        lista.sort((a, b) => {
            const respA = Boolean(a.respondido);
            const respB = Boolean(b.respondido);
            if (respA !== respB) {
                return respA ? 1 : -1;
            }
            const fA = new Date(a.fechaEnvio).getTime() || a.id || 0;
            const fB = new Date(b.fechaEnvio).getTime() || b.id || 0;
            if (!respA) {
                return fA - fB;
            }
            return fB - fA;
        });

        _mensajesAdmin = lista;
        _totalPaginasMensajes = data.totalPages || 1;
        const totalElements = (_filtroEstadoMensajes !== null && data.totalElements === undefined)
            ? lista.length
            : (data.totalElements ?? lista.length);

        const badgeTotal = document.getElementById('badgeMensajesTotalConteo');
        if (badgeTotal) badgeTotal.textContent = totalElements;

        renderMensajesBandeja(_mensajesAdmin);
        renderPaginacionMensajes(_totalPaginasMensajes, _paginaMensajesActual);

        if (_mensajeAdminSeleccionadoId) {
            const cardActiva = document.querySelector(`.mensaje-item-card[data-id="${_mensajeAdminSeleccionadoId}"]`);
            if (cardActiva) cardActiva.classList.add('active-chat');
        }
    } catch (err) {
        if (listaEl) {
            listaEl.innerHTML = `<div class="p-3 text-center text-danger small">No se pudieron cargar las consultas de los clientes.</div>`;
        }
    }
}

// Filtra las consultas por estado: 'pendiente' o 'respondido' en orden FIFO
function filtrarMensajesEstado(estado) {
    if (_filtroEstadoMensajes === estado) {
        _filtroEstadoMensajes = null;
    } else {
        _filtroEstadoMensajes = estado;
    }
    actualizarBotonesFiltroMensajes();
    cargarMensajesAdmin(0);
}

// Sincroniza la clase active de los botones de filtro de mensajes
function actualizarBotonesFiltroMensajes() {
    const btnPendiente = document.getElementById('btnFiltroMsgPendiente');
    const btnRespondido = document.getElementById('btnFiltroMsgRespondido');
    if (btnPendiente) {
        btnPendiente.classList.toggle('active', _filtroEstadoMensajes === 'pendiente');
    }
    if (btnRespondido) {
        btnRespondido.classList.toggle('active', _filtroEstadoMensajes === 'respondido');
    }
}

// Actualiza la lista de mensajes y limpia los filtros aplicados
async function actualizarMensajesAdmin() {
    _filtroEstadoMensajes = null;
    actualizarBotonesFiltroMensajes();
    await cargarMensajesAdmin(0);
    await actualizarConteoNotificaciones();
    mostrarToast('Bandeja de mensajes actualizada con éxito', 'success');
}
window.filtrarMensajesEstado = filtrarMensajesEstado;
window.actualizarMensajesAdmin = actualizarMensajesAdmin;

// Renderiza los mensajes en la bandeja izquierda
function renderMensajesBandeja(mensajes) {
    const listaEl = document.getElementById('listaMensajesBandeja');
    if (!listaEl) return;
    if (!mensajes || mensajes.length === 0) {
        listaEl.innerHTML = `
            <div class="text-center py-5 text-muted">
                <i class="bi bi-chat-square-text text-muted mb-2 d-block" style="font-size: 2rem;"></i>
                <span class="small">No hay mensajes registrados</span>
            </div>
        `;
        return;
    }

    listaEl.innerHTML = mensajes.map(m => {
        const activo = (Number(m.id) === Number(_mensajeAdminSeleccionadoId)) ? 'active-chat' : '';
        const fechaTxt = formatearFechaMensaje(m.fechaEnvio);
        const badgeEstado = m.respondido
            ? `<span class="badge" style="background:#d1fae5; color:#065f46; font-weight:600; font-size:0.72rem;"><i class="bi bi-check2-circle me-1"></i>Respondido</span>`
            : `<span class="badge" style="background:#fef3c7; color:#92400e; font-weight:600; font-size:0.72rem;"><i class="bi bi-clock me-1"></i>Pendiente</span>`;

        return `
            <div class="mensaje-item-card ${activo}" data-id="${m.id}" onclick="seleccionarMensajeAdmin(${m.id})">
                <div class="mensaje-item-header">
                    <span class="mensaje-item-cliente" title="${escapeHtml(m.nombreCompleto)}">
                        <i class="bi bi-person me-1 text-primary"></i>${escapeHtml(m.nombreCompleto)}
                    </span>
                    ${badgeEstado}
                </div>
                <div class="mensaje-item-asunto">
                    <i class="bi bi-tag-fill me-1" style="font-size:0.72rem; color:var(--celeste);"></i>${escapeHtml(m.asunto)}
                </div>
                <div class="mensaje-item-snippet">
                    ${escapeHtml(m.mensaje)}
                </div>
                <div class="mensaje-item-footer">
                    <span><i class="bi bi-telephone me-1"></i>${escapeHtml(m.telefono)}</span>
                    <span><i class="bi bi-clock me-1"></i>${fechaTxt}</span>
                </div>
            </div>
        `;
    }).join('');
}

// Renderiza los botones de paginación de la bandeja de mensajes
function renderPaginacionMensajes(totalPages, currentPage) {
    const cont = document.getElementById('paginacionMensajesBandeja');
    if (!cont) return;
    if (totalPages <= 1) {
        cont.innerHTML = `<small class="text-muted" style="font-size:0.75rem;">Página 1 de 1 (20 por pág.)</small>`;
        return;
    }

    let html = `<div class="d-flex align-items-center gap-1">`;
    html += `
        <button class="pag-btn-mensajes" onclick="cambiarPaginaMensajes(${currentPage - 1})" ${currentPage === 0 ? 'disabled style="opacity:0.5;cursor:not-allowed;"' : ''} title="Anterior">
            <i class="bi bi-chevron-left"></i>
        </button>
    `;

    for (let i = 0; i < totalPages; i++) {
        const activa = i === currentPage ? 'active' : '';
        html += `
            <button class="pag-btn-mensajes ${activa}" onclick="cambiarPaginaMensajes(${i})">
                ${i + 1}
            </button>
        `;
    }

    html += `
        <button class="pag-btn-mensajes" onclick="cambiarPaginaMensajes(${currentPage + 1})" ${currentPage >= totalPages - 1 ? 'disabled style="opacity:0.5;cursor:not-allowed;"' : ''} title="Siguiente">
            <i class="bi bi-chevron-right"></i>
        </button>
    `;
    html += `</div>`;
    cont.innerHTML = html;
}

// Cambia de página en la bandeja de mensajes
function cambiarPaginaMensajes(nuevaPagina) {
    if (nuevaPagina < 0 || nuevaPagina >= _totalPaginasMensajes) return;
    cargarMensajesAdmin(nuevaPagina);
}

// Selecciona una consulta para ver el chat y responder
async function seleccionarMensajeAdmin(id) {
    _mensajeAdminSeleccionadoId = id;

    document.querySelectorAll('.mensaje-item-card').forEach(c => {
        if (Number(c.getAttribute('data-id')) === Number(id)) {
            c.classList.add('active-chat');
        } else {
            c.classList.remove('active-chat');
        }
    });

    const vacioEl = document.getElementById('chatAdminVacio');
    const activoEl = document.getElementById('chatAdminActivo');
    if (vacioEl) vacioEl.classList.add('d-none');
    if (activoEl) activoEl.classList.remove('d-none');

    const sesion = obtenerSesion();
    const firmanteEl = document.getElementById('chatAdminNombreFirmante');
    if (firmanteEl && sesion) {
        firmanteEl.innerHTML = `<i class="bi bi-shield-check text-success me-1"></i>Atendiendo como: <strong>Administrador ${escapeHtml(sesion.nombres || '')} ${escapeHtml(sesion.apellidos || '')}</strong>`;
    }

    const historialEl = document.getElementById('chatAdminHistorial');
    if (historialEl) {
        historialEl.innerHTML = `
            <div class="text-center py-5 text-muted">
                <div class="spinner-border spinner-border-sm me-2"></div>Cargando conversación...
            </div>
        `;
    }

    try {
        const resp = await fetch(`/api/mensajes/${id}`);
        if (!resp.ok) throw new Error('No se pudo cargar el mensaje');
        const data = await resp.json();
        const m = data.mensaje;
        const respuestas = data.respuestas || [];

        fetch(`/api/mensajes/${id}/leido`, { method: 'PATCH' }).catch(() => {});

        document.getElementById('chatAdminClienteNombre').textContent = m.nombreCompleto;
        document.getElementById('chatAdminClienteTel').textContent = m.telefono;
        document.getElementById('chatAdminClienteEmail').textContent = m.email;
        document.getElementById('chatAdminClienteAsunto').textContent = m.asunto;
        document.getElementById('chatAdminFechaEnvio').textContent = formatearFechaMensaje(m.fechaEnvio);

        const badgeEstado = document.getElementById('chatAdminBadgeEstado');
        if (badgeEstado) {
            if (m.respondido) {
                badgeEstado.className = 'badge bg-success';
                badgeEstado.innerHTML = '<i class="bi bi-check2-circle me-1"></i>Respondido';
            } else {
                badgeEstado.className = 'badge bg-warning text-dark';
                badgeEstado.innerHTML = '<i class="bi bi-clock me-1"></i>Pendiente';
            }
        }

        let chatHtml = '';

        // 1. Burbuja con la consulta del cliente
        chatHtml += `
            <div class="chat-bubble-cliente">
                <div class="d-flex align-items-center justify-content-between mb-2">
                    <div class="d-flex align-items-center gap-2">
                        <div class="rounded-circle d-flex align-items-center justify-content-center text-white fw-bold" style="width:36px; height:36px; background:var(--celeste); font-size:0.85rem;">
                            ${escapeHtml((m.nombreCompleto || 'CL').substring(0, 2).toUpperCase())}
                        </div>
                        <div>
                            <div class="fw-bold" style="font-size:0.9rem; color:var(--azul-oscuro);">${escapeHtml(m.nombreCompleto)}</div>
                            <div class="text-muted" style="font-size:0.75rem;">Cliente &bull; Consulta enviada</div>
                        </div>
                    </div>
                    <span class="text-muted small"><i class="bi bi-calendar3 me-1"></i>${formatearFechaMensaje(m.fechaEnvio)}</span>
                </div>
                <div class="mb-2 p-2 rounded" style="background:#f8fafc; font-size:0.82rem; color:#475569;">
                    <i class="bi bi-bookmark-fill me-1 text-primary"></i><strong>Asunto:</strong> ${escapeHtml(m.asunto)}
                </div>
                <div class="text-dark" style="font-size:0.9rem; line-height:1.6; white-space:pre-wrap;">${escapeHtml(m.mensaje)}</div>
            </div>
        `;

        // 2. Respuestas de los administradores
        if (respuestas.length > 0) {
            respuestas.forEach(r => {
                const adminNom = r.administrador ? `${r.administrador.nombres || ''} ${r.administrador.apellidos || ''}`.trim() : 'Administrador';
                chatHtml += `
                    <div class="chat-bubble-admin">
                        <div class="d-flex align-items-center justify-content-between mb-2">
                            <div class="d-flex align-items-center gap-2">
                                <div class="rounded-circle d-flex align-items-center justify-content-center text-white fw-bold" style="width:36px; height:36px; background:var(--azul-oscuro); font-size:0.85rem;">
                                    AD
                                </div>
                                <div>
                                    <div class="fw-bold" style="font-size:0.9rem; color:var(--azul-oscuro);">
                                        <i class="bi bi-shield-check text-primary me-1"></i>${escapeHtml(adminNom)}
                                    </div>
                                    <div class="text-muted" style="font-size:0.75rem;">Respuesta oficial del Administrador</div>
                                </div>
                            </div>
                            <span class="text-muted small"><i class="bi bi-clock-history me-1"></i>${formatearFechaMensaje(r.fechaRespuesta)}</span>
                        </div>
                        <div class="text-dark mt-2" style="font-size:0.9rem; line-height:1.6; white-space:pre-wrap;">${escapeHtml(r.respuesta)}</div>
                    </div>
                `;
            });
        }

        if (historialEl) {
            historialEl.innerHTML = chatHtml;
            historialEl.scrollTop = historialEl.scrollHeight;
        }

        const txt = document.getElementById('txtRespuestaAdmin');
        if (txt) {
            txt.value = '';
            txt.focus();
        }

    } catch (e) {
        if (historialEl) historialEl.innerHTML = `<div class="p-3 text-danger text-center">Error al cargar conversación</div>`;
    }
}

// Envía la respuesta redactada por el administrador actual
async function enviarRespuestaAdmin() {
    if (!_mensajeAdminSeleccionadoId) {
        mostrarToast('Selecciona primero una consulta para responder', 'warning');
        return;
    }
    const txt = document.getElementById('txtRespuestaAdmin');
    const respuesta = txt ? txt.value.trim() : '';
    if (!respuesta) {
        mostrarToast('Por favor escribe la respuesta antes de enviar', 'warning');
        txt?.focus();
        return;
    }

    const sesion = obtenerSesion();
    if (!sesion || !sesion.id) {
        mostrarToast('Sesión inválida. Vuelve a iniciar sesión.', 'danger');
        return;
    }

    const btn = document.getElementById('btnEnviarRespuesta');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>Enviando...`;
    }

    try {
        const resp = await fetch(`/api/mensajes/${_mensajeAdminSeleccionadoId}/respuesta`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                adminId: String(sesion.id),
                respuesta: respuesta
            })
        });

        if (!resp.ok) {
            const errData = await resp.json().catch(() => ({}));
            throw new Error(errData.error || 'Error al enviar respuesta');
        }

        mostrarToast('Respuesta enviada exitosamente al cliente', 'success');
        if (txt) txt.value = '';

        // Recargar el chat activo con la nueva respuesta
        await seleccionarMensajeAdmin(_mensajeAdminSeleccionadoId);

        // Recargar la bandeja (el mensaje pasa al final por respondido = true)
        await cargarMensajesAdmin(_paginaMensajesActual);

        // Descontar notificación inmediatamente
        await actualizarConteoNotificaciones();

    } catch (err) {
        mostrarToast(err.message || 'No se pudo enviar la respuesta', 'danger');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = `<i class="bi bi-send-fill me-2"></i>Enviar Respuesta`;
        }
    }
}
