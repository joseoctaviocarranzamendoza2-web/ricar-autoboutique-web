package com.mecatools.web;

import com.mecatools.web.models.Usuario;
import com.mecatools.web.models.UsuarioAuditoria;
import com.mecatools.web.repositories.UsuarioAuditoriaRepository;
import com.mecatools.web.repositories.UsuarioRepository;
import com.mecatools.web.services.Seguridad2FAService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

class Seguridad2FAServiceTest {

    private AtomicReference<UsuarioAuditoria> almacen;
    private MutableClock clock;
    private Seguridad2FAService service;

    @BeforeEach
    void setUp() {
        almacen = new AtomicReference<>(null);
        Usuario u = new Usuario();
        u.setId(1L);
        u.setEmail("cmjose21@gmail.com");

        UsuarioAuditoriaRepository audRepo = (UsuarioAuditoriaRepository) Proxy.newProxyInstance(
                UsuarioAuditoriaRepository.class.getClassLoader(),
                new Class<?>[]{UsuarioAuditoriaRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findByUsuarioId" -> Optional.ofNullable(almacen.get());
                    case "save" -> {
                        UsuarioAuditoria saved = (UsuarioAuditoria) args[0];
                        almacen.set(saved);
                        yield saved;
                    }
                    default -> throw new UnsupportedOperationException(method.getName());
                });

        UsuarioRepository userRepo = (UsuarioRepository) Proxy.newProxyInstance(
                UsuarioRepository.class.getClassLoader(),
                new Class<?>[]{UsuarioRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "getReferenceById" -> u;
                    default -> throw new UnsupportedOperationException(method.getName());
                });

        clock = new MutableClock(Instant.parse("2026-12-02T18:00:00Z"), ZoneId.of("UTC"));
        service = new Seguridad2FAService(audRepo, userRepo, clock);
    }

    @Test
    void bloqueaPorDosHorasAlQuintoIntentoYDesbloqueaTrasExpirar() {
        for (int intento = 1; intento <= 4; intento++) {
            Seguridad2FAService.Estado2FA estado = service.registrarIntentoFallido(1L);
            assertFalse(estado.bloqueado(), "No debe bloquear antes del 5to intento");
            assertEquals(intento, estado.intentosFallidos());
            assertEquals(5 - intento, estado.intentosRestantes());
            assertNull(estado.bloqueoHasta());
        }

        // 5to intento fallido activa el bloqueo temporal de 2 horas
        Seguridad2FAService.Estado2FA quinto = service.registrarIntentoFallido(1L);
        assertTrue(quinto.bloqueado());
        assertEquals(5, quinto.intentosFallidos());
        assertEquals(0, quinto.intentosRestantes());
        assertEquals(7200L, quinto.segundosRestantes());
        assertNotNull(quinto.bloqueoHasta());

        // A 1 hora y 59 minutos con 59 segundos sigue bloqueado
        clock.avanzar(Duration.ofHours(2).minusSeconds(1));
        Seguridad2FAService.Estado2FA casiExpira = service.verificarEstadoBloqueo(1L);
        assertTrue(casiExpira.bloqueado());
        assertEquals(1L, casiExpira.segundosRestantes());

        // Al cumplirse exactamente las 2 horas, se desbloquea y reinicia el contador
        clock.avanzar(Duration.ofSeconds(1));
        Seguridad2FAService.Estado2FA desbloqueado = service.verificarEstadoBloqueo(1L);
        assertFalse(desbloqueado.bloqueado());
        assertEquals(0, desbloqueado.intentosFallidos());
        assertEquals(5, desbloqueado.intentosRestantes());
        assertNull(desbloqueado.bloqueoHasta());
    }

    @Test
    void limpiarIntentosReiniciaContadorTrasVerificacionExitosa() {
        service.registrarIntentoFallido(1L);
        service.registrarIntentoFallido(1L);
        assertEquals(2, service.verificarEstadoBloqueo(1L).intentosFallidos());

        service.limpiarIntentos(1L);
        Seguridad2FAService.Estado2FA limpio = service.verificarEstadoBloqueo(1L);
        assertFalse(limpio.bloqueado());
        assertEquals(0, limpio.intentosFallidos());
        assertEquals(5, limpio.intentosRestantes());
    }

    private static final class MutableClock extends Clock {
        private Instant instant;
        private final ZoneId zone;

        private MutableClock(Instant instant, ZoneId zone) {
            this.instant = instant;
            this.zone = zone;
        }

        void avanzar(Duration d) {
            this.instant = this.instant.plus(d);
        }

        @Override
        public ZoneId getZone() {
            return zone;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return new MutableClock(instant, zone);
        }

        @Override
        public Instant instant() {
            return instant;
        }
    }
}
