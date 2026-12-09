// Devuelve el nombre completo del usuario en sesión (o null si no hay sesión)
function obtenerUsuarioLogueado() {
    const sesion = obtenerSesion();
    if (!sesion) return null;
    const nombres = sesion.nombres || sesion.nombre || '';
    const apellidos = sesion.apellidos || sesion.apellido || '';
    return (nombres + ' ' + apellidos).trim() || null;
}

// Solicita comentario existente por id de usuario desde la API
async function obtenerComentarioPorUsuario(idUsuario) {
    try {
        const resp = await fetch(`/api/comentarios/usuario/${idUsuario}`);
        if (!resp.ok) return null;
        return await resp.json();
    } catch (err) {
        console.error('Error obteniendo comentario de usuario:', err);
        return null;
    }
}

// Obtiene todos los comentarios disponibles en la BD
async function obtenerComentariosBD() {
    try {
        const resp = await fetch('/api/comentarios');
        if (!resp.ok) return [];
        return await resp.json();
    } catch (err) {
        console.error('Error obteniendo comentarios:', err);
        return [];
    }
}

// Paleta de acentos RGB reutilizada para nuevas tarjetas del carrusel 2D de comentarios
const COLORES_CARRUSEL_COMENTARIOS = [
    '86, 174, 232',
    '21, 101, 192',
    '14, 165, 233',
    '16, 185, 129',
    '245, 158, 11',
    '99, 102, 241'
];

// Obtiene un color RGB consistente para la tarjeta según su posición en el carrusel
function obtenerColorTarjetaComentario(indice = 0) {
    return COLORES_CARRUSEL_COMENTARIOS[Math.abs(indice) % COLORES_CARRUSEL_COMENTARIOS.length];
}

// Estado compartido para desplazamiento automático (izquierda a derecha) y arrastre manual
const estadoCarruselComentarios = {
    offsetPx: 0,
    baseWidth: 0,
    velocidadPxSeg: 55,
    sostenido: false,
    pointerId: null,
    ultimoX: 0,
    ultimoTimestamp: null,
    rafId: null,
    inicializado: false
};

// Mantiene el desplazamiento dentro de [-baseWidth, 0) para bucle continuo en ambos sentidos
function normalizarOffsetCarrusel(offset, baseWidth) {
    if (baseWidth <= 0) return 0;
    let normalizado = offset % baseWidth;
    if (normalizado > 0) normalizado -= baseWidth;
    if (normalizado === 0) normalizado = -baseWidth;
    return normalizado;
}

// Aplica la transformación 2D sobre la pista de comentarios
function aplicarTransformCarrusel(pista) {
    if (!pista) return;
    pista.style.transform = `translate3d(${estadoCarruselComentarios.offsetPx.toFixed(2)}px, 0, 0)`;
}

// Bucle rAF que mueve suavemente de izquierda a derecha mientras no esté sostenido con el clic
function iniciarBucleCarruselComentarios() {
    if (estadoCarruselComentarios.rafId !== null) return;
    const reducido = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducido) return;

    const paso = timestamp => {
        const pista = document.getElementById('carruselComentariosPista');
        if (!pista) {
            estadoCarruselComentarios.rafId = null;
            return;
        }
        if (estadoCarruselComentarios.ultimoTimestamp !== null &&
            !estadoCarruselComentarios.sostenido &&
            estadoCarruselComentarios.baseWidth > 0) {
            const dtSeg = Math.min((timestamp - estadoCarruselComentarios.ultimoTimestamp) / 1000, 0.05);
            estadoCarruselComentarios.offsetPx = normalizarOffsetCarrusel(
                estadoCarruselComentarios.offsetPx + estadoCarruselComentarios.velocidadPxSeg * dtSeg,
                estadoCarruselComentarios.baseWidth
            );
            aplicarTransformCarrusel(pista);
        }
        estadoCarruselComentarios.ultimoTimestamp = timestamp;
        estadoCarruselComentarios.rafId = window.requestAnimationFrame(paso);
    };

    estadoCarruselComentarios.rafId = window.requestAnimationFrame(paso);
}

// Sincroniza los clones y las métricas exactas del carrusel 2D de comentarios
function sincronizarCarruselComentarios() {
    const wrapper = document.getElementById('carruselComentariosWrapper');
    const pista = document.getElementById('carruselComentariosPista');
    const grid = document.getElementById('gridTestimonios');
    const clonContenedor = document.getElementById('gridTestimoniosClon');
    if (!wrapper || !pista || !grid || !clonContenedor) return;

    const items = Array.from(grid.children).filter(el => el.classList.contains('carrusel-comentario-item'));
    clonContenedor.innerHTML = '';

    if (items.length === 0) {
        estadoCarruselComentarios.baseWidth = 0;
        pista.style.transform = '';
        return;
    }

    const baseWidth = grid.getBoundingClientRect().width;
    if (baseWidth <= 0) return;

    const wrapperWidth = wrapper.getBoundingClientRect().width || window.innerWidth;
    const repeticiones = Math.max(1, Math.ceil(wrapperWidth / baseWidth));

    const fragment = document.createDocumentFragment();
    for (let r = 0; r < repeticiones; r++) {
        items.forEach(item => {
            const clon = item.cloneNode(true);
            clon.removeAttribute('id');
            clon.classList.remove('carrusel-item-sostenido');
            clon.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
            fragment.appendChild(clon);
        });
    }
    clonContenedor.appendChild(fragment);

    estadoCarruselComentarios.baseWidth = baseWidth;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        estadoCarruselComentarios.offsetPx = 0;
        pista.style.transform = '';
        return;
    }

    if (!estadoCarruselComentarios.inicializado) {
        estadoCarruselComentarios.offsetPx = -baseWidth;
        estadoCarruselComentarios.inicializado = true;
    } else {
        estadoCarruselComentarios.offsetPx = normalizarOffsetCarrusel(estadoCarruselComentarios.offsetPx, baseWidth);
    }
    aplicarTransformCarrusel(pista);
    iniciarBucleCarruselComentarios();
}

// Activa pausa y arrastre izquierda/derecha manteniendo clic sobre el carrusel o tarjeta
function inicializarControlCarruselComentarios() {
    const wrapper = document.getElementById('carruselComentariosWrapper');
    if (!wrapper) return;

    const soltarCarrusel = e => {
        if (!estadoCarruselComentarios.sostenido) return;
        if (e?.pointerId !== undefined &&
            estadoCarruselComentarios.pointerId !== null &&
            e.pointerId !== estadoCarruselComentarios.pointerId) {
            return;
        }
        if (estadoCarruselComentarios.pointerId !== null) {
            try {
                wrapper.releasePointerCapture?.(estadoCarruselComentarios.pointerId);
            } catch (_) {
                // Ignora si el navegador ya liberó la captura del puntero
            }
        }
        estadoCarruselComentarios.sostenido = false;
        estadoCarruselComentarios.pointerId = null;
        estadoCarruselComentarios.ultimoTimestamp = null;
        wrapper.classList.remove('carrusel-pausado');
        wrapper.querySelectorAll('.carrusel-item-sostenido').forEach(el => {
            el.classList.remove('carrusel-item-sostenido');
        });
    };

    wrapper.addEventListener('pointerdown', e => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        estadoCarruselComentarios.sostenido = true;
        estadoCarruselComentarios.pointerId = e.pointerId;
        estadoCarruselComentarios.ultimoX = e.clientX;
        wrapper.classList.add('carrusel-pausado');
        try {
            wrapper.setPointerCapture?.(e.pointerId);
        } catch (_) {
            // Navegadores sin soporte de captura continúan con listeners globales
        }
        const item = e.target.closest('.carrusel-comentario-item');
        if (item) {
            item.classList.add('carrusel-item-sostenido');
        }
    });

    wrapper.addEventListener('pointermove', e => {
        if (!estadoCarruselComentarios.sostenido || estadoCarruselComentarios.baseWidth <= 0) return;
        if (estadoCarruselComentarios.pointerId !== null && e.pointerId !== estadoCarruselComentarios.pointerId) return;
        const deltaX = e.clientX - estadoCarruselComentarios.ultimoX;
        if (deltaX === 0) return;
        estadoCarruselComentarios.ultimoX = e.clientX;
        estadoCarruselComentarios.offsetPx = normalizarOffsetCarrusel(
            estadoCarruselComentarios.offsetPx + deltaX,
            estadoCarruselComentarios.baseWidth
        );
        aplicarTransformCarrusel(document.getElementById('carruselComentariosPista'));
    });

    wrapper.addEventListener('dragstart', e => e.preventDefault());
    wrapper.addEventListener('pointerup', soltarCarrusel);
    wrapper.addEventListener('pointercancel', soltarCarrusel);
    window.addEventListener('pointerup', soltarCarrusel);
    window.addEventListener('pointercancel', soltarCarrusel);
    window.addEventListener('blur', soltarCarrusel);

    let resizeTimer = null;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(sincronizarCarruselComentarios, 150);
    });

    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(sincronizarCarruselComentarios);
    }
}

// Crea el DOM de una tarjeta de testimonio a partir del objeto comentario
function crearTarjetaComentario(comentario, indiceColor = 0) {
    const usuario = comentario.usuario;
    const iniciales = `${usuario.nombres?.charAt(0) || ''}${usuario.apellidos?.charAt(0) || ''}`.toUpperCase();
    const estrellasSVG = Array.from({ length: 5 }, (_, i) => i < comentario.estrellas ? '<i class="bi bi-star-fill"></i>' : '<i class="bi bi-star"></i>').join('');
    const item = document.createElement('div');
    item.className = 'carrusel-comentario-item';
    item.id = `comentario-usuario-${comentario.usuario.id}`;
    item.innerHTML = `
        <div class="card-testimonio h-100" style="--color-card: ${obtenerColorTarjetaComentario(indiceColor)};">
            <div class="estrellas mb-3" style="color: var(--celeste, #0d6efd);">${estrellasSVG}</div>
            <p>"${comentario.texto}"</p>
            <div class="testimonio-autor">
                <div class="testimonio-avatar">${iniciales}</div>
                <div>
                    <strong>${usuario.nombres} ${usuario.apellidos}</strong>
                    <span class="d-block text-muted" style="font-size:.78rem;">${comentario.vehiculo}</span>
                </div>
            </div>
        </div>`;
    return item;
}

// Añade al carrusel las tarjetas devueltas por la API si no existen ya
function renderizarComentariosBD(comentarios) {
    const grid = document.getElementById('gridTestimonios');
    if (!grid || !comentarios?.length) return;
    comentarios.forEach(comentario => {
        if (!document.getElementById(`comentario-usuario-${comentario.usuario.id}`)) {
            grid.appendChild(crearTarjetaComentario(comentario, grid.children.length));
        }
    });
    sincronizarCarruselComentarios();
}

// Estado y handlers para selección de estrellas en el modal de comentario
let estrellaSeleccionada = 0;
document.querySelectorAll('.star-sel').forEach(star => {
    star.addEventListener('mouseover', function () {
        resaltarEstrellas(+this.dataset.val);
    });
    star.addEventListener('mouseout', function () {
        resaltarEstrellas(estrellaSeleccionada);
    });
    star.addEventListener('click', function () {
        estrellaSeleccionada = +this.dataset.val;
        resaltarEstrellas(estrellaSeleccionada);
        document.getElementById('starError').classList.add('d-none');
    });
});

// Pinta las estrellas según el valor pasado
function resaltarEstrellas(n) {
    document.querySelectorAll('.star-sel').forEach(s => {
        const v = +s.dataset.val;
        s.classList.toggle('bi-star-fill', v <= n);
        s.classList.toggle('bi-star', v > n);
        s.style.color = v <= n ? 'var(--celeste, #0d6efd)' : '#ccc';
    });
}

// Contador del textarea del comentario
document.getElementById('comTexto')?.addEventListener('input', function () {
    document.getElementById('comContador').textContent = this.value.length + ' / 300';
});

// Abre el modal de comentario: valida sesión, carga comentario existente y prepara UI
document.getElementById('btnAbrirComentario')?.addEventListener('click', async function () {
    const sesion = obtenerSesion();
    const usuario = obtenerUsuarioLogueado();
    if (!usuario) {
        abrirModal('modalLogin');
        const loginError = document.getElementById('loginError');
        if (loginError) {
            loginError.classList.remove('d-none', 'alert-danger');
            loginError.innerHTML = '<i class="bi bi-info-circle me-2"></i>Inicia sesión para dejar tu comentario.';
            loginError.classList.add('alert-info');
        }
        return;
    }
    if (sesion.rol !== 'cliente' && (!Array.isArray(sesion.roles) || !sesion.roles.includes('cliente'))) {
        mostrarModalNoPermitidoComentario();
        return;
    }
    const guardado = await obtenerComentarioPorUsuario(sesion.id);
    if (guardado) {
        estrellaSeleccionada = guardado.estrellas;
        resaltarEstrellas(estrellaSeleccionada);
        document.getElementById('comVehiculo').value = guardado.vehiculo;
        document.getElementById('comTexto').value = guardado.texto;
        document.getElementById('comContador').textContent = guardado.texto.length + ' / 300';
        document.getElementById('tituloModalComentario').innerHTML = '<i class="bi bi-pencil-square me-2"></i>Editar mi comentario';
        document.getElementById('btnEnviarComentario').innerHTML = '<i class="bi bi-check2-circle me-2"></i>Actualizar comentario';
        document.getElementById('btnEliminarComentario')?.classList.remove('d-none');
    } else {
        resetModalComentario();
        document.getElementById('tituloModalComentario').innerHTML = '<i class="bi bi-chat-left-text me-2"></i>Dejar mi comentario';
        document.getElementById('btnEnviarComentario').innerHTML = '<i class="bi bi-send me-2"></i>Publicar comentario';
        document.getElementById('btnEliminarComentario')?.classList.add('d-none');
    }
    abrirModal('modalComentario');
});

// Muestra modal informativo cuando el rol no permite comentar
function mostrarModalNoPermitidoComentario() {
    let modal = document.getElementById('modalNoPermitidoComentario');
    if (!modal) {
        document.body.insertAdjacentHTML('beforeend', `
        <div class="modal fade" id="modalNoPermitidoComentario" tabindex="-1" aria-hidden="true">
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content">
                    <div class="modal-header justify-content-center" style="background:var(--azul-oscuro,#0d1b2a);">
                        <h6 class="modal-title text-white fw-bold"><i class="bi bi-shield-exclamation me-2"></i>Acción no disponible</h6>
                    </div>
                    <div class="modal-body text-center py-4 px-4">
                        <div style="font-size:3rem; color:var(--celeste,#56aee8);"><i class="bi bi-chat-square-x"></i></div>
                        <h5 class="mt-3 mb-2 fw-bold text-dark">Solo los clientes pueden comentar</h5>
                        <p class="text-muted small mb-3">
                            Tu cuenta se encuentra actualmente con el rol de <strong id="rolComentarioNoPermitido" class="text-capitalize text-primary"></strong>. Para publicar o gestionar comentarios, por favor cambia a tu rol de <strong>Cliente</strong>.
                        </p>
                    </div>
                    <div class="modal-footer border-0 justify-content-center gap-2 pb-4">
                        <button type="button" class="btn btn-primary px-3 fw-semibold" onclick="cambiarRolDirecto('cliente')">
                            <i class="bi bi-arrow-repeat me-1"></i>Cambiar a rol Cliente
                        </button>
                        <button type="button" class="btn btn-outline-secondary px-3" data-bs-dismiss="modal">Entendido</button>
                    </div>
                </div>
            </div>
        </div>`);
        modal = document.getElementById('modalNoPermitidoComentario');
    }
    const sesion = typeof obtenerSesion === 'function' ? obtenerSesion() : null;
    const rolEl = document.getElementById('rolComentarioNoPermitido');
    if (rolEl && sesion) {
        rolEl.textContent = sesion.rol === 'administrador' ? 'administrador' : 'gerente';
    }
    abrirModal('modalNoPermitidoComentario');
}

// Restaura el modal de comentario a estado inicial
function resetModalComentario() {
    estrellaSeleccionada = 0;
    resaltarEstrellas(0);
    document.getElementById('comVehiculo').value = '';
    document.getElementById('comTexto').value = '';
    document.getElementById('comContador').textContent = '0 / 300';
    document.getElementById('comVehiculo').classList.remove('is-invalid');
    document.getElementById('comTexto').classList.remove('is-invalid');
    document.getElementById('starError').classList.add('d-none');
    document.getElementById('comTextoError').style.visibility = 'hidden';
}

// Handler para enviar/actualizar comentario: valida campos, llama a la API y actualiza UI
document.getElementById('btnEnviarComentario')?.addEventListener('click', async function () {
    const sesion = obtenerSesion();
    const usuario = obtenerUsuarioLogueado();
    if (!usuario || !sesion) return;
    const vehiculo = document.getElementById('comVehiculo').value.trim();
    const texto = document.getElementById('comTexto').value.trim();
    let valido = true;
    if (estrellaSeleccionada === 0) {
        document.getElementById('starError').classList.remove('d-none');
        valido = false;
    }
    const inpVeh = document.getElementById('comVehiculo');
    if (vehiculo.length < 3) {
        inpVeh.classList.add('is-invalid');
        valido = false;
    } else {
        inpVeh.classList.remove('is-invalid');
    }
    const inpTxt = document.getElementById('comTexto');
    const txtErr = document.getElementById('comTextoError');
    if (texto.length < 20) {
        inpTxt.classList.add('is-invalid');
        txtErr.style.visibility = 'visible';
        valido = false;
    } else {
        inpTxt.classList.remove('is-invalid');
        txtErr.style.visibility = 'hidden';
    }
    if (!valido) return;
    const comentarioData = { texto, vehiculo, estrellas: estrellaSeleccionada };
    const existente = await obtenerComentarioPorUsuario(sesion.id);
    const url = existente ? `/api/comentarios/usuario/${sesion.id}` : '/api/comentarios';
    const method = existente ? 'PUT' : 'POST';
    const resp = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(comentarioData) });
    if (!resp.ok) {
        const error = await resp.json().catch(() => ({}));
        mostrarToastExito(error.error || 'No se pudo guardar el comentario.');
        return;
    }
    const comentarioGuardado = await resp.json();
    actualizarTarjetaComentario(comentarioGuardado, usuario, sesion.id);
    bootstrap.Modal.getOrCreateInstance(document.getElementById('modalComentario')).hide();
    document.getElementById('btnEliminarComentario')?.classList.remove('d-none');
    mostrarToastExito(existente ? 'Tu comentario fue actualizado.' : `¡Gracias, ${usuario.split(' ')[0]}! Tu comentario fue publicado.`);
});

// Crea o actualiza la tarjeta visible del comentario publicado por el usuario
function actualizarTarjetaComentario(comentario, usuarioNombre, usuarioId) {
    const grid = document.getElementById('gridTestimonios');
    if (!grid) return;
    const iniciales = usuarioNombre.split(' ').slice(0, 2).map(p => p[0].toUpperCase()).join('');
    const estrellasSVG = Array.from({ length: 5 }, (_, i) => i < comentario.estrellas ? '<i class="bi bi-star-fill"></i>' : '<i class="bi bi-star"></i>').join('');
    const idTarjeta = `comentario-usuario-${usuarioId}`;
    let tarjeta = document.getElementById(idTarjeta);
    let colorRgb = tarjeta?.querySelector('.card-testimonio')?.style.getPropertyValue('--color-card')?.trim();
    if (!tarjeta) {
        const item = document.createElement('div');
        item.className = 'carrusel-comentario-item';
        item.id = idTarjeta;
        colorRgb = obtenerColorTarjetaComentario(grid.children.length);
        grid.appendChild(item);
        tarjeta = item;
    } else if (!colorRgb) {
        colorRgb = obtenerColorTarjetaComentario(Array.from(grid.children).indexOf(tarjeta));
    }
    tarjeta.innerHTML = `
        <div class="card-testimonio h-100" style="--color-card: ${colorRgb};">
            <div class="estrellas mb-3" style="color: var(--celeste, #0d6efd);">${estrellasSVG}</div>
            <p style="text-align: justify;">"${comentario.texto}"</p>
            <div class="testimonio-autor">
                <div class="testimonio-avatar">${iniciales}</div>
                <div>
                    <strong>${usuarioNombre}</strong>
                    <span class="d-block text-muted" style="font-size:.78rem;">${comentario.vehiculo}</span>
                </div>
            </div>
        </div>`;
    sincronizarCarruselComentarios();
}

// Elimina la tarjeta del DOM para un usuario concreto
function eliminarTarjetaComentario(usuarioId) {
    const tarjeta = document.getElementById(`comentario-usuario-${usuarioId}`);
    if (tarjeta) {
        tarjeta.remove();
        sincronizarCarruselComentarios();
    }
}

// Elimina comentario vía API y actualiza UI
async function eliminarComentario() {
    const sesion = obtenerSesion();
    if (!sesion) return;
    const resp = await fetch(`/api/comentarios/usuario/${sesion.id}`, { method: 'DELETE' });
    if (!resp.ok) {
        const error = await resp.json().catch(() => ({}));
        mostrarToastExito(error.error || 'No se pudo eliminar el comentario.');
        return;
    }
    eliminarTarjetaComentario(sesion.id);
    bootstrap.Modal.getOrCreateInstance(document.getElementById('modalComentario')).hide();
    resetModalComentario();
    document.getElementById('btnEliminarComentario')?.classList.add('d-none');
    mostrarToastExito('Tu comentario fue eliminado.');
}

// Muestra un toast genérico de éxito/feedback
function mostrarToastExito(mensaje) {
    let contenedor = document.getElementById('toastContenedor');
    if (!contenedor) {
        contenedor = document.createElement('div');
        contenedor.id = 'toastContenedor';
        contenedor.className = 'position-fixed bottom-0 end-0 p-3';
        contenedor.style.zIndex = '9999';
        document.body.appendChild(contenedor);
    }
    const id = 'toast_' + Date.now();
    contenedor.innerHTML = `
        <div id="${id}" class="toast align-items-center text-bg-primary border-0" role="alert" aria-live="assertive">
            <div class="d-flex">
                <div class="toast-body"><i class="bi bi-check-circle me-2"></i>${mensaje}</div>
                <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
            </div>
        </div>`;
    const toastEl = document.getElementById(id);
    new bootstrap.Toast(toastEl, { delay: 4000 }).show();
}

// Carga inicial: Inicializa carrusel 2D de comentarios y actualiza tarjeta del usuario si existe
document.addEventListener('DOMContentLoaded', async () => {
    inicializarControlCarruselComentarios();
    sincronizarCarruselComentarios();

    const comentarios = await obtenerComentariosBD();
    renderizarComentariosBD(comentarios);
    const sesion = obtenerSesion();
    if (sesion && sesion.rol === 'cliente') {
        const guardado = await obtenerComentarioPorUsuario(sesion.id);
        if (guardado) {
            const usuario = obtenerUsuarioLogueado();
            actualizarTarjetaComentario(guardado, usuario, sesion.id);
        }
    }
    document.getElementById('btnEliminarComentario')?.addEventListener('click', async function () {
        await eliminarComentario();
    });

    // Carga dinámica concurrente de los 5 servicios más usados y los 8 productos más vendidos
    await Promise.all([cargarServiciosDestacados(), cargarProductosDestacados()]);
});

// Mapa de palabras clave a iconos Bootstrap para mostrar en las tarjetas de servicio
const ICONOS_SERV_INICIO = {
    'aceite': 'bi-droplet-fill',
    'lubric': 'bi-droplet-fill',
    'eléctric': 'bi-battery-charging',
    'electr': 'bi-battery-charging',
    'manten': 'bi-gear-fill',
    'diagnós': 'bi-speedometer2',
    'diagnos': 'bi-speedometer2',
    'alineac': 'bi-arrows-angle-expand',
    'freno': 'bi-shield-check',
    'suspens': 'bi-shield-check',
    'aire': 'bi-wind',
    'combustible': 'bi-fuel-pump-fill',
    'inyect': 'bi-fuel-pump-fill',
    'refriger': 'bi-thermometer-half',
    'motor': 'bi-wrench-adjustable',
    'revisión': 'bi-car-front-fill',
    'revision': 'bi-car-front-fill',
    'tecnica': 'bi-car-front-fill',
    'técnica': 'bi-car-front-fill',
    'transmis': 'bi-arrow-repeat',
    'lavado': 'bi-droplet',
    'pintura': 'bi-brush-fill'
};

function obtenerIconoServicioInicio(nombre) {
    const lower = (nombre || '').toLowerCase();
    for (const [key, icon] of Object.entries(ICONOS_SERV_INICIO)) {
        if (lower.includes(key)) return icon;
    }
    return 'bi-gear-fill';
}

function obtenerRutaServiciosInicio() {
    const sesion = typeof obtenerSesion === 'function' ? obtenerSesion() : null;
    if (sesion && sesion.rol && sesion.id != null) {
        return `/servicios/${encodeURIComponent(sesion.rol)}/${encodeURIComponent(sesion.id)}`;
    }
    return '/servicios';
}

// Carga los 5 servicios activos más utilizados desde la BD y agrega la card de servicio personalizado
async function cargarServiciosDestacados() {
    const grid = document.getElementById('gridServiciosDestacados');
    if (!grid) return;
    try {
        const resp = await fetch('/api/servicios/mas-usados');
        if (!resp.ok) throw new Error('Error al consultar los servicios más usados');
        const servicios = await resp.json();
        renderizarServiciosDestacados(Array.isArray(servicios) ? servicios.slice(0, 5) : [], grid);
    } catch (err) {
        console.error('Error al cargar servicios destacados:', err);
        renderizarServiciosDestacados([], grid);
    }
}

// Renderiza las flip cards 3D para los 5 servicios más usados + tarjeta Personalizado
function renderizarServiciosDestacados(servicios, grid) {
    const rutaServicios = obtenerRutaServiciosInicio();
    const cardsServicios = servicios.map(s => {
        const nombre = s.nombre || 'Servicio';
        const nombreHtml = escapeHtml(nombre);
        const descHtml = escapeHtml(s.descripcion || 'Servicio profesional con garantía de calidad.');
        const catHtml = escapeHtml((s.categoria && s.categoria.trim()) ? s.categoria.trim() : 'Servicio');
        const horas = Math.max(1, Number(s.duracionHoras) || 1);
        const horaHtml = horas === 1 ? '1 hr' : `${horas} hrs`;
        const precioNum = Number(s.precioBase);
        const precioHtml = Number.isFinite(precioNum) ? precioNum.toFixed(2) : '0.00';
        const icono = obtenerIconoServicioInicio(nombre);
        const imagen = typeof s.imagen === 'string' && /^(https?:\/\/|\/|data:image\/)/i.test(s.imagen.trim())
            ? s.imagen.trim().replace(/'/g, '%27').replace(/"/g, '%22')
            : '';
        const bgStyle = imagen ? `style="background-image: url('${imagen}');"` : '';

        return `
        <div class="col-12 col-sm-6 col-lg-4">
            <div class="card-servicio-flip" tabindex="0">
                <div class="card-servicio-flip-inner">
                    <div class="card-servicio-flip-front">
                        <div class="card-servicio-flip-front-body" ${bgStyle}>
                            <div class="card-servicio-flip-icono"><i class="bi ${icono}" aria-hidden="true"></i></div>
                            <h5 class="card-servicio-flip-titulo-frente">${nombreHtml}</h5>
                            <span class="card-servicio-flip-precio">S/ ${precioHtml}</span>
                        </div>
                    </div>
                    <div class="card-servicio-flip-back">
                        <div class="card-servicio-flip-orbs" aria-hidden="true">
                            <div class="card-servicio-flip-orb orb-1"></div>
                            <div class="card-servicio-flip-orb orb-2"></div>
                            <div class="card-servicio-flip-orb orb-3"></div>
                        </div>
                        <div class="card-servicio-flip-back-panel">
                            <h6 class="card-servicio-flip-titulo-atras">${nombreHtml}</h6>
                            <p class="card-servicio-flip-desc">${descHtml}</p>
                            <div class="card-servicio-flip-meta">
                                <span class="card-servicio-flip-cat"><i class="bi bi-tag-fill me-1" aria-hidden="true"></i>${catHtml}</span>
                                <span class="card-servicio-flip-hora"><i class="bi bi-clock me-1" aria-hidden="true"></i>${horaHtml}</span>
                            </div>
                            <div class="text-center">
                                <a href="${rutaServicios}" data-nav-servicios="true" class="btn-servicio-flip-ver">Ver más <i class="bi bi-arrow-right" aria-hidden="true"></i></a>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>`;
    }).join('');

    const cardPersonalizado = `
        <div class="col-12 col-sm-6 col-lg-4">
            <div class="card-servicio-flip" tabindex="0">
                <div class="card-servicio-flip-inner">
                    <div class="card-servicio-flip-front">
                        <div class="card-servicio-flip-front-body card-servicio-flip-personalizado-front">
                            <div class="card-servicio-flip-icono-grande"><i class="bi bi-sliders" aria-hidden="true"></i></div>
                            <strong class="card-servicio-flip-cta-texto">¿Necesitas otro servicio?</strong>
                        </div>
                    </div>
                    <div class="card-servicio-flip-back">
                        <div class="card-servicio-flip-orbs" aria-hidden="true">
                            <div class="card-servicio-flip-orb orb-1"></div>
                            <div class="card-servicio-flip-orb orb-2"></div>
                            <div class="card-servicio-flip-orb orb-3"></div>
                        </div>
                        <div class="card-servicio-flip-back-panel">
                            <h6 class="card-servicio-flip-titulo-atras">Servicio Personalizado</h6>
                            <p class="card-servicio-flip-desc">¿No encontraste lo que buscas? Cuéntanos qué necesita tu vehículo y nuestro equipo te brindará una atención a medida.</p>
                            <div class="card-servicio-flip-acciones-custom">
                                <a href="${rutaServicios}" data-nav-servicios="true" class="btn btn-sm btn-flip-personalizado"><i class="bi bi-sliders me-1" aria-hidden="true"></i>Personalizado</a>
                                <a href="https://api.whatsapp.com/send/?phone=51949833092&text&type=phone_number&app_absent=0" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-flip-whatsapp"><i class="bi bi-whatsapp me-1" aria-hidden="true"></i>Contáctanos</a>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>`;

    grid.innerHTML = cardsServicios + cardPersonalizado;

    grid.querySelectorAll('a[data-nav-servicios="true"]').forEach(enlace => {
        enlace.addEventListener('click', e => {
            e.preventDefault();
            navegarConParametro('/servicios');
        });
    });

    // En pantallas táctiles permite girar la tarjeta con un toque y activar los enlaces con el segundo toque
    grid.querySelectorAll('.card-servicio-flip').forEach(card => {
        card.addEventListener('click', e => {
            if (!window.matchMedia('(hover: none)').matches) return;
            const enLink = e.target.closest('a');
            if (enLink && card.classList.contains('is-flipped')) return;
            if (enLink) e.preventDefault();
            const yaVolteada = card.classList.contains('is-flipped');
            grid.querySelectorAll('.card-servicio-flip.is-flipped').forEach(otra => {
                if (otra !== card) otra.classList.remove('is-flipped');
            });
            card.classList.toggle('is-flipped', !yaVolteada);
        });
    });
}

// Carga los productos activos más vendidos desde el ranking calculado por el servidor
async function cargarProductosDestacados() {
    const grid = document.getElementById('gridProductosDestacados');
    if (!grid) return;
    try {
        const resp = await fetch('/api/productos/mas-vendidos');
        if (!resp.ok) throw new Error('Error al consultar los productos más vendidos');
        const productos = await resp.json();
        if (!productos || productos.length === 0) {
            grid.innerHTML = '<div class="col-12 text-center text-muted py-4"><i class="bi bi-box-seam me-2"></i>Aún no hay productos vendidos para destacar.</div>';
            return;
        }
        renderizarProductosDestacados(productos, grid);
    } catch (err) {
        console.error('Error al cargar productos destacados:', err);
        grid.innerHTML = '<div class="col-12 text-center text-muted py-4"><i class="bi bi-exclamation-circle me-2"></i>No se pudieron cargar los productos destacados.</div>';
    }
}

// Renderiza hasta 8 cards dinámicas de los productos más vendidos
function renderizarProductosDestacados(productos, grid) {
    const iconos = { 'herramienta': 'bi-wrench-adjustable', 'repuesto': 'bi-disc', 'aceite': 'bi-droplet-half', 'perno': 'bi-nut', 'filtro': 'bi-funnel' };
    const badgeMap = {
        'Popular': 'badge-producto',
        'Nuevo': 'badge-producto badge-nuevo',
        'Oferta': 'badge-producto badge-oferta'
    };

    const sesionActual = typeof obtenerSesion === 'function' ? obtenerSesion() : null;
    const rutaBaseProductos = (sesionActual && sesionActual.rol && sesionActual.id != null)
        ? `/productos/${encodeURIComponent(sesionActual.rol)}/${encodeURIComponent(sesionActual.id)}`
        : '/productos';

    grid.innerHTML = productos.map(p => {
        const catNombre = p.categoriaNombre || 'General';
        const nombre = p.nombre || 'Producto';
        const key = (catNombre + ' ' + nombre).toLowerCase();
        const iconKey = Object.keys(iconos).find(k => key.includes(k));
        const icono = iconKey ? iconos[iconKey] : 'bi-box-seam';
        const categoriaHtml = escapeHtml(catNombre);
        const nombreHtml = escapeHtml(nombre);
        const idProd = p.id != null ? String(p.id) : '';
        const hrefProducto = idProd ? `${rutaBaseProductos}?producto=${encodeURIComponent(idProd)}` : rutaBaseProductos;

        const badgeHtml = p.etiqueta && badgeMap[p.etiqueta]
            ? `<span class="${badgeMap[p.etiqueta]}">${escapeHtml(p.etiqueta)}</span>`
            : '';

        const imagen = typeof p.imagen === 'string' && /^(https?:\/\/|\/|data:image\/)/i.test(p.imagen.trim())
            ? escapeHtml(p.imagen.trim())
            : '';
        const imgHtml = imagen
            ? `<img src="${imagen}" alt="${nombreHtml}" loading="lazy" decoding="async">`
            : `<i class="bi ${icono}"></i>`;
        const precio = Number(p.precio);
        const precioHtml = Number.isFinite(precio) ? precio.toFixed(2) : '0.00';

        return `
        <div class="col-12 col-sm-6 col-lg-3">
            <div class="card-producto h-100 d-flex flex-column">
                <div class="card-producto-img">
                    ${imgHtml}
                    ${badgeHtml}
                </div>
                <div class="card-producto-body d-flex flex-column flex-grow-1">
                    <span class="card-producto-cat"><i class="bi bi-tag-fill" aria-hidden="true"></i><span>${categoriaHtml}</span></span>
                    <div class="card-producto-detalles">
                        <h6 class="card-producto-titulo">${nombreHtml}</h6>
                        <span class="card-producto-precio">S/ ${precioHtml}</span>
                    </div>
                    <div class="card-producto-acciones">
                        <a href="${hrefProducto}" data-producto-id="${escapeHtml(idProd)}" class="btn btn-sm btn-ver-destacado" aria-label="Ver ${nombreHtml}"><span class="btn-ver-destacado-fondo" aria-hidden="true"><svg class="btn-ver-destacado-icono" viewBox="0 0 24 24" fill="none"><path d="M4 12h15m-6-6 6 6-6 6"></path></svg></span><span class="btn-ver-destacado-texto">Ver</span></a>
                    </div>
                </div>
            </div>
        </div>`;
    }).join('');

    // Asocia navegación hacia el catálogo ubicando y abriendo el modal del producto seleccionado
    grid.querySelectorAll('.btn-ver-destacado').forEach(btn => {
        btn.addEventListener('click', function (e) {
            e.preventDefault();
            const idProd = (this.dataset.productoId || '').trim();
            if (idProd) {
                try {
                    sessionStorage.setItem('productoDetallePendiente', idProd);
                } catch (err) { /* ignore */ }
                navegarConParametro('/productos', `?producto=${encodeURIComponent(idProd)}`);
                return;
            }
            navegarConParametro('/productos');
        });
    });
}

// Listeners adicionales para navegación con parámetros desde banners y cards
document.addEventListener('DOMContentLoaded', () => {
    const verTodos = document.querySelector('.seccion-productos .text-center a.btn-primary');
    if (verTodos) {
        verTodos.addEventListener('click', function (e) {
            e.preventDefault();
            navegarConParametro('/productos');
        });
    }
    document.querySelectorAll('#carrusel-principal a').forEach(a => {
        try {
            const href = a.getAttribute('href') || '';
            if (href.includes('/productos')) {
                a.addEventListener('click', function (e) {
                    e.preventDefault();
                    navegarConParametro('/productos');
                });
            }
        } catch (err) { /* ignore */ }
    });
    document.querySelectorAll('a').forEach(a => {
        try {
            const href = a.getAttribute('href') || a.getAttribute('th:href') || '';
            if (href.includes('/nosotros')) {
                a.addEventListener('click', function (e) {
                    e.preventDefault();
                    navegarConParametro('/nosotros');
                });
            }
        } catch (err) { /* ignore */ }
    });
});
