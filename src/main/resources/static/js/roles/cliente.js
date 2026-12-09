// Endpoints usados por la vista de cliente
const API = { usuarios: '/api/usuarios', compras: '/api/compras', citas: '/api/citas', servicios: '/api/servicios' };

// Estado local: Sesión del usuario
let sesion = null;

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

// Inicialización: Valida sesión y carga compras/citas y componentes UI
document.addEventListener('DOMContentLoaded', async () => {
    sesion = obtenerSesion();
    if (!sesion || sesion.rol !== 'cliente') {
        window.location.href = '/inicio';
        return;
    }
    actualizarNavbar();
    verificarBotonCambiarRol();
    await Promise.all([cargarPerfilCliente(), cargarCompras(), cargarCitas()]);
    poblarPerfil();
    iniciarEdicion();
    iniciarBuscadorCompras();
    iniciarFiltrosServicios();
    iniciarSincronizacionUrl();
    await cargarMisMensajesCliente();
});

// Hace visible el botón de cambiar rol únicamente para cuentas que tienen rol administrador o gerente
async function verificarBotonCambiarRol() {
    const item = document.getElementById('item-cambiar-rol');
    if (!item) return;

    let s = (typeof obtenerSesion === 'function') ? obtenerSesion() : null;
    if (s && Array.isArray(s.roles) && s.roles.length > 0) {
        const roles = s.roles.map(r => String(r).toLowerCase());
        const esAdminOGerente = roles.includes('administrador') || roles.includes('gerente') || roles.length > 1;
        if (esAdminOGerente) {
            item.classList.remove('d-none');
            return;
        }
    }

    // Sincronización en vivo con el servidor para detectar asignación reciente de privilegios
    try {
        const resp = await fetch('/api/usuarios/roles-disponibles');
        if (resp.ok) {
            const data = await resp.json();
            const roles = Array.isArray(data.roles) ? data.roles.map(r => String(r).toLowerCase()) : [];
            if (s) {
                s.roles = roles;
                guardarSesion(s);
            }
            const esAdminOGerente = roles.includes('administrador') || roles.includes('gerente') || roles.length > 1;
            if (esAdminOGerente) {
                item.classList.remove('d-none');
            } else {
                item.classList.add('d-none');
            }
        }
    } catch (e) {
        console.warn('No se pudo verificar roles disponibles:', e);
    }
}

// Sincroniza la pestaña activa con la URL del navegador al usar los botones de atrás/adelante
window.addEventListener('popstate', (e) => {
    if (e.state?.tab) activarTab(e.state.tab);
});

async function cargarPerfilCliente() {
    try {
        const respuesta = await fetch(`${API.usuarios}/${sesion.id}`);
        if (!respuesta.ok) throw new Error(`No se pudo cargar el perfil (${respuesta.status}).`);
        const perfil = await respuesta.json();
        ['nombres', 'apellidos', 'email', 'telefono', 'ciudad', 'fechaRegistro'].forEach(campo => {
            if (perfil[campo] !== undefined && perfil[campo] !== null) sesion[campo] = perfil[campo];
        });
        guardarSesion(sesion);
    } catch (error) {
        console.error('Error cargando el perfil del cliente:', error);
    }
}

function formatearMesRegistro(fechaRegistro) {
    const coincidencia = String(fechaRegistro || '').match(/^(\d{4})-(\d{2})/);
    if (!coincidencia) return '—';
    const anio = Number(coincidencia[1]);
    const mes = Number(coincidencia[2]);
    if (mes < 1 || mes > 12) return '—';
    const nombreMes = new Intl.DateTimeFormat('es-PE', { month: 'short' }).format(new Date(anio, mes - 1, 1));
    return `${nombreMes.charAt(0).toUpperCase()}${nombreMes.slice(1)} ${anio}`;
}

// Rellena el perfil del cliente con datos de la sesión
function poblarPerfil() {
    document.getElementById('hero-nombre').textContent = `${sesion.nombres || ''} ${sesion.apellidos || ''}`.trim();
    document.getElementById('inp-nombres').value = sesion.nombres || '';
    document.getElementById('inp-apellidos').value = sesion.apellidos || '';
    document.getElementById('inp-email').value = sesion.email || '';
    document.getElementById('inp-tel').value = sesion.telefono || '';
    const inpCiudad = document.getElementById('inp-ciudad');
    if (inpCiudad) inpCiudad.value = sesion.ciudad || '';
    const miembroDesde = document.getElementById('hero-miembro-desde');
    if (miembroDesde) {
        const icono = miembroDesde.querySelector('i');
        miembroDesde.replaceChildren();
        if (icono) miembroDesde.append(icono, document.createTextNode(' '));
        const texto = document.createElement('span');
        texto.textContent = `Miembro desde ${formatearMesRegistro(sesion.fechaRegistro)}`;
        miembroDesde.appendChild(texto);
    }
}

// Habilita la edición inline del perfil (guardar, cancelar)
function iniciarEdicion() {
    const btnEditar = document.getElementById('btnEditar');
    const btnGuardar = document.getElementById('btnGuardar');
    const btnCancelar = document.getElementById('btnCancelar');
    const accionesWrap = document.getElementById('acciones-editar');
    const alerta = document.getElementById('alertaGuardado');
    const inputsEditables = ['inp-nombres', 'inp-apellidos', 'inp-email', 'inp-tel', 'inp-ciudad'].map(id => document.getElementById(id)).filter(Boolean);
    let valoresOriginales = {};
    if (!btnEditar) return;
    btnEditar.addEventListener('click', () => {
        inputsEditables.forEach(inp => {
            valoresOriginales[inp.id] = inp.value;
            inp.disabled = false;
        });
        accionesWrap.classList.remove('d-none');
        alerta.classList.add('d-none');
        btnEditar.innerHTML = '<i class="bi bi-pencil-fill me-1"></i>Editando…';
        btnEditar.disabled = true;
    });
    btnGuardar.addEventListener('click', async () => {
        const nombres = document.getElementById('inp-nombres').value.trim();
        const apellidos = document.getElementById('inp-apellidos').value.trim();
        const email = document.getElementById('inp-email').value.trim();
        const telefono = document.getElementById('inp-tel').value.trim();
        const ciudad = document.getElementById('inp-ciudad')?.value.trim() || '';
        if (nombres.length < 2 || nombres.length > 50 || apellidos.length < 2 || apellidos.length > 50) {
            mostrarToast('Nombres y apellidos deben tener entre 2 y 50 caracteres.', 'error');
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            mostrarToast('Ingresa un correo electrónico válido.', 'error');
            return;
        }
        if (!/^9(?!87654321)[0-9]{8}$/.test(telefono)) {
            mostrarToast('Ingresa 9 dígitos y comienza con 9.', 'error');
            return;
        }
        if (ciudad.length > 50) {
            mostrarToast('La ciudad no puede superar los 50 caracteres.', 'error');
            return;
        }
        try {
            const resp = await fetch(`${API.usuarios}/${sesion.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombres, apellidos, email, telefono, ciudad }) });
            if (!resp.ok) {
                const data = resp.headers.get('content-type')?.includes('application/json') ? await resp.json() : {};
                const mensaje = data.fieldErrors ? Object.values(data.fieldErrors)[0] : data.error;
                mostrarToast(mensaje || 'Error al guardar los cambios.', 'error');
                return;
            }
            sesion.nombres = nombres;
            sesion.apellidos = apellidos;
            sesion.email = email;
            sesion.telefono = telefono;
            sesion.ciudad = ciudad;
            guardarSesion(sesion);
            document.getElementById('hero-nombre').textContent = `${nombres} ${apellidos}`;
            inputsEditables.forEach(inp => inp.disabled = true);
            accionesWrap.classList.add('d-none');
            alerta.classList.remove('d-none');
            setTimeout(() => alerta.classList.add('d-none'), 3500);
            resetBtnEditar();
            mostrarToast('Perfil actualizado correctamente', 'success');
        } catch (e) {
            mostrarToast('Error de conexión', 'error');
        }
    });
    btnCancelar.addEventListener('click', () => {
        inputsEditables.forEach(inp => {
            inp.value = valoresOriginales[inp.id] ?? '';
            inp.disabled = true;
        });
        accionesWrap.classList.add('d-none');
        alerta.classList.add('d-none');
        resetBtnEditar();
    });
    function resetBtnEditar() {
        btnEditar.innerHTML = '<i class="bi bi-pencil me-1"></i>Editar';
        btnEditar.disabled = false;
    }
}

// Carga las compras del cliente desde la API y renderiza historiales
async function cargarCompras() {
    try {
        const resp = await fetch(`${API.compras}?usuario=${sesion.id}`);
        if (!resp.ok) return;
        const compras = await resp.json();
        renderCompras(compras);
        actualizarKPIs(compras, null);
        renderHistorial(compras, null);
    } catch (e) {
        console.error('Error cargando compras:', e);
    }
}

// Renderiza la tabla o lista de compras del cliente
function renderCompras(compras) {
    const tbody = document.getElementById('tbody-compras');
    if (!tbody) return;
    if (compras.length === 0) {
        tbody.innerHTML = `
        <tr>
            <td colspan="7" class="text-center text-muted py-4">No tienes compras realizadas aún.</td>
        </tr>`;
        return;
    }
    const badgeEstado = { 'Entregado': 'verde', 'Por entregar': 'amarillo', 'Sin pagar': 'rojo' };
    tbody.innerHTML = compras.map(c => {
        const productos = c.detalles ? c.detalles.map(d => `${d.producto?.nombre || 'Producto'} x${d.cantidad}`).join(', ') : '—';
        const cantTotal = c.detalles ? c.detalles.reduce((acc, d) => acc + d.cantidad, 0) : 0;
        const colorBadge = badgeEstado[c.estado] || 'gris';
        return `
        <tr>
            <td class="fw-semibold text-muted">#C-${String(c.id).padStart(3, '0')}</td>
            <td>${productos}</td>
            <td>${cantTotal}</td>
            <td class="fw-semibold" style="color:var(--azul-medio)">
                S/ ${c.total.toFixed(2)}
            </td>
            <td>${c.fecha || '—'}</td>
            <td>
                <span class="u-badge ${colorBadge}">${c.estado}</span>
            </td>
            <td>
                <button class="btn-ver" title="Ver detalle" onclick="verDetalleCompra(${c.id})"><i class="bi bi-eye"></i></button>
            </td>
        </tr>`;
    }).join('');
}

// Carga las citas del cliente y actualiza la UI correspondiente
async function cargarCitas() {
    try {
        const resp = await fetch(`${API.citas}?usuario=${sesion.id}`);
        if (!resp.ok) return;
        const citas = await resp.json();
        _citasCache = citas;
        renderCitas(citas);
        actualizarKPIs(null, citas);
        renderHistorial(null, citas);
    } catch (e) {
        console.error('Error cargando citas:', e);
    }
}

// Renderiza las tarjetas de citas del cliente
function renderCitas(citas) {
    const grid = document.getElementById('grid-servicios');
    if (!grid) return;
    _citasCache = citas || [];
    if (citas.length === 0) {
        grid.innerHTML = `
        <div class="col-12 text-center text-muted py-5">
            <i class="bi bi-calendar-x display-4 d-block mb-3"></i>No tienes citas agendadas aún.
        </div>`;
        return;
    }
    const colores = { 'Confirmada': 'azul', 'Pendiente': 'celeste', 'Completada': 'gris', 'Cancelada': 'gris' };
    grid.innerHTML = citas.map(c => {
        const color = colores[c.estado] || 'celeste';
        const opaca = c.estado === 'Completada' || c.estado === 'Cancelada' ? 'opaca' : '';
        const esPers = (c.servicio?.nombre || '').toLowerCase().includes('personalizad') || (c.notas && c.notas.toLowerCase().includes('servicio personalizado'));
        const precio = esPers ? 'A cotizar' : (c.servicio?.precioBase ? `S/ ${c.servicio.precioBase.toFixed(2)}` : '—');
        
        let acciones = '';
        if (c.estado === 'Pendiente' || c.estado === 'Confirmada') {
            acciones = `<button class="btn-cita peligro" onclick="abrirModalCancelarCitaCliente(${c.id})">Cancelar</button>`;
        } else if (c.estado === 'Cancelada') {
            acciones = `<button class="btn-cita secundario" onclick="verMotivoCancelacionCliente(${c.id})"><i class="bi bi-info-circle me-1"></i>Ver motivo</button>`;
        }

        return `
        <div class="col-12 col-md-6" data-estado="${c.estado}">
            <div class="u-cita-card ${opaca}">
                <div class="u-cita-franja ${color}"></div>
                <div class="u-cita-body">
                    <div class="d-flex justify-content-between align-items-start mb-2">
                        <h6 class="fw-bold mb-0">${c.servicio?.nombre || 'Servicio'}</h6>
                        <span class="u-badge ${color}">${c.estado}</span>
                    </div>
                    <ul class="u-cita-meta">
                        <li><i class="bi bi-calendar-event"></i>${c.fecha} · ${(!c.hora || c.hora.toLowerCase().includes('confirmar')) ? (c.estado === 'Pendiente' ? 'Por confirmar' : c.estado) : c.hora}</li>
                        <li><i class="bi bi-car-front"></i>${c.vehiculo}</li>
                        <li><i class="bi bi-geo-alt"></i>Ov. Mochica 123, Trujillo
                        </li>
                    </ul>
                    <div class="d-flex justify-content-between align-items-center mt-3">
                        <span class="u-cita-precio">${precio}</span>
                        <div class="d-flex gap-2">${acciones}</div>
                    </div>
                </div>
            </div>
        </div>`;
    }).join('');
}

let _idCitaACancelarCliente = null;

// Abre modal de confirmación para cancelar una cita en el panel de cliente (reemplaza confirm() nativo)
function abrirModalCancelarCitaCliente(id) {
    _idCitaACancelarCliente = id;
    const cita = (_citasCache || []).find(c => Number(c.id) === Number(id));
    const msgEl = document.getElementById('mensajeModalCancelarCitaCliente');
    if (msgEl) {
        if (cita) {
            const serv = cita.servicio?.nombre || 'este servicio';
            msgEl.textContent = `¿Estás seguro de que deseas cancelar tu cita para "${serv}" programada el ${cita.fecha || ''}? Esta acción no se puede deshacer.`;
        } else {
            msgEl.textContent = '¿Estás seguro de que deseas cancelar esta cita? Esta acción no se puede deshacer.';
        }
    }
    const modalEl = document.getElementById('modalConfirmarCancelarCitaCliente');
    if (modalEl && typeof bootstrap !== 'undefined') {
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
        modal.show();
    }
}
window.abrirModalCancelarCitaCliente = abrirModalCancelarCitaCliente;

// Confirma la cancelación de la cita vía DELETE al servidor y refresca la UI
async function confirmarCancelarCitaCliente() {
    if (!_idCitaACancelarCliente) return;
    const id = _idCitaACancelarCliente;
    const btn = document.getElementById('btnConfirmarCancelarCliente');
    if (btn) btn.disabled = true;

    try {
        const resp = await fetch(`${API.citas}/${id}?canceladoPor=Cliente`, { method: 'DELETE' });
        bootstrap.Modal.getInstance(document.getElementById('modalConfirmarCancelarCitaCliente'))?.hide();
        if (!resp.ok) {
            mostrarToast('No se pudo cancelar la cita', 'error');
            return;
        }
        mostrarToast('Cita cancelada correctamente', 'success');
        await cargarCitas();
    } catch (e) {
        bootstrap.Modal.getInstance(document.getElementById('modalConfirmarCancelarCitaCliente'))?.hide();
        mostrarToast('Error de conexión', 'error');
    } finally {
        if (btn) btn.disabled = false;
        _idCitaACancelarCliente = null;
    }
}
window.confirmarCancelarCitaCliente = confirmarCancelarCitaCliente;

// Abre el modal para visualizar el motivo y evidencia de cancelación para el cliente
function verMotivoCancelacionCliente(id) {
    const cita = (_citasCache || []).find(c => Number(c.id) === Number(id));
    if (!cita) return;

    const elCodigo = document.getElementById('motivoCitaCodigo');
    if (elCodigo) elCodigo.textContent = `#S-${String(cita.id).padStart(3, '0')}`;

    const elServicio = document.getElementById('motivoCitaServicio');
    if (elServicio) elServicio.textContent = cita.servicio?.nombre || cita.servicio || 'Servicio';

    const elAutor = document.getElementById('motivoCitaAutor');
    if (elAutor) elAutor.textContent = cita.canceladoPor || 'Administración';

    const elFechaHora = document.getElementById('motivoCitaFechaHora');
    if (elFechaHora) {
        const f = cita.fecha || '—';
        const h = cita.hora || '';
        elFechaHora.textContent = `${f} · ${h}`;
    }

    const elTexto = document.getElementById('motivoCitaTexto');
    if (elTexto) {
        elTexto.textContent = (cita.motivoCancelacion && cita.motivoCancelacion.trim())
            ? cita.motivoCancelacion.trim()
            : 'No se especificó un motivo para la cancelación.';
    }

    const contEvidencia = document.getElementById('contenedorEvidenciaCancelacion');
    const imgEvidencia = document.getElementById('imgEvidenciaCancelacion');
    if (contEvidencia && imgEvidencia) {
        if (cita.evidenciaCancelacion && cita.evidenciaCancelacion.trim()) {
            imgEvidencia.src = cita.evidenciaCancelacion.trim();
            contEvidencia.classList.remove('d-none');
        } else {
            imgEvidencia.src = '';
            contEvidencia.classList.add('d-none');
        }
    }

    const modalEl = document.getElementById('modalMotivoCancelacionCliente');
    if (modalEl && typeof bootstrap !== 'undefined') {
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
        modal.show();
    }
}
window.verMotivoCancelacionCliente = verMotivoCancelacionCliente;

// Cancela una cita (DELETE) y anima la remoción en la UI (método alternativo por ID)
async function cancelarCita(id, btn) {
    abrirModalCancelarCitaCliente(id);
}

// Caches temporales para KPIs/historial
let _comprasCache = null;
let _citasCache = null;

// Suma el total de las compras entregadas del cliente
function calcularTotalGastado() {
    const totalCompras = (_comprasCache || []).filter(c => c.estado === 'Entregado').reduce((acc, c) => acc + (c.total || 0), 0);
    const totalServicios = (_citasCache || []).filter(c => c.estado === 'Completada' && c.servicio?.precioBase).reduce((acc, c) => acc + c.servicio.precioBase, 0);
    return totalCompras + totalServicios;
}

// Actualiza KPIs visibles en el perfil (cantidad, total gastado, servicios)
function actualizarKPIs(compras, citas) {
    if (compras !== null) _comprasCache = compras;
    if (citas !== null) _citasCache = citas;
    if (_comprasCache !== null) {
        document.getElementById('kpi-compras').textContent = _comprasCache.length;
        document.getElementById('hero-compras').textContent = _comprasCache.length;
    }
    if (_citasCache !== null) {
        document.getElementById('kpi-servicios').textContent = _citasCache.length;
        document.getElementById('hero-servicios').textContent = _citasCache.length;
    }
    if (_comprasCache !== null || _citasCache !== null) {
        const totalGastado = calcularTotalGastado();
        document.getElementById('kpi-total').textContent = `S/ ${totalGastado.toFixed(2)}`;
        document.getElementById('hero-total').textContent = `S/${totalGastado.toFixed(0)}`;
    }
}

// Historial combinado de compras y citas mostrado en timeline
let _historialCompras = [];
let _historialCitas = [];

// Construye y renderiza el timeline de actividad del cliente
function renderHistorial(compras, citas) {
    if (compras !== null) _historialCompras = compras;
    if (citas !== null) _historialCitas = citas;
    const timeline = document.querySelector('.u-timeline');
    if (!timeline) return;
    let items = [];
    _historialCompras.filter(c => c.estado === 'Entregado').forEach(c => {
        const productos = c.detalles ? c.detalles.map(d => d.producto?.nombre || 'Producto').join(', ') : 'Productos';
        items.push({ tipo: 'compra', fecha: c.fecha, texto: `${productos} — S/ ${c.total.toFixed(2)}` });
    });
    _historialCitas.filter(c => c.estado !== 'Cancelada').forEach(c => {
        items.push({ tipo: c.estado === 'Completada' ? 'servicio-completado' : 'servicio-agendado', fecha: c.fecha, texto: c.estado === 'Completada' ? `${c.servicio?.nombre || 'Servicio'} — Completado` : `${c.servicio?.nombre || 'Servicio'} agendado para el ${c.fecha}` });
    });
    items.sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
    if (items.length === 0) {
        timeline.innerHTML = `
        <li class="u-tl-item">
            <div class="u-tl-content">
                <p class="text-muted">No hay actividad reciente.</p>
            </div>
        </li>`;
        return;
    }
    const iconos = { 'compra': { color: 'azul', icon: 'bi-bag-fill', titulo: 'Compra Entregada' }, 'servicio-completado': { color: 'verde', icon: 'bi-check-circle-fill', titulo: 'Servicio Completado' }, 'servicio-agendado': { color: 'celeste', icon: 'bi-calendar-plus-fill', titulo: 'Servicio Agendado' } };
    timeline.innerHTML = items.map((item, i) => {
        const cfg = iconos[item.tipo] || iconos['compra'];
        const ultimo = i === items.length - 1 ? 'ultimo' : '';
        return `
        <li class="u-tl-item ${ultimo}">
            <div class="u-tl-marker ${cfg.color}">
                <i class="bi ${cfg.icon}"></i>
            </div>
            <div class="u-tl-content">
                <h6 class="fw-bold mb-1">${cfg.titulo}</h6>
                <p class="text-muted mb-1 small">${item.texto}</p>
                <span class="u-tl-fecha">
                    <i class="bi bi-calendar3 me-1"></i>${item.fecha || '—'}
                </span>
            </div>
        </li>`;
    }).join('');
}

// Inicia el buscador local sobre la tabla de compras
function iniciarBuscadorCompras() {
    const input = document.getElementById('buscarCompra');
    if (!input) return;
    input.addEventListener('input', () => {
        const termino = input.value.toLowerCase().trim();
        document.querySelectorAll('#tbody-compras tr').forEach(fila => {
            fila.style.display = fila.textContent.toLowerCase().includes(termino) ? '' : 'none';
        });
    });
}

// Inicializa los filtros por estado de citas/servicios (UI)
function iniciarFiltrosServicios() {
    document.querySelectorAll('.u-filtro').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.u-filtro').forEach(b => b.classList.remove('activo'));
            btn.classList.add('activo');
            const filtro = btn.dataset.filtro;
            document.querySelectorAll('#grid-servicios [data-estado]').forEach(col => {
                col.style.display = filtro === 'todos' || col.dataset.estado === filtro ? '' : 'none';
            });
        });
    });
}

// Sincroniza la URL del navegador con la pestaña activa, sin recargar la página
function iniciarSincronizacionUrl() {
    const mapaTabUrl = {
        'tab-perfil': 'perfil',
        'tab-compras': 'compras',
        'tab-servicios': 'servicios',
        'tab-historial': 'historial',
        'tab-mensajes': 'mensajes'
    };
    document.querySelectorAll('[data-bs-toggle="tab"]').forEach(btn => {
        btn.addEventListener('shown.bs.tab', (e) => {
            const tabId = e.target.getAttribute('data-bs-target').replace('#', '');
            const segmento = mapaTabUrl[tabId];
            if (segmento) {
                const nuevaUrl = `/panel/cliente/${sesion.id}/${segmento}`;
                history.pushState({ tab: tabId }, '', nuevaUrl);
            }
            if (tabId === 'tab-mensajes') {
                cargarMisMensajesCliente();
            }
        });
    });
}

// Muestra detalle de compra (placeholder -> podría abrir modal)
function verDetalleCompra(id) {
    mostrarToast(`Detalle de compra #${id}`, 'info');
}

// Activa una pestaña del perfil y hace scroll a la sección (opcional)
function activarTab(tabTargetId, hacerScroll = true) {
    const boton = document.querySelector(`[data-bs-target="#${tabTargetId}"]`);
    if (!boton) return;
    bootstrap.Tab.getOrCreateInstance(boton).show();
    if (tabTargetId === 'tab-mensajes') {
        cargarMisMensajesCliente();
    }
    if (hacerScroll) {
        document.querySelector('.perfil-tabs-wrap')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}

// Carga las consultas y mensajes enviados por el cliente junto a sus respuestas
async function cargarMisMensajesCliente() {
    if (!sesion || !sesion.id) return;
    const cont = document.getElementById('listaMisMensajesCliente');
    const sinMsg = document.getElementById('sinMensajesCliente');
    if (!cont) return;

    try {
        const resp = await fetch(`/api/mensajes/usuario/${sesion.id}?page=0&size=50`);
        if (!resp.ok) throw new Error('Error al cargar mensajes');
        const data = await resp.json();
        const lista = data.content || [];

        if (lista.length === 0) {
            cont.innerHTML = '';
            if (sinMsg) sinMsg.classList.remove('d-none');
            return;
        }

        if (sinMsg) sinMsg.classList.add('d-none');

        const mensajesConRespuestas = await Promise.all(lista.map(async (m) => {
            try {
                const rDet = await fetch(`/api/mensajes/${m.id}`);
                if (rDet.ok) {
                    const dataDet = await rDet.json();
                    return { ...m, respuestas: dataDet.respuestas || [] };
                }
            } catch (e) {}
            return { ...m, respuestas: [] };
        }));

        cont.innerHTML = mensajesConRespuestas.map(m => {
            const fechaEnvio = formatearFechaCliente(m.fechaEnvio);
            const badge = m.respondido
                ? `<span class="badge" style="background:#d1fae5; color:#065f46; font-weight:600; font-size:0.75rem;"><i class="bi bi-check2-circle me-1"></i>Respondido</span>`
                : `<span class="badge" style="background:#fef3c7; color:#92400e; font-weight:600; font-size:0.75rem;"><i class="bi bi-clock me-1"></i>En revisión</span>`;

            let respuestasHtml = '';
            if (m.respuestas && m.respuestas.length > 0) {
                respuestasHtml = m.respuestas.map(r => {
                    const adminNom = r.administrador ? `${r.administrador.nombres || ''} ${r.administrador.apellidos || ''}`.trim() : 'Administrador';
                    const fechaResp = formatearFechaCliente(r.fechaRespuesta);
                    return `
                        <div class="mt-3 p-3 rounded" style="background:#f0f7ff; border-left:4px solid var(--azul-oscuro); box-shadow: 0 1px 4px rgba(0,0,0,0.03);">
                            <div class="d-flex align-items-center justify-content-between mb-2">
                                <div class="d-flex align-items-center gap-2">
                                    <span class="badge" style="background:var(--azul-oscuro); color:#fff; font-size:0.75rem;"><i class="bi bi-shield-check me-1"></i>Administrador</span>
                                    <span class="fw-bold text-dark small">${escapeHtml(adminNom)}</span>
                                </div>
                                <span class="text-muted small"><i class="bi bi-clock-history me-1"></i>${fechaResp}</span>
                            </div>
                            <div class="text-dark small" style="white-space:pre-wrap; line-height:1.5;">${escapeHtml(r.respuesta)}</div>
                        </div>
                    `;
                }).join('');
            } else {
                respuestasHtml = `
                    <div class="mt-3 p-3 rounded bg-light border small text-muted">
                        <i class="bi bi-info-circle me-1 text-primary"></i>Tu consulta está siendo revisada por el equipo de administración. Recibirás la respuesta en esta sección.
                    </div>
                `;
            }

            return `
                <div class="card mb-3 border-0 shadow-sm" style="border-radius:12px; background:#fff; border: 1px solid #e2e8f0;">
                    <div class="card-body p-3 p-md-4">
                        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 border-bottom pb-2 mb-3">
                            <div class="d-flex align-items-center gap-2">
                                <span class="badge" style="background:rgba(86,174,232,0.15); color:var(--celeste); font-weight:700; font-size:0.8rem;">
                                    <i class="bi bi-tag-fill me-1"></i>${escapeHtml(m.asunto)}
                                </span>
                                ${badge}
                            </div>
                            <span class="text-muted small"><i class="bi bi-calendar-event me-1"></i>${fechaEnvio}</span>
                        </div>
                        <div class="text-secondary small mb-2 fw-semibold">Tu mensaje:</div>
                        <div class="text-dark p-3 rounded mb-2" style="background:#f8fafc; font-size:0.88rem; line-height:1.5; white-space:pre-wrap;">${escapeHtml(m.mensaje)}</div>
                        ${respuestasHtml}
                    </div>
                </div>
            `;
        }).join('');

    } catch (err) {
        cont.innerHTML = `<div class="p-4 text-center text-danger small">No se pudieron cargar tus mensajes en este momento.</div>`;
    }
}

// Formatea fechas para la vista del cliente
function formatearFechaCliente(val) {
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

// Crea y muestra toasts transitorios personalizados
function mostrarToast(mensaje, tipo = 'info') {
    let contenedor = document.getElementById('toast-contenedor');
    if (!contenedor) {
        contenedor = document.createElement('div');
        contenedor.id = 'toast-contenedor';
        contenedor.style.cssText = 'position:fixed;bottom:1.5rem;right:1.5rem;z-index:9999;' + 'display:flex;flex-direction:column;gap:.5rem;';
        document.body.appendChild(contenedor);
    }
    const colores = { success: { bg: '#e8f5e9', borde: '#a5d6a7', texto: '#1a6b3a', icono: 'bi-check-circle-fill' }, info: { bg: '#e3f2fd', borde: '#90caf9', texto: '#0369a1', icono: 'bi-info-circle-fill' }, error: { bg: '#fef2f2', borde: '#fca5a5', texto: '#b91c1c', icono: 'bi-x-circle-fill' } };
    const c = colores[tipo] ?? colores.info;
    const toast = document.createElement('div');
    toast.style.cssText = `
        display:flex;align-items:center;gap:.75rem;
        background:${c.bg};border:1px solid ${c.borde};color:${c.texto};
        padding:.75rem 1.1rem;border-radius:12px;font-size:.85rem;font-weight:600;
        box-shadow:0 4px 16px rgba(0,0,0,.12);max-width:340px;
    `;
    toast.innerHTML = `<i class="bi ${c.icono}" style="font-size:1.1rem;flex-shrink:0;"></i>${mensaje}`;
    contenedor.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transition = 'opacity .3s';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}
