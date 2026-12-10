// Categoría actualmente filtrada, cantidad seleccionada, producto en detalle y estado del carrito
let catActual = 'todos';
let cantidad = 1;
let productoActualId = null;
let carrito = [];
let _productosDB = [];
let _categoriasDB = [];
const PRODUCTOS_POR_PAGINA = 12;
let paginaProductosActual = 1;
let metodoPagoSeleccionado = null;

// Inicialización: Restaura carrito cacheado, carga categorías, productos y abre modal si viene de inicio
document.addEventListener('DOMContentLoaded', async () => {
    carrito = cargarCarritoDesdeCache();
    actualizarBadgeCarrito();
    await cargarCategoriasFiltro();
    inicializarSelectsProductos();
    await cargarProductosDesdeDB();
    abrirProductoDesdeNavegacion();
});

// Lee el carrito persistido en caché del navegador para el usuario autenticado
function cargarCarritoDesdeCache() {
    const clave = typeof obtenerClaveCarritoUsuario === 'function' ? obtenerClaveCarritoUsuario() : null;
    if (!clave) return [];
    let raw = null;
    try {
        raw = localStorage.getItem(clave);
    } catch (e) { /* ignore */ }
    if (!raw) {
        try {
            raw = sessionStorage.getItem(clave);
        } catch (e) { /* ignore */ }
    }
    if (!raw) return [];
    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed
            .filter(i => i && i.id != null && typeof i.nombre === 'string' && Number.isFinite(Number(i.precio)))
            .map(i => ({
                id: Number(i.id),
                nombre: i.nombre,
                precio: Number(i.precio),
                cantidad: Math.max(1, parseInt(i.cantidad, 10) || 1),
                imagen: typeof i.imagen === 'string' ? i.imagen : ''
            }));
    } catch (e) {
        return [];
    }
}

// Persiste el carrito en caché del navegador (localStorage con respaldo en sessionStorage)
function guardarCarritoEnCache(lista = carrito) {
    const clave = typeof obtenerClaveCarritoUsuario === 'function' ? obtenerClaveCarritoUsuario() : null;
    if (!clave) return;
    if (!Array.isArray(lista) || lista.length === 0) {
        if (typeof limpiarCarritoEnCache === 'function') {
            limpiarCarritoEnCache();
        }
        return;
    }
    const payload = JSON.stringify(lista.map(i => ({
        id: Number(i.id),
        nombre: i.nombre,
        precio: Number(i.precio),
        cantidad: Math.max(1, parseInt(i.cantidad, 10) || 1),
        imagen: i.imagen || ''
    })));
    try { localStorage.setItem(clave, payload); } catch (e) { /* ignore */ }
    try { sessionStorage.setItem(clave, payload); } catch (e) { /* ignore */ }
}

// Sincroniza los precios, nombres e inventario de los ítems en caché con el catálogo activo ya cargado
function sincronizarCarritoConCatalogo() {
    if (!Array.isArray(_productosDB) || _productosDB.length === 0 || carrito.length === 0) return;
    const ajustado = [];
    for (const item of carrito) {
        const prod = _productosDB.find(p => Number(p.id) === Number(item.id));
        if (!prod || prod.stock <= 0) continue;
        ajustado.push({
            id: prod.id,
            nombre: prod.nombre,
            precio: Number(prod.precio),
            cantidad: Math.max(1, Math.min(prod.stock, parseInt(item.cantidad, 10) || 1)),
            imagen: prod.imagen || ''
        });
    }
    carrito = ajustado;
    guardarCarritoEnCache(carrito);
    actualizarBadgeCarrito();
}

// Solicita las categorías al backend y renderiza las opciones del selector
async function cargarCategoriasFiltro() {
    try {
        const resp = await fetch('/api/categorias');
        _categoriasDB = await resp.json();
        renderOpcionesCategoria();
    } catch (e) {
        console.error('Error cargando categorias:', e);
    }
}

// Renderiza las categorías disponibles en el selector personalizado
function renderOpcionesCategoria() {
    const select = document.getElementById('selectCategoria');
    if (!select) return;
    select.innerHTML = '';
    const todos = document.createElement('option');
    todos.value = 'todos';
    todos.textContent = 'Todas las categorías';
    select.appendChild(todos);
    _categoriasDB.forEach(c => {
        const opcion = document.createElement('option');
        opcion.value = String(c.id);
        opcion.textContent = c.nombre;
        select.appendChild(opcion);
    });
    select.value = 'todos';
}

// Inicializa los dos selects con el mismo componente personalizado del modal de cita
function inicializarSelectsProductos() {
    if (typeof iniciarSelectPersonalizado !== 'function') return;
    iniciarSelectPersonalizado('selectOrden', { portal: true, portalOwner: 'productos' });
    iniciarSelectPersonalizado('selectCategoria', { portal: true, portalOwner: 'productos' });
}

// Genera una fila de estado uniforme con el icono pegado y alineado verticalmente al texto
function crearFilaEstadoProductos(iconoClase, mensaje) {
    return `<div class="col-12 text-center py-4 text-muted"><span class="estado-catalogo-inline"><i class="bi ${iconoClase} estado-catalogo-icono" aria-hidden="true"></i>${mensaje}</span></div>`;
}

// Carga productos desde la API y muestra spinner / mensajes de error si corresponde
async function cargarProductosDesdeDB() {
    const grid = document.getElementById('gridProductos');
    if (!grid) return;
    grid.innerHTML = `<div class="col-12 text-center py-4 text-muted"><span class="estado-catalogo-inline"><span class="spinner-border spinner-border-sm text-primary estado-catalogo-spinner" aria-hidden="true"></span>Cargando productos disponibles...</span></div>`;
    try {
        const resp = await fetch('/api/productos/activos');
        if (!resp.ok) throw new Error('Error al cargar productos');
        const lista = await resp.json();
        _productosDB = lista.filter(p => !p.estado || p.estado === 'Activo');
        if (_productosDB.length === 0) {
            grid.innerHTML = crearFilaEstadoProductos('bi-box-seam', 'Aún no hay productos disponibles en el catálogo.');
            document.getElementById('contadorProductos').innerHTML = 'Mostrando <strong>0</strong> productos';
            return;
        }
        renderizarProductos(_productosDB);
        sincronizarCarritoConCatalogo();
    } catch (e) {
        console.error('Error cargando productos:', e);
        grid.innerHTML = crearFilaEstadoProductos('bi-exclamation-circle', 'No se pudieron cargar los productos disponibles.');
    }
}

// Renderiza la cuadrícula de productos a partir del array proporcionado
function renderizarProductos(productos) {
    const grid = document.getElementById('gridProductos');
    if (!grid) return;
    grid.innerHTML = productos.map(p => {
        const catId = p.categoria?.id ? String(p.categoria.id) : 'sin-categoria';
        const catNombre = p.categoria?.nombre || 'Sin categoría';
        const nombreLower = p.nombre.toLowerCase();
        const imagen = p.imagen
            ? `<img src="${escapeHtml(p.imagen)}" alt="${escapeHtml(p.nombre)}">`
            : '<i class="bi bi-box-seam" aria-hidden="true"></i>';
        const badgeHtml = p.etiqueta
            ? `<span class="badge-producto ${p.etiqueta === 'Nuevo' ? 'badge-nuevo' : p.etiqueta === 'Oferta' ? 'badge-oferta' : ''}">${escapeHtml(p.etiqueta)}</span>`
            : (p.stock <= 5 ? '<span class="badge-producto badge-stock">Stock bajo</span>' : '');
        const nombreEsc = p.nombre.replace(/'/g, "\\'").replace(/"/g, '&quot;');
        const descEsc = (p.descripcion || 'Sin descripción disponible.').replace(/'/g, "\\'").replace(/"/g, '&quot;');
        const imgSrc = p.imagen || '';
        const precio = `S/ ${p.precio.toFixed(2)}`;
        return `<div class="col-12 col-sm-6 col-lg-3 prod-item" data-cat="${catId}" data-nombre="${nombreLower}" data-precio="${p.precio}" data-id="${p.id}">
            <div class="card-producto h-100 d-flex flex-column">
                <div class="card-producto-img">${imagen}${badgeHtml}</div>
                <div class="card-producto-body d-flex flex-column flex-grow-1">
                    <span class="card-producto-cat"><i class="bi bi-tag-fill" aria-hidden="true"></i><span>${escapeHtml(catNombre)}</span></span>
                    <div class="card-producto-detalles">
                        <h6 class="card-producto-titulo">${escapeHtml(p.nombre)}</h6>
                        <span class="card-producto-precio">${precio}</span>
                    </div>
                    <div class="card-producto-acciones">
                        <button class="btn-prod-add" data-bs-toggle="modal" data-bs-target="#modalProductoDetalle" onclick="verDetalle(${p.id}, '${nombreEsc}', '${precio}', '${catNombre}', '${imgSrc}', '${descEsc}')"><i class="bi bi-eye me-1"></i>Ver</button>
                    </div>
                </div>
            </div>
        </div>`;
    }).join('');
    filtrarProductos(true);
}

// Cambia la categoría activa desde el selector personalizado
function cambiarCategoriaSeleccionada(select) {
    catActual = select.value || 'todos';
    paginaProductosActual = 1;
    filtrarProductos();
}

// Filtra y ordena los productos mostrados según búsqueda, categoría y criterio
function filtrarProductos(resetearPagina = true) {
    if (resetearPagina) paginaProductosActual = 1;
    const busqueda = (document.getElementById('inputBusqueda')?.value || '').toLowerCase().trim();
    const orden = document.getElementById('selectOrden')?.value || 'default';
    const items = Array.from(document.querySelectorAll('.prod-item'));
    let visibles = 0;
    items.forEach(item => {
        const matchCat = catActual === 'todos' || item.dataset.cat === catActual;
        const matchBusq = item.dataset.nombre.includes(busqueda);
        item.style.display = (matchCat && matchBusq) ? '' : 'none';
        if (matchCat && matchBusq) visibles++;
    });
    const grid = document.getElementById('gridProductos');
    const visiblesArr = items.filter(i => i.style.display !== 'none');
    if (orden === 'precio-asc') visiblesArr.sort((a, b) => +a.dataset.precio - +b.dataset.precio);
    if (orden === 'precio-desc') visiblesArr.sort((a, b) => +b.dataset.precio - +a.dataset.precio);
    if (orden === 'nombre') visiblesArr.sort((a, b) => a.dataset.nombre.localeCompare(b.dataset.nombre));
    visiblesArr.forEach(item => grid.appendChild(item));
    const totalPaginas = Math.max(1, Math.ceil(visiblesArr.length / PRODUCTOS_POR_PAGINA));
    if (paginaProductosActual > totalPaginas) paginaProductosActual = totalPaginas;
    if (paginaProductosActual < 1) paginaProductosActual = 1;
    const inicio = (paginaProductosActual - 1) * PRODUCTOS_POR_PAGINA;
    const fin = inicio + PRODUCTOS_POR_PAGINA;
    visiblesArr.forEach((item, indice) => {
        item.style.display = indice >= inicio && indice < fin ? '' : 'none';
    });
    document.getElementById('contadorProductos').innerHTML = `Mostrando <strong>${visibles}</strong> producto${visibles !== 1 ? 's' : ''}`;
    document.getElementById('sinResultados')?.classList.toggle('d-none', visibles > 0);
    renderPaginacionProductos(visiblesArr.length);
}

// Renderiza la paginación numerada de productos
function renderPaginacionProductos(totalProductos) {
    const cont = document.getElementById('paginacionProductos');
    if (!cont) return;
    const totalPaginas = Math.max(1, Math.ceil(totalProductos / PRODUCTOS_POR_PAGINA));
    if (totalProductos <= PRODUCTOS_POR_PAGINA) {
        cont.innerHTML = '';
        return;
    }
    let html = '';
    for (let i = 1; i <= totalPaginas; i++) {
        const activo = i === paginaProductosActual ? 'active' : '';
        html += `<button type="button" class="btn-paginacion-productos ${activo}" onclick="irAPaginaProductos(${i})">${i}</button>`;
    }
    cont.innerHTML = html;
}

// Cambia a la página seleccionada y vuelve a aplicar filtros/orden
function irAPaginaProductos(pagina) {
    paginaProductosActual = pagina;
    filtrarProductos(false);
}

// Restablece filtros y orden a sus valores por defecto
function resetFiltros() {
    document.getElementById('inputBusqueda').value = '';
    catActual = 'todos';
    paginaProductosActual = 1;
    const selectCategoria = document.getElementById('selectCategoria');
    const selectOrden = document.getElementById('selectOrden');
    if (selectCategoria) selectCategoria.value = 'todos';
    if (selectOrden) selectOrden.value = 'default';
    if (typeof sincronizarSelectPersonalizado === 'function') {
        if (selectCategoria) sincronizarSelectPersonalizado(selectCategoria);
        if (selectOrden) sincronizarSelectPersonalizado(selectOrden);
    }
    filtrarProductos();
}

// Muestra el modal de detalle y precarga datos del producto seleccionado
function verDetalle(idDB, nombre, precio, cat, img, desc) {
    productoActualId = idDB;
    cantidad = 1;
    document.getElementById('detNombre').textContent = nombre;
    document.getElementById('detNombreGrande').textContent = nombre;
    document.getElementById('detPrecio').textContent = precio;
    document.getElementById('detCat').textContent = cat;
    document.getElementById('detCatBadge').textContent = cat;
    document.getElementById('detImg').src = img || '';
    document.getElementById('detImg').alt = nombre;
    document.getElementById('detDesc').textContent = desc || 'Sin descripción disponible.';
    document.getElementById('cantValor').textContent = '1';
    const prod = _productosDB.find(p => p.id === idDB);
    const stockEl = document.getElementById('detStock');
    if (stockEl && prod) {
        if (prod.stock <= 0) {
            stockEl.innerHTML = '<i class="bi bi-x-circle-fill text-danger me-1"></i>Sin stock';
        } else if (prod.stock <= 5) {
            stockEl.innerHTML = `<i class="bi bi-exclamation-circle-fill text-warning me-1"></i>Stock bajo (${prod.stock})`;
        } else {
            stockEl.innerHTML = '<i class="bi bi-check-circle-fill text-success me-1"></i>En stock';
        }
    }
    document.getElementById('detWhatsapp').href = `https://wa.me/51955052062?text=Hola, me interesa: ${encodeURIComponent(nombre)} (${precio})`;
}

// Ubica el producto recibido desde inicio, centra su card y abre automáticamente su modal de detalle
function abrirProductoDesdeNavegacion() {
    const params = new URLSearchParams(window.location.search);
    const idQuery = params.get('producto');
    let idPendiente = idQuery;
    try {
        if (!idPendiente) {
            idPendiente = sessionStorage.getItem('productoDetallePendiente');
        }
        sessionStorage.removeItem('productoDetallePendiente');
    } catch (e) { /* ignore */ }

    if (idQuery !== null) {
        params.delete('producto');
        const nuevaQuery = params.toString();
        const nuevaUrl = `${window.location.pathname}${nuevaQuery ? `?${nuevaQuery}` : ''}${window.location.hash}`;
        try {
            window.history.replaceState(window.history.state, '', nuevaUrl);
        } catch (e) { /* ignore */ }
    }

    if (!idPendiente) return;
    const prod = _productosDB.find(p => String(p.id) === String(idPendiente).trim());
    if (!prod) return;

    const tarjeta = document.querySelector(`.prod-item[data-id="${prod.id}"]`);
    if (tarjeta) {
        tarjeta.scrollIntoView({ behavior: 'instant', block: 'center' });
    } else {
        document.getElementById('productos')?.scrollIntoView({ behavior: 'instant', block: 'start' });
    }

    const precio = `S/ ${Number(prod.precio).toFixed(2)}`;
    const catNombre = prod.categoria?.nombre || 'Sin categoría';
    const desc = prod.descripcion || 'Sin descripción disponible.';
    verDetalle(prod.id, prod.nombre, precio, catNombre, prod.imagen || '', desc);

    const modalEl = document.getElementById('modalProductoDetalle');
    if (modalEl && typeof bootstrap !== 'undefined') {
        bootstrap.Modal.getOrCreateInstance(modalEl).show();
    }
}

// Cambia la cantidad a seleccionar en el modal de detalle, respetando stock
function cambiarCant(delta) {
    const prod = _productosDB.find(p => p.id === productoActualId);
    const maxStock = prod ? prod.stock : 99;
    cantidad = Math.max(1, Math.min(maxStock, cantidad + delta));
    document.getElementById('cantValor').textContent = cantidad;
}

// Cierra el modal actual y abre el modal de login (usado cuando el usuario no está autenticado)
function cerrarModalYAbrirLogin(modalIdActual) {
    const modalActual = document.getElementById(modalIdActual);
    const instancia = bootstrap.Modal.getInstance(modalActual);
    if (instancia) {
        modalActual.addEventListener('hidden.bs.modal', function handler() {
            abrirModal('modalLogin');
            modalActual.removeEventListener('hidden.bs.modal', handler);
        });
        instancia.hide();
    } else {
        abrirModal('modalLogin');
    }
}

// Agrega el producto al carrito local (valida sesión, rol y stock)
function agregarAlCarrito() {
    const sesion = obtenerSesion();
    if (!sesion) {
        cerrarModalYAbrirLogin('modalProductoDetalle');
        return;
    }
    if (sesion.rol !== 'cliente' && (!Array.isArray(sesion.roles) || !sesion.roles.includes('cliente'))) {
        mostrarModalNoPermitido();
        return;
    }
    if (!productoActualId) return;
    const prod = _productosDB.find(p => p.id === productoActualId);
    if (!prod) return;
    if (prod.stock <= 0) {
        mostrarAlertaCompra('Este producto no tiene stock disponible.', 'warning');
        return;
    }
    const cant = parseInt(document.getElementById('cantValor').textContent) || 1;
    carrito = cargarCarritoDesdeCache();
    const existente = carrito.find(i => Number(i.id) === Number(productoActualId));
    if (existente) {
        const nuevoTotal = existente.cantidad + cant;
        if (nuevoTotal > prod.stock) {
            mostrarAlertaCompra(`Solo hay ${prod.stock} unidades disponibles de "${prod.nombre}".`, 'warning');
            return;
        }
        existente.cantidad = nuevoTotal;
    } else {
        carrito.push({ id: prod.id, nombre: prod.nombre, precio: Number(prod.precio), cantidad: cant, imagen: prod.imagen || '' });
    }
    guardarCarritoEnCache(carrito);
    bootstrap.Modal.getInstance(document.getElementById('modalProductoDetalle'))?.hide();
    actualizarBadgeCarrito();
    mostrarToastCarrito(prod.nombre, cant, (prod.precio * cant).toFixed(2));
}

// Actualiza el contador/badge del carrito en la cabecera
function actualizarBadgeCarrito() {
    const total = carrito.reduce((acc, i) => acc + i.cantidad, 0);
    let badge = document.getElementById('carrito-badge');
    if (!badge) {
        const btn = document.getElementById('btn-carrito');
        if (btn) {
            badge = document.createElement('span');
            badge.id = 'carrito-badge';
            badge.className = 'carrito-badge';
            btn.appendChild(badge);
        }
    }
    if (badge) badge.textContent = total > 0 ? total : '';
}

// Muestra un toast con detalle de agregado al carrito y enlace rápido a abrir carrito
function mostrarToastCarrito(producto, cant, total) {
    if (!document.getElementById('toastCarrito')) {
        document.body.insertAdjacentHTML('beforeend', `
        <div id="toastCarrito" class="toast align-items-center text-white bg-success border-0" role="alert" style="position:fixed;bottom:20px;right:20px;z-index:9999;">
            <div class="d-flex">
                <div class="toast-body" id="toastCarritoBody"></div>
                <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
            </div>
        </div>`);
    }
    document.getElementById('toastCarritoBody').innerHTML = `<strong>${producto}</strong><br>Cantidad: ${cant} | Total: S/ ${parseFloat(total).toFixed(2)}<br><a href="#" onclick="abrirCarrito()" class="text-white fw-bold">Ver carrito</a>`;
    new bootstrap.Toast(document.getElementById('toastCarrito')).show();
}

// Abre el modal del carrito (valida sesión y rol)
function abrirCarrito() {
    const sesion = obtenerSesion();
    if (!sesion) {
        abrirModal('modalLogin');
        return;
    }
    if (sesion.rol !== 'cliente' && (!Array.isArray(sesion.roles) || !sesion.roles.includes('cliente'))) {
        mostrarModalNoPermitido();
        return;
    }
    carrito = cargarCarritoDesdeCache();
    actualizarBadgeCarrito();
    renderCarritoModal();
    abrirModal('modalCarrito');
}

// Muestra un toast simple para casos donde el usuario no puede comprar
function mostrarToastCarritoSimple(msg) {
    if (!document.getElementById('toastCarrito')) {
        document.body.insertAdjacentHTML('beforeend', `
        <div id="toastCarrito" class="toast align-items-center text-white bg-warning border-0" role="alert" style="position:fixed;bottom:20px;right:20px;z-index:9999;">
            <div class="d-flex">
                <div class="toast-body" id="toastCarritoBody"></div>
                <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
            </div>
        </div>`);
    }
    document.getElementById('toastCarritoBody').innerHTML = msg;
    new bootstrap.Toast(document.getElementById('toastCarrito')).show();
}

// Renderiza las filas del carrito en el modal con controles para cambiar cantidades y eliminar
function renderCarritoModal() {
    const tbody = document.getElementById('tbody-carrito');
    const totalEl = document.getElementById('carrito-total');
    const btnCom = document.getElementById('btnConfirmarCompra');
    if (carrito.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted py-4">Tu carrito está vacío</td></tr>`;
        if (totalEl) totalEl.textContent = 'S/ 0.00';
        if (btnCom) btnCom.disabled = true;
        return;
    }
    if (btnCom) btnCom.disabled = false;
    tbody.innerHTML = carrito.map((item, i) => `
    <tr>
        <td>${item.imagen ? `<img src="${item.imagen}" alt="${item.nombre}" style="width:40px;height:40px;object-fit:cover;border-radius:6px;margin-right:8px;">` : '<i class="bi bi-box-seam me-2"></i>'}${item.nombre}</td>
        <td>S/ ${item.precio.toFixed(2)}</td>
        <td><div class="d-flex align-items-center gap-1"><button class="btn btn-sm btn-outline-secondary" onclick="cambiarCantCarrito(${i}, -1)">−</button><span>${item.cantidad}</span><button class="btn btn-sm btn-outline-secondary" onclick="cambiarCantCarrito(${i}, 1)">+</button></div></td>
        <td>S/ ${(item.precio * item.cantidad).toFixed(2)}</td>
        <td><button class="btn btn-sm btn-outline-danger" onclick="eliminarDelCarrito(${i})"><i class="bi bi-trash"></i></button></td>
    </tr>`).join('');
    const totalVal = carrito.reduce((acc, i) => acc + i.precio * i.cantidad, 0);
    if (totalEl) totalEl.textContent = `S/ ${totalVal.toFixed(2)}`;
}

// Cambia cantidad de un item dentro del carrito
function cambiarCantCarrito(index, delta) {
    const item = carrito[index];
    if (!item) return;
    const prod = _productosDB.find(p => Number(p.id) === Number(item.id));
    const maxStock = prod ? prod.stock : 99;
    item.cantidad = Math.max(1, Math.min(maxStock, item.cantidad + delta));
    guardarCarritoEnCache(carrito);
    renderCarritoModal();
    actualizarBadgeCarrito();
}

// Elimina elemento del carrito
function eliminarDelCarrito(index) {
    carrito.splice(index, 1);
    guardarCarritoEnCache(carrito);
    renderCarritoModal();
    actualizarBadgeCarrito();
}

// Inicia el flujo de compra (abre modal de método de pago)
function confirmarCompra() {
    const sesion = obtenerSesion();
    if (!sesion || carrito.length === 0) return;
    abrirModalMetodoPago();
}

// Abre el modal compartido de selección de método de pago para finalizar la compra del carrito
function abrirModalMetodoPago() {
    const totalVal = carrito.reduce((acc, i) => acc + i.precio * i.cantidad, 0);
    metodoPagoSeleccionado = null;
    const modalCarritoEl = document.getElementById('modalCarrito');
    const instanciaCarrito = modalCarritoEl ? bootstrap.Modal.getInstance(modalCarritoEl) : null;
    const abrirPago = () => {
        abrirModalMetodoPagoCompartido({
            total: totalVal,
            textoEfectivo: 'Efectivo (al recoger)',
            textoVolver: 'Volver al carrito',
            onVolver: () => abrirModal('modalCarrito'),
            onConfirmar: procesarPagoYCompra
        });
    };
    if (instanciaCarrito && modalCarritoEl.classList.contains('show')) {
        modalCarritoEl.addEventListener('hidden.bs.modal', abrirPago, { once: true });
        instanciaCarrito.hide();
    } else {
        abrirPago();
    }
}

// Procesa el pago y crea la compra en el backend, mostrando estados y feedback al usuario
async function procesarPagoYCompra(metodoElegido, ui) {
    const sesion = obtenerSesion();
    if (!sesion || carrito.length === 0) return;
    metodoPagoSeleccionado = metodoElegido || obtenerMetodoPagoModalSeleccionado();
    if (!metodoPagoSeleccionado) {
        ui?.mostrarError?.('Selecciona un método de pago para continuar.');
        return;
    }
    const btn = ui?.btnConfirmar || document.getElementById('btnFinalizarPago');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Procesando pago...';
    }
    try {
        const items = carrito.map(item => ({ idProducto: item.id, cantidad: item.cantidad }));
        const resp = await fetch('/api/compras', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idUsuario: sesion.id, items, metodoPago: metodoPagoSeleccionado }) });
        if (resp.status === 400) {
            const err = await resp.json();
            mostrarAlertaCompra(err.error || 'Error al procesar la compra', 'danger');
            ui?.cerrar?.();
            return;
        }
        if (!resp.ok) throw new Error('Error del servidor');
        const data = await resp.json();
        // Actualiza caché de productos tras compra y limpia carrito local
        fetch('/api/productos/activos').then(r => r.json()).then(p => { _productosDB = p.filter(prod => !prod.estado || prod.estado === 'Activo'); }).catch(() => { });
        carrito = [];
        guardarCarritoEnCache(carrito);
        actualizarBadgeCarrito();
        // Al cerrarse el modal, mostrar toast de éxito con resumen
        document.getElementById('modalMetodoPago')?.addEventListener('hidden.bs.modal', function handler() {
            mostrarToastCarrito('Compra realizada', 0, '0');
            const toastBody = document.getElementById('toastCarritoBody');
            if (toastBody) {
                toastBody.innerHTML = `<i class="bi bi-check-circle-fill me-1"></i>Compra exitosa. Total: S/ ${data.total?.toFixed(2) || '—'} (${metodoPagoSeleccionado})`;
            }
        }, { once: true });
        ui?.cerrar?.();
    } catch (e) {
        console.error(e);
        mostrarAlertaCompra('Error de conexión. Intenta de nuevo.', 'danger');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="bi bi-check-circle me-2"></i>Confirmar pago';
        }
    }
}

// Muestra una alerta tipo banner sobre el estado de la compra
function mostrarAlertaCompra(msg, tipo) {
    const alerta = document.getElementById('alertaCompra');
    if (!alerta) return;
    alerta.className = `alert alert-${tipo} py-2 text-center`;
    alerta.textContent = msg;
    alerta.classList.remove('d-none');
    setTimeout(() => alerta.classList.add('d-none'), 4000);
}
