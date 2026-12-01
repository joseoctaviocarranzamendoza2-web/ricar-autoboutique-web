// Id del servicio seleccionado actualmente (usado al agendar)
let servicioActualId = null;
let servicioActualNombre = '';
let servicioActualDuracionHoras = 1;
let servicioActualPrecio = 0;
let citaPendientePago = null;
let transicionAModalPago = false;
let transicionVolverACita = false;
let conflictoHorarioPendiente = null;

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

// Genera los rangos de horario según la duración en horas del servicio
function generarRangosHorarios(duracionHoras) {
    const dur = Math.max(1, Math.floor(Number(duracionHoras) || 1));
    const pad = n => String(n).padStart(2, '0');
    const formatearRango = (hInicio, hFin) => `${pad(hInicio)}:00 – ${pad(hFin)}:00`;

    if (dur >= 8) {
        return ['08:00 – 18:00'];
    }

    const turnos = [
        { inicio: 8, fin: 12 },  // Mañana: 08:00 a 12:00 (4 hrs)
        { inicio: 14, fin: 18 }  // Tarde: 14:00 a 18:00 (4 hrs)
    ];

    const rangos = [];
    turnos.forEach(t => {
        const duracionTurno = t.fin - t.inicio;
        if (dur >= duracionTurno) {
            rangos.push(formatearRango(t.inicio, t.fin));
        } else {
            for (let h = t.inicio; h + dur <= t.fin; h += dur) {
                rangos.push(formatearRango(h, h + dur));
            }
            if (dur === 3 && !rangos.includes(formatearRango(t.fin - dur, t.fin))) {
                rangos.push(formatearRango(t.fin - dur, t.fin));
            }
        }
    });

    return rangos.length > 0 ? rangos : ['08:00 – 12:00', '14:00 – 18:00'];
}

// Actualiza las opciones del selector de hora preferida según la duración del servicio
function actualizarOpcionesHorariosSegunServicio(duracionHoras) {
    const selectHora = document.getElementById('citaHora');
    if (!selectHora) return;
    const dur = obtenerHorasServicio(duracionHoras);
    const rangos = generarRangosHorarios(dur);

    const valorPrevio = selectHora.value;
    selectHora.innerHTML = '<option value="">Seleccionar horario...</option>' +
        rangos.map(r => `<option value="${r}">${r}</option>`).join('');

    if (rangos.includes(valorPrevio)) {
        selectHora.value = valorPrevio;
    } else {
        selectHora.value = '';
    }
    if (typeof reconstruirOpcionesSelectPersonalizado === 'function') {
        reconstruirOpcionesSelectPersonalizado(selectHora);
    }
}

// Mapa de palabras clave a iconos Bootstrap para mostrar en cada tarjeta de servicio
const ICONOS_SERV = { 'aceite': 'bi-droplet-fill', 'lubric': 'bi-droplet-fill', 'eléctric': 'bi-battery-charging', 'electr': 'bi-battery-charging', 'manten': 'bi-gear-fill', 'diagnós': 'bi-speedometer2', 'diagnos': 'bi-speedometer2', 'alineac': 'bi-arrows-angle-expand', 'freno': 'bi-shield-check', 'suspens': 'bi-shield-check', 'aire': 'bi-wind', 'combustible': 'bi-fuel-pump-fill', 'inyect': 'bi-fuel-pump-fill', 'refriger': 'bi-thermometer-half', 'motor': 'bi-wrench-adjustable', 'revisión': 'bi-car-front-fill', 'revision': 'bi-car-front-fill', 'tecnica': 'bi-car-front-fill', 'técnica': 'bi-car-front-fill', 'transmis': 'bi-arrow-repeat', 'lavado': 'bi-droplet', 'pintura': 'bi-brush-fill' };

// Determina el icono apropiado según palabras clave presentes en el nombre del servicio
function iconoPorNombre(nombre) {
    const lower = nombre.toLowerCase();
    for (const [key, icon] of Object.entries(ICONOS_SERV)) {
        if (lower.includes(key)) return icon;
    }
    return 'bi-gear-fill';
}

// Inicializaciones al cargar la página: Cargar servicios y preparar modales/botones
document.addEventListener('DOMContentLoaded', async () => {
    await cargarServiciosDesdeDB();
    iniciarModalCita();
    iniciarModalPersonalizado();
});

// Obtiene el catálogo de servicios activos desde la API y muestra un spinner mientras carga
async function cargarServiciosDesdeDB() {
    const grid = document.getElementById('grid-servicios-catalogo');
    if (!grid) return;
    grid.innerHTML = `
    <div class="col-12 text-center py-5 text-muted">
        <div class="spinner-border text-primary mb-3" style="width:3rem;height:3rem;"></div>
        <p class="fw-semibold">Cargando servicios...</p>
    </div>`;
    try {
        const resp = await fetch('/api/servicios/activos');
        if (!resp.ok) throw new Error('Error al cargar servicios');
        const servicios = await resp.json();
        if (servicios.length === 0) {
            grid.innerHTML = `
            <div class="col-12 text-center py-5 text-muted">
                <i class="bi bi-gear display-4 d-block mb-3"></i>
                <p class="fw-semibold">No hay servicios disponibles aún.</p>
                <p class="small">El administrador debe cargar el catálogo de servicios.</p>
            </div>`;
            return;
        }
        renderizarServicios(grid, servicios);
    } catch (e) {
        console.error('Error cargando servicios:', e);
        grid.innerHTML = `
        <div class="col-12 text-center py-5 text-muted">
            <i class="bi bi-wifi-off display-4 d-block mb-3 text-danger"></i>
            <p class="fw-semibold">Error de conexión al cargar servicios.</p>
            <button class="btn btn-primary mt-2" onclick="cargarServiciosDesdeDB()">
                <i class="bi bi-arrow-clockwise me-1"></i>Reintentar
            </button>
        </div>`;
    }
}

// Renderiza las tarjetas de servicio en el grid y añade una tarjeta especial "Personalizado"
function renderizarServicios(grid, servicios) {
    const cards = servicios
        .filter(s => !s.nombre.toLowerCase().includes('personalizad'))
        .map(s => {
        const icono = iconoPorNombre(s.nombre);
        const horasServicio = obtenerHorasServicio(s);
        const duracion = formatearDuracionServicio(s);
        const precio = `S/ ${s.precioBase.toFixed(2)}`;
        const desc = s.descripcion || 'Servicio profesional con garantía de calidad.';
        const bgStyle = s.imagen ? `style="background-image: url('${s.imagen}');"` : '';
        const hasImgClass = s.imagen ? 'has-image' : '';
        return `
        <div class="col-md-6 col-lg-4">
            <div class="card-serv h-100">
                <div class="card-serv-header ${hasImgClass}" ${bgStyle}>
                    <div class="card-serv-header-top">
                        <div class="card-serv-icono"><i class="bi ${icono}"></i></div>
                        <div class="card-serv-precio">${precio}</div>
                    </div>
                </div>
                <div class="card-serv-body">
                    <h5>${s.nombre}</h5>
                    <p>${desc}</p>${s.categoria ? `<div class="mt-2"><span class="badge-serv-categoria"><i class="bi bi-tag-fill me-1"></i>${s.categoria}</span></div>` : ''}
                </div>
                <div class="card-serv-footer">
                    <span class="badge-duracion"><i class="bi bi-clock me-1"></i>${duracion}</span>
                    <button class="btn btn-sm btn-serv btn-agendar-serv" data-servicio-id="${s.id}" data-servicio="${s.nombre}" data-duracion-horas="${horasServicio}" data-precio="${Number(s.precioBase || 0).toFixed(2)}"><i class="bi bi-calendar-check me-1"></i>Agendar</button>
                </div>
            </div>
        </div>`;
    }).join('');
    const cardPersonalizado = `
    <div class="col-md-6 col-lg-4">
        <div class="card-serv card-serv-custom h-100">
            <div class="card-serv-custom-body">
                <div class="d-flex align-items-center justify-content-between mb-3">
                    <span class="badge-personalizado-tag">
                        <i class="bi bi-stars me-1"></i>Personalizado
                    </span>
                    <div class="card-serv-icono-custom-sm"><i class="bi bi-sliders"></i></div>
                </div>
                <h5 class="fw-bold mb-2">Servicio a Medida</h5>
                <p class="text-muted small mb-3">
                    ¿No encontraste lo que buscas? Cuéntanos qué necesita tu vehículo y nuestro
                    equipo te contactará con una cotización personalizada y sin compromiso.
                </p>
                <ul class="card-serv-lista mb-4">
                    <li><i class="bi bi-check2-circle"></i>Diagnóstico inicial sin costo</li>
                    <li><i class="bi bi-check2-circle"></i>Cotización detallada en 24 h</li>
                    <li><i class="bi bi-check2-circle"></i>Técnico asignado exclusivo</li>
                    <li><i class="bi bi-check2-circle"></i>Garantía en todo trabajo realizado</li>
                </ul>
                <button class="btn btn-custom-serv w-100 btn-personalizado mt-auto"><i class="bi bi-pencil-square me-2"></i>Detallar mi solicitud</button>
            </div>
        </div>
    </div>`;
    grid.innerHTML = cards + cardPersonalizado;
    asociarEventosBotones();
}

// Agrega listeners a los botones generados: Agendar y personalizado
function asociarEventosBotones() {
    document.querySelectorAll('#grid-servicios-catalogo .btn-agendar-serv').forEach(btn => {
        btn.addEventListener('click', function () {
            const sesion = obtenerSesion();
            if (!sesion) {
                const loginError = document.getElementById('loginError');
                if (loginError) {
                    loginError.innerHTML = '<i class="bi bi-info-circle me-2"></i>Inicia sesión para agendar tu cita.';
                    loginError.classList.remove('d-none', 'alert-danger');
                    loginError.classList.add('alert-info');
                }
                abrirModal('modalLogin');
                return;
            }
            if (sesion.rol !== 'cliente' && (!Array.isArray(sesion.roles) || !sesion.roles.includes('cliente'))) {
                mostrarModalNoPermitido();
                return;
            }
            servicioActualId = parseInt(this.dataset.servicioId) || null;
            servicioActualNombre = this.dataset.servicio || '—';
            servicioActualDuracionHoras = parseInt(this.dataset.duracionHoras) || 1;
            servicioActualPrecio = parseFloat(this.dataset.precio) || 0;
            citaPendientePago = null;
            conflictoHorarioPendiente = null;
            const spanNombre = document.getElementById('citaNombreServicio');
            if (spanNombre) {
                spanNombre.textContent = `${servicioActualNombre} (${formatearDuracionServicio(servicioActualDuracionHoras)})`;
            }
            actualizarOpcionesHorariosSegunServicio(servicioActualDuracionHoras);
            precargarDatosCita(sesion);
            abrirModal('modalCita');
        });
    });
    // Botón de servicio personalizado: Abre modal con datos pre-cargados
    document.querySelector('.btn-personalizado')?.addEventListener('click', function () {
        const sesion = obtenerSesion();
        if (!sesion) {
            const loginError = document.getElementById('loginError');
            if (loginError) {
                loginError.innerHTML = '<i class="bi bi-info-circle me-2"></i>Inicia sesión para enviar tu solicitud.';
                loginError.classList.remove('d-none', 'alert-danger');
                loginError.classList.add('alert-info');
            }
            abrirModal('modalLogin');
            return;
        }
        if (sesion.rol !== 'cliente' && (!Array.isArray(sesion.roles) || !sesion.roles.includes('cliente'))) {
            mostrarModalNoPermitido();
            return;
        }
        abrirModalPersonalizadoConDatos();
    });
}

// Precarga en el formulario de cita datos como nombre y teléfono desde la sesión
function precargarDatosCita(sesion) {
    const campoCitaNombre = document.getElementById('citaNombre');
    if (campoCitaNombre) {
        const nombreCompleto = ((sesion.nombres || '') + ' ' + (sesion.apellidos || '')).trim();
        if (nombreCompleto) campoCitaNombre.value = nombreCompleto;
    }
    const campoCitaTel = document.getElementById('citaTelefono');
    if (campoCitaTel && sesion.telefono) {
        campoCitaTel.value = sesion.telefono;
    }
}

// Abre el modal de servicio personalizado y completa los campos del usuario en sesión
function abrirModalPersonalizadoConDatos() {
    const sesion = obtenerSesion();
    if (!sesion) return;
    const nombreCompleto = ((sesion.nombres || '') + ' ' + (sesion.apellidos || '')).trim();
    const campoNombre = document.getElementById('pNombre');
    if (campoNombre) campoNombre.value = nombreCompleto;
    const campoTel = document.getElementById('pTelefono');
    if (campoTel && sesion.telefono) campoTel.value = sesion.telefono;
    const campoEmail = document.getElementById('pEmail');
    if (campoEmail && sesion.email) campoEmail.value = sesion.email;
    if (typeof actualizarPasosPersonalizado === 'function') {
        actualizarPasosPersonalizado();
    }
    abrirModal('modalServicioPersonalizado');
}

// Formatea una fecha Date en YYYY-MM-DD usando la zona horaria local
function formatearFechaLocalISO(fecha) {
    const anio = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');
    return `${anio}-${mes}-${dia}`;
}

// Restaura las opciones originales del selector de horarios en el modal de cita
function restaurarOpcionesHora() {
    const selectHora = document.getElementById('citaHora');
    if (!selectHora) return;
    Array.from(selectHora.options).forEach(opt => {
        if (!opt.value) return;
        opt.disabled = false;
        opt.textContent = opt.value;
    });
    if (typeof reconstruirOpcionesSelectPersonalizado === 'function') {
        reconstruirOpcionesSelectPersonalizado(selectHora);
    }
}

// Consulta la ocupación real por horario para la fecha elegida y bloquea horarios con 3/3 vehículos
async function actualizarHorariosDisponibles(fecha) {
    const selectHora = document.getElementById('citaHora');
    if (!selectHora) return;
    if (!fecha) {
        restaurarOpcionesHora();
        return;
    }
    try {
        const resp = await fetch(`/api/citas/ocupacion?fecha=${encodeURIComponent(fecha)}`);
        if (!resp.ok) {
            restaurarOpcionesHora();
            return;
        }
        const data = await resp.json();
        const capacidad = Number(data.capacidad) || 3;
        const ocupacion = data.ocupacion || {};
        let hayDisponibles = false;

        Array.from(selectHora.options).forEach(opt => {
            if (!opt.value) return;
            const ocupadas = Number(ocupacion[opt.value] || 0);
            const restantes = Math.max(0, capacidad - ocupadas);
            if (restantes === 0) {
                opt.disabled = true;
                opt.textContent = `${opt.value} (Ocupado)`;
                if (selectHora.value === opt.value) {
                    selectHora.value = '';
                }
            } else {
                opt.disabled = false;
                const etiqueta = restantes === 1 ? '1 cupo disponible' : `${restantes} cupos disponibles`;
                opt.textContent = `${opt.value} (${etiqueta})`;
                hayDisponibles = true;
            }
        });

        if (typeof reconstruirOpcionesSelectPersonalizado === 'function') {
            reconstruirOpcionesSelectPersonalizado(selectHora);
        }

        const citaExito = document.getElementById('citaExito');
        if (!hayDisponibles && citaExito) {
            const icono = document.getElementById('citaExitoIcon');
            if (icono) icono.className = 'bi bi-exclamation-triangle-fill me-2 fs-5';
            const titulo = document.getElementById('citaExitoTitulo');
            if (titulo) titulo.textContent = 'Sin cupos en esta fecha';
            document.getElementById('citaExitoMsg').textContent = `Todos los horarios del ${fecha} ya alcanzaron el máximo de ${capacidad} vehículos. Selecciona otra fecha.`;
            citaExito.className = 'alert alert-warning py-3 text-center';
            citaExito.classList.remove('d-none');
        } else if (citaExito && citaExito.classList.contains('alert-warning') && !document.getElementById('citaExitoMsg')?.textContent.includes('horario')) {
            citaExito.classList.add('d-none');
        }
    } catch (e) {
        console.warn('No se pudo consultar la ocupación de horarios:', e);
    }
}

// Muestra alertas de validación o resultado dentro del modal de cita
function mostrarResultadoModalCita(msg, tipo) {
    const el = document.getElementById('citaExito');
    if (!el) return;
    const icono = document.getElementById('citaExitoIcon');
    const titulo = document.getElementById('citaExitoTitulo');
    if (icono) {
        icono.className = tipo === 'success'
            ? 'bi bi-check-circle-fill me-2 fs-5'
            : (tipo === 'warning' ? 'bi bi-exclamation-triangle-fill me-2 fs-5' : 'bi bi-x-circle-fill me-2 fs-5');
    }
    if (titulo) {
        titulo.textContent = tipo === 'success' ? '¡Cita agendada!' : (tipo === 'warning' ? 'Horario no disponible' : 'Error al agendar');
    }
    document.getElementById('citaExitoMsg').textContent = msg;
    el.className = `alert alert-${tipo} py-3 text-center mt-3 mb-0`;
    el.classList.remove('d-none');
}

// Restablece los campos, validaciones y estado temporal del modal de agendar cita
function resetearModalCita() {
    ['citaNombre', 'citaTelefono', 'citaFecha', 'citaModelo', 'citaAnio', 'citaDescripcion'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.value = '';
            el.classList.remove('is-valid', 'is-invalid');
        }
    });
    ['citaMarca', 'citaHora'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.value = '';
            el.classList.remove('is-valid', 'is-invalid');
            el._customRefs?.trigger?.classList.remove('is-valid', 'is-invalid');
            el._customRefs?.wrapper?.classList.remove('is-valid', 'is-invalid');
            if (typeof sincronizarSelectPersonalizado === 'function') {
                sincronizarSelectPersonalizado(el);
            }
        }
    });
    if (typeof cerrarTodosSelectsPersonalizados === 'function') {
        cerrarTodosSelectsPersonalizados();
    }
    restaurarOpcionesHora();
    const contador = document.getElementById('citaDescContador');
    if (contador) contador.textContent = '0 / 400';
    document.getElementById('citaExito')?.classList.add('d-none');
    const btn = document.getElementById('btnConfirmarCita');
    if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="bi bi-calendar-check me-2"></i>Confirmar cita';
    }
    servicioActualId = null;
    servicioActualPrecio = 0;
    citaPendientePago = null;
    conflictoHorarioPendiente = null;
}

// Registra la cita pendiente junto al método de pago seleccionado desde el modal de pago
async function procesarPagoYCita(metodoPago, ui) {
    const sesion = obtenerSesion();
    if (!sesion || !citaPendientePago) return;
    const btn = ui?.btnConfirmar;
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Procesando...';
    }
    try {
        const body = {
            fecha: citaPendientePago.fecha,
            hora: citaPendientePago.hora,
            vehiculo: citaPendientePago.vehiculo,
            notas: citaPendientePago.notas,
            estado: 'Pendiente',
            metodoPago,
            usuario: citaPendientePago.usuario,
            servicio: citaPendientePago.servicio
        };
        const resp = await fetch('/api/citas', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        if (resp.status === 409) {
            const errData = await resp.json().catch(() => ({}));
            conflictoHorarioPendiente = errData.error || 'Este horario ya alcanzó el máximo de 3 vehículos permitidos. Elige otro horario.';
            transicionVolverACita = true;
            ui?.volver?.();
            return;
        }
        if (!resp.ok) {
            const errData = await resp.json().catch(() => ({}));
            ui?.mostrarError?.(errData.error || 'No se pudo registrar la cita. Intenta de nuevo.');
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="bi bi-check-circle me-2"></i>Confirmar pago';
            }
            return;
        }
        const nombre = citaPendientePago.nombreCliente || sesion.nombres.split(' ')[0];
        const msg = `${nombre}, tu cita para "${citaPendientePago.nombreServicio}" el ${citaPendientePago.fecha} a las ${citaPendientePago.hora} fue registrada con método de pago ${metodoPago}. Te confirmaremos pronto.`;
        citaPendientePago = null;
        ui?.mostrarExito?.('¡Cita y pago confirmados!', msg);
        ui?.programarCierre?.(2800);
    } catch (e) {
        console.error(e);
        ui?.mostrarError?.('Error de conexión. Intenta de nuevo.');
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="bi bi-check-circle me-2"></i>Confirmar pago';
        }
    }
}

// Inicializa el modal de agendar cita, fija la fecha mínima a mañana y valida campos antes de enviar
function iniciarModalCita() {
    const actualizarMinFecha = () => {
        const manana = new Date();
        manana.setDate(manana.getDate() + 1);
        const min = formatearFechaLocalISO(manana);
        const campoFecha = document.getElementById('citaFecha');
        if (campoFecha) campoFecha.min = min;
    };
    actualizarMinFecha();

    if (typeof iniciarSelectPersonalizado === 'function') {
        iniciarSelectPersonalizado('citaHora', { portal: true, portalOwner: 'modalCita' });
        iniciarSelectPersonalizado('citaMarca', { portal: true, portalOwner: 'modalCita' });
    }

    ['citaHora', 'citaMarca'].forEach(id => {
        document.getElementById(id)?.addEventListener('change', function () {
            this.classList.remove('is-invalid');
            this._customRefs?.trigger?.classList.remove('is-invalid');
            this._customRefs?.wrapper?.classList.remove('is-invalid');
        });
    });

    document.getElementById('modalCita')?.addEventListener('show.bs.modal', async () => {
        transicionVolverACita = false;
        actualizarMinFecha();
        actualizarOpcionesHorariosSegunServicio(servicioActualDuracionHoras);
        const fechaActual = document.getElementById('citaFecha')?.value;
        if (fechaActual) await actualizarHorariosDisponibles(fechaActual);
        else restaurarOpcionesHora();
        const btn = document.getElementById('btnConfirmarCita');
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="bi bi-calendar-check me-2"></i>Confirmar cita';
        }
        if (conflictoHorarioPendiente) {
            document.getElementById('citaFecha')?.classList.add('is-invalid');
            const horaEl = document.getElementById('citaHora');
            horaEl?.classList.add('is-invalid');
            horaEl?._customRefs?.trigger?.classList.add('is-invalid');
            horaEl?._customRefs?.wrapper?.classList.add('is-invalid');
            mostrarResultadoModalCita(conflictoHorarioPendiente, 'warning');
            conflictoHorarioPendiente = null;
        }
    });
    document.getElementById('citaFecha')?.addEventListener('change', function () {
        this.classList.remove('is-invalid');
        document.getElementById('citaExito')?.classList.add('d-none');
        actualizarHorariosDisponibles(this.value);
    });
    document.getElementById('citaDescripcion')?.addEventListener('input', function () {
        document.getElementById('citaDescContador').textContent = this.value.length + ' / 400';
    });
    document.getElementById('citaTelefono')?.addEventListener('input', function () {
        this.value = this.value.replace(/\D/g, '').slice(0, 9);
    });
    document.getElementById('modalCita')?.addEventListener('hidden.bs.modal', () => {
        if (transicionAModalPago) {
            transicionAModalPago = false;
            return;
        }
        resetearModalCita();
    });
    document.getElementById('modalLogin')?.addEventListener('hidden.bs.modal', () => {
        const loginError = document.getElementById('loginError');
        if (loginError) {
            loginError.classList.add('d-none');
            loginError.classList.remove('alert-info');
            loginError.classList.add('alert-danger');
            loginError.innerHTML = '<i class="bi bi-exclamation-circle me-2"></i>Correo o contraseña incorrectos.';
        }
    });
    // Handler para validar campos/disponibilidad y abrir el modal de selección de método de pago
    document.getElementById('btnConfirmarCita')?.addEventListener('click', async function () {
        const sesion = obtenerSesion();
        if (!sesion) return;
        let valido = true;
        const requeridos = [{ id: 'citaNombre', test: v => v.trim().length >= 3 }, { id: 'citaTelefono', test: v => /^9[0-9]{8}$/.test(v.trim()) }, { id: 'citaFecha', test: v => v !== '' }, { id: 'citaHora', test: v => v !== '' }, { id: 'citaMarca', test: v => v !== '' }, { id: 'citaModelo', test: v => v.trim().length >= 1 }, { id: 'citaAnio', test: v => +v >= 1990 && +v <= 2026 }];
        requeridos.forEach(({ id, test }) => {
            const el = document.getElementById(id);
            if (!el) return;
            const trigger = el._customRefs?.trigger;
            const wrapper = el._customRefs?.wrapper;
            if (test(el.value)) {
                el.classList.remove('is-invalid');
                el.classList.add('is-valid');
                if (trigger) {
                    trigger.classList.remove('is-invalid');
                    trigger.classList.add('is-valid');
                }
                if (wrapper) {
                    wrapper.classList.remove('is-invalid');
                    wrapper.classList.add('is-valid');
                }
            } else {
                el.classList.add('is-invalid');
                el.classList.remove('is-valid');
                if (trigger) {
                    trigger.classList.add('is-invalid');
                    trigger.classList.remove('is-valid');
                }
                if (wrapper) {
                    wrapper.classList.add('is-invalid');
                    wrapper.classList.remove('is-valid');
                }
                valido = false;
            }
        });
        if (!valido) return;
        const fecha = document.getElementById('citaFecha').value;
        const hora = document.getElementById('citaHora').value;
        const hoy = formatearFechaLocalISO(new Date());
        if (fecha <= hoy) {
            document.getElementById('citaFecha').classList.add('is-invalid');
            document.getElementById('citaFecha').classList.remove('is-valid');
            mostrarResultadoModalCita('La fecha debe ser a partir de mañana.', 'warning');
            return;
        }
        const marca = document.getElementById('citaMarca').value;
        const modelo = document.getElementById('citaModelo').value.trim();
        const anio = document.getElementById('citaAnio').value;
        const notas = document.getElementById('citaDescripcion').value.trim();
        const vehiculo = `${marca} ${modelo} ${anio}`.trim();
        this.disabled = true;
        this.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Procesando...';
        try {
            const dispResp = await fetch(`/api/citas/disponible?fecha=${encodeURIComponent(fecha)}&hora=${encodeURIComponent(hora)}`);
            const disp = await dispResp.json();
            if (!disp.disponible) {
                document.getElementById('citaFecha').classList.add('is-invalid');
                const horaEl = document.getElementById('citaHora');
                horaEl?.classList.add('is-invalid');
                horaEl?._customRefs?.trigger?.classList.add('is-invalid');
                horaEl?._customRefs?.wrapper?.classList.add('is-invalid');
                await actualizarHorariosDisponibles(fecha);
                mostrarResultadoModalCita('Este horario ya alcanzó el máximo de 3 vehículos permitidos. Elige otro horario.', 'warning');
                return;
            }
            const idServicio = servicioActualId;
            if (!idServicio) {
                mostrarResultadoModalCita('No se identificó el servicio. Usa el catálogo para seleccionar uno.', 'warning');
                return;
            }
            citaPendientePago = {
                fecha,
                hora,
                vehiculo,
                notas,
                estado: 'Pendiente',
                usuario: { id: sesion.id },
                servicio: { id: idServicio },
                nombreServicio: servicioActualNombre,
                precio: servicioActualPrecio,
                nombreCliente: sesion.nombres.split(' ')[0]
            };
            const modalCitaEl = document.getElementById('modalCita');
            const instanciaCita = modalCitaEl ? bootstrap.Modal.getInstance(modalCitaEl) : null;
            const abrirPagoCita = () => {
                transicionVolverACita = false;
                abrirModalMetodoPagoCompartido({
                    total: citaPendientePago.precio,
                    textoEfectivo: 'Efectivo (en taller)',
                    textoVolver: 'Volver a la cita',
                    onVolver: () => {
                        transicionVolverACita = true;
                        abrirModal('modalCita');
                    },
                    onCerrar: () => {
                        if (!transicionVolverACita) {
                            resetearModalCita();
                        }
                        transicionVolverACita = false;
                    },
                    onConfirmar: procesarPagoYCita
                });
            };
            if (instanciaCita && modalCitaEl.classList.contains('show')) {
                transicionAModalPago = true;
                modalCitaEl.addEventListener('hidden.bs.modal', abrirPagoCita, { once: true });
                instanciaCita.hide();
            } else {
                abrirPagoCita();
            }
        } catch (e) {
            console.error(e);
            mostrarResultadoModalCita('Error de conexión. Intenta de nuevo.', 'danger');
        } finally {
            this.disabled = false;
            this.innerHTML = '<i class="bi bi-calendar-check me-2"></i>Confirmar cita';
        }
    });
}

// Evalúa y actualiza dinámicamente los estados (1, 2, 3) del modal personalizado según los datos completados
function actualizarPasosPersonalizado() {
    const marcaVal = document.getElementById('pMarca')?.value?.trim() || '';
    const modeloVal = document.getElementById('pModelo')?.value?.trim() || '';
    const anioVal = document.getElementById('pAnio')?.value?.trim() || '';
    const anioNum = Number(anioVal);
    const anioValido = anioVal.length === 4 && !isNaN(anioNum) && anioNum >= 1990 && anioNum <= 2026;
    const paso1Completo = Boolean(marcaVal && modeloVal && anioValido);

    const descVal = document.getElementById('pDescripcion')?.value?.trim() || '';
    const paso2Completo = descVal.length >= 3;

    const nomVal = document.getElementById('pNombre')?.value?.trim() || '';
    const telVal = document.getElementById('pTelefono')?.value?.trim() || '';
    const paso3Completo = nomVal.length >= 3 && /^9[0-9]{8}$/.test(telVal);

    const elPaso1 = document.getElementById('pasoPersonalizado1');
    const elPaso2 = document.getElementById('pasoPersonalizado2');
    const elPaso3 = document.getElementById('pasoPersonalizado3');
    const linea1 = document.getElementById('pasoLinea1');
    const linea2 = document.getElementById('pasoLinea2');

    if (elPaso1) elPaso1.classList.toggle('activo', paso1Completo);
    if (elPaso2) elPaso2.classList.toggle('activo', paso2Completo);
    if (elPaso3) elPaso3.classList.toggle('activo', paso3Completo);

    if (linea1) linea1.classList.toggle('activa', paso1Completo);
    if (linea2) linea2.classList.toggle('activa', paso1Completo && paso2Completo);
}

// Configura el modal de servicio personalizado: selectores custom, pasos dinámicos, validaciones y envío
function iniciarModalPersonalizado() {
    if (typeof iniciarSelectPersonalizado === 'function') {
        iniciarSelectPersonalizado('pMarca', { portal: true, portalOwner: 'modalServicioPersonalizado' });
        iniciarSelectPersonalizado('pTipoVehiculo', { portal: true, portalOwner: 'modalServicioPersonalizado' });
        iniciarSelectPersonalizado('pCuando', { portal: true, portalOwner: 'modalServicioPersonalizado' });
        iniciarSelectPersonalizado('pContactoPref', { portal: true, portalOwner: 'modalServicioPersonalizado' });
    }

    const modalPers = document.getElementById('modalServicioPersonalizado');

    modalPers?.addEventListener('show.bs.modal', () => {
        actualizarPasosPersonalizado();
    });

    modalPers?.addEventListener('hidden.bs.modal', () => {
        ['pModelo', 'pAnio', 'pKm', 'pDescripcion', 'pNombre', 'pTelefono', 'pEmail'].forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.value = '';
                el.classList.remove('is-valid', 'is-invalid');
            }
        });
        ['pMarca', 'pTipoVehiculo', 'pCuando', 'pContactoPref'].forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.value = '';
                el.classList.remove('is-valid', 'is-invalid');
                el._customRefs?.trigger?.classList.remove('is-valid', 'is-invalid');
                el._customRefs?.wrapper?.classList.remove('is-valid', 'is-invalid');
                if (typeof sincronizarSelectPersonalizado === 'function') {
                    sincronizarSelectPersonalizado(el);
                }
            }
        });
        if (typeof cerrarTodosSelectsPersonalizados === 'function') {
            cerrarTodosSelectsPersonalizados();
        }
        document.querySelectorAll('#checkAreas .check-area-input').forEach(c => c.checked = false);
        const uBaja = document.getElementById('uBaja');
        if (uBaja) uBaja.checked = true;
        const alerta = document.getElementById('alertaServPersonalizado');
        if (alerta) alerta.classList.add('d-none');
        const contador = document.getElementById('contadorDesc');
        if (contador) contador.textContent = '0 / 500 caracteres';
        actualizarPasosPersonalizado();
        const btn = document.getElementById('btnEnviarPersonalizado');
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="bi bi-send-fill me-2"></i>Enviar solicitud';
        }
    });

    ['pMarca', 'pTipoVehiculo', 'pCuando', 'pContactoPref'].forEach(id => {
        const el = document.getElementById(id);
        el?.addEventListener('change', function () {
            this.classList.remove('is-invalid');
            this._customRefs?.trigger?.classList.remove('is-invalid');
            this._customRefs?.wrapper?.classList.remove('is-invalid');
            const contCol = this.closest('.col-sm-4, .col-sm-6, .col-12');
            const fb = contCol?.querySelector('.invalid-feedback');
            if (fb) fb.textContent = '';
            actualizarPasosPersonalizado();
        });
    });

    ['pModelo', 'pAnio', 'pKm', 'pDescripcion', 'pNombre', 'pTelefono', 'pEmail'].forEach(id => {
        const el = document.getElementById(id);
        el?.addEventListener('input', function () {
            this.classList.remove('is-invalid');
            const contCol = this.closest('.col-sm-4, .col-sm-6, .col-12');
            const fb = contCol?.querySelector('.invalid-feedback');
            if (fb) fb.textContent = '';
            actualizarPasosPersonalizado();
        });
    });

    document.querySelectorAll('#checkAreas .check-area-input, input[name="urgencia"]').forEach(el => {
        el.addEventListener('change', actualizarPasosPersonalizado);
    });

    document.getElementById('pDescripcion')?.addEventListener('input', function () {
        const max = 500;
        if (this.value.length > max) this.value = this.value.slice(0, max);
        document.getElementById('contadorDesc').textContent = `${Math.min(this.value.length, max)} / ${max} caracteres`;
        actualizarPasosPersonalizado();
    });

    document.getElementById('pTelefono')?.addEventListener('input', function () {
        this.value = this.value.replace(/\D/g, '').slice(0, 9);
        actualizarPasosPersonalizado();
    });

    document.getElementById('btnEnviarPersonalizado')?.addEventListener('click', async function () {
        const sesion = obtenerSesion();
        if (!sesion) return;
        let valido = true;
        const campos = [
            { id: 'pMarca', msg: 'Selecciona la marca del vehículo' },
            { id: 'pModelo', msg: 'Ingresa el modelo' },
            { id: 'pAnio', msg: 'Ingresa un año válido (ej: 2019)', test: v => {
                const n = Number(v.trim());
                return v.trim().length === 4 && !isNaN(n) && n >= 1990 && n <= 2026;
            }},
            { id: 'pDescripcion', msg: 'Describe el problema con tu vehículo' },
            { id: 'pNombre', msg: 'Ingresa tu nombre' },
            { id: 'pTelefono', msg: 'El teléfono debe empezar con 9 y tener 9 dígitos', test: v => /^9[0-9]{8}$/.test(v.trim()) }
        ];

        campos.forEach(({ id, msg, test }) => {
            const el = document.getElementById(id);
            if (!el) return;
            const contCol = el.closest('.col-sm-4, .col-sm-6, .col-12');
            const fb = contCol ? contCol.querySelector('.invalid-feedback') : el.parentNode.querySelector('.invalid-feedback');
            const trigger = el._customRefs?.trigger;
            const wrapper = el._customRefs?.wrapper;
            const pasó = test ? test(el.value) : el.value.trim() !== '';
            if (!pasó) {
                el.classList.add('is-invalid');
                el.classList.remove('is-valid');
                if (trigger) {
                    trigger.classList.add('is-invalid');
                    trigger.classList.remove('is-valid');
                }
                if (wrapper) {
                    wrapper.classList.add('is-invalid');
                    wrapper.classList.remove('is-valid');
                }
                if (fb) fb.textContent = msg;
                valido = false;
            } else {
                el.classList.remove('is-invalid');
                el.classList.add('is-valid');
                if (trigger) {
                    trigger.classList.remove('is-invalid');
                    trigger.classList.add('is-valid');
                }
                if (wrapper) {
                    wrapper.classList.remove('is-invalid');
                    wrapper.classList.add('is-valid');
                }
                if (fb) fb.textContent = '';
            }
        });

        actualizarPasosPersonalizado();
        if (!valido) return;

        const areas = [];
        ['aMotor', 'aElectrico', 'aFrenosS', 'aRefrig', 'aTransmision', 'aOtro'].forEach(id => {
            const chk = document.getElementById(id);
            if (chk?.checked) areas.push(chk.nextElementSibling.textContent.trim());
        });
        const urgencia = document.querySelector('input[name="urgencia"]:checked')?.value || 'baja';
        const cuando = document.getElementById('pCuando')?.value || 'No especificado';
        const tipoVal = document.getElementById('pTipoVehiculo')?.value || 'No especificado';
        const kmVal = document.getElementById('pKm')?.value ? `${document.getElementById('pKm').value} km` : 'No especificado';
        const vehiculo = `${document.getElementById('pMarca').value} ${document.getElementById('pModelo').value} ${document.getElementById('pAnio').value}`.trim();
        const descripcion = document.getElementById('pDescripcion').value.trim();
        const notas = `Solicitud de servicio personalizado.\n` +
            `Vehículo: ${vehiculo}\n` +
            `Tipo: ${tipoVal}\n` +
            `Kilometraje: ${kmVal}\n` +
            `Áreas afectadas: ${areas.join(', ') || 'No especificado'}\n` +
            `Ocurre: ${cuando}\n` +
            `Urgencia: ${urgencia}\n` +
            `Descripción: ${descripcion}\n` +
            `Contacto preferido: ${document.getElementById('pContactoPref')?.value || 'WhatsApp'}`;

        this.disabled = true;
        this.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Enviando...';
        try {
            const servResp = await fetch('/api/servicios/activos');
            const servicios = await servResp.json();
            const personalizado = servicios.find(s => s.nombre.toLowerCase().includes('personalizad'));
            const idServicio = personalizado ? personalizado.id : (servicios[0]?.id || null);
            if (!idServicio) {
                document.getElementById('alertaServPersonalizado').className = 'alert alert-warning py-2 text-center';
                document.getElementById('alertaServPersonalizado').innerHTML = '<i class="bi bi-exclamation-circle me-2"></i>No hay servicios disponibles para registrar la solicitud.';
                document.getElementById('alertaServPersonalizado').classList.remove('d-none');
                this.disabled = false;
                this.innerHTML = '<i class="bi bi-send-fill me-2"></i>Enviar solicitud';
                return;
            }
            const mañana = new Date();
            mañana.setDate(mañana.getDate() + 1);
            const fechaTentativa = formatearFechaLocalISO(mañana);
            const body = { fecha: fechaTentativa, hora: 'Por confirmar', vehiculo, notas, estado: 'Pendiente', usuario: { id: sesion.id }, servicio: { id: idServicio } };
            const resp = await fetch('/api/citas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
            if (!resp.ok) throw new Error('Error del servidor');
            document.getElementById('alertaServPersonalizado').className = 'alert alert-success py-2 text-center';
            document.getElementById('alertaServPersonalizado').innerHTML = '<i class="bi bi-check-circle-fill me-2"></i>¡Solicitud enviada! Te contactaremos en menos de 24 horas.';
            document.getElementById('alertaServPersonalizado').classList.remove('d-none');
            this.innerHTML = '<i class="bi bi-check2-circle me-2"></i>Solicitud enviada';
            setTimeout(() => {
                bootstrap.Modal.getInstance(document.getElementById('modalServicioPersonalizado'))?.hide();
            }, 2200);
        } catch (e) {
            console.error(e);
            document.getElementById('alertaServPersonalizado').className = 'alert alert-danger py-2 text-center';
            document.getElementById('alertaServPersonalizado').innerHTML = '<i class="bi bi-x-circle me-2"></i>Error de conexión. Intenta de nuevo.';
            document.getElementById('alertaServPersonalizado').classList.remove('d-none');
            this.disabled = false;
            this.innerHTML = '<i class="bi bi-send-fill me-2"></i>Enviar solicitud';
        }
    });
}
