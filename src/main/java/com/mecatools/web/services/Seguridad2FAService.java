package com.mecatools.web.services;

import com.mecatools.web.models.UsuarioAuditoria;
import com.mecatools.web.repositories.UsuarioAuditoriaRepository;
import com.mecatools.web.repositories.UsuarioRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;

// Gestiona el control persistente de intentos fallidos y bloqueo temporal de 2 horas para el PIN 2FA del Gerente Supremo
@Service
public class Seguridad2FAService {

    public static final int MAX_INTENTOS_PIN = 5;
    public static final Duration DURACION_BLOQUEO = Duration.ofHours(2);

    private final UsuarioAuditoriaRepository usuarioAuditoriaRepository;
    private final UsuarioRepository usuarioRepository;
    private final Clock clock;

    @Autowired
    public Seguridad2FAService(UsuarioAuditoriaRepository usuarioAuditoriaRepository,
            UsuarioRepository usuarioRepository) {
        this(usuarioAuditoriaRepository, usuarioRepository, Clock.systemDefaultZone());
    }

    public Seguridad2FAService(UsuarioAuditoriaRepository usuarioAuditoriaRepository,
            UsuarioRepository usuarioRepository, Clock clock) {
        this.usuarioAuditoriaRepository = usuarioAuditoriaRepository;
        this.usuarioRepository = usuarioRepository;
        this.clock = clock;
    }

    public record Estado2FA(
            boolean bloqueado,
            int intentosFallidos,
            int intentosMaximos,
            int intentosRestantes,
            LocalDateTime bloqueoHasta,
            long segundosRestantes) {
    }

    // Verifica si existe bloqueo temporal activo; si ya expiraron las 2 horas, restablece el contador automáticamente
    @Transactional
    public Estado2FA verificarEstadoBloqueo(Long usuarioId) {
        if (usuarioId == null) {
            return construirEstadoLibre(0);
        }
        UsuarioAuditoria auditoria = usuarioAuditoriaRepository.findByUsuarioId(usuarioId).orElse(null);
        if (auditoria == null) {
            return construirEstadoLibre(0);
        }

        LocalDateTime ahora = LocalDateTime.now(clock);
        LocalDateTime bloqueoHasta = auditoria.getBloqueoHasta2fa();
        if (bloqueoHasta != null) {
            if (ahora.isBefore(bloqueoHasta)) {
                long segundos = Math.max(1L, Duration.between(ahora, bloqueoHasta).getSeconds());
                return new Estado2FA(true, MAX_INTENTOS_PIN, MAX_INTENTOS_PIN, 0, bloqueoHasta, segundos);
            }
            auditoria.setIntentosFallidos2fa(0);
            auditoria.setBloqueoHasta2fa(null);
            usuarioAuditoriaRepository.save(auditoria);
            return construirEstadoLibre(0);
        }

        int fallos = normalizarIntentos(auditoria.getIntentosFallidos2fa());
        return construirEstadoLibre(fallos);
    }

    // Registra un intento fallido de PIN 2FA y activa el bloqueo de 2 horas al alcanzar el quinto intento
    @Transactional
    public Estado2FA registrarIntentoFallido(Long usuarioId) {
        UsuarioAuditoria auditoria = usuarioAuditoriaRepository.findByUsuarioId(usuarioId).orElseGet(() -> {
            UsuarioAuditoria nueva = new UsuarioAuditoria();
            nueva.setUsuario(usuarioRepository.getReferenceById(usuarioId));
            return nueva;
        });

        LocalDateTime ahora = LocalDateTime.now(clock);
        LocalDateTime bloqueoActual = auditoria.getBloqueoHasta2fa();
        if (bloqueoActual != null && ahora.isBefore(bloqueoActual)) {
            long segundos = Math.max(1L, Duration.between(ahora, bloqueoActual).getSeconds());
            return new Estado2FA(true, MAX_INTENTOS_PIN, MAX_INTENTOS_PIN, 0, bloqueoActual, segundos);
        }

        int baseIntentos = bloqueoActual != null ? 0 : normalizarIntentos(auditoria.getIntentosFallidos2fa());
        int nuevosIntentos = Math.min(MAX_INTENTOS_PIN, baseIntentos + 1);

        if (nuevosIntentos >= MAX_INTENTOS_PIN) {
            LocalDateTime hasta = ahora.plus(DURACION_BLOQUEO);
            auditoria.setIntentosFallidos2fa(MAX_INTENTOS_PIN);
            auditoria.setBloqueoHasta2fa(hasta);
            usuarioAuditoriaRepository.save(auditoria);
            long segundos = Math.max(1L, Duration.between(ahora, hasta).getSeconds());
            return new Estado2FA(true, MAX_INTENTOS_PIN, MAX_INTENTOS_PIN, 0, hasta, segundos);
        }

        auditoria.setIntentosFallidos2fa(nuevosIntentos);
        auditoria.setBloqueoHasta2fa(null);
        usuarioAuditoriaRepository.save(auditoria);
        return construirEstadoLibre(nuevosIntentos);
    }

    // Restablece los contadores 2FA tras una verificación exitosa del PIN
    @Transactional
    public void limpiarIntentos(Long usuarioId) {
        if (usuarioId == null) {
            return;
        }
        UsuarioAuditoria auditoria = usuarioAuditoriaRepository.findByUsuarioId(usuarioId).orElse(null);
        if (auditoria == null) {
            return;
        }
        if (normalizarIntentos(auditoria.getIntentosFallidos2fa()) != 0 || auditoria.getBloqueoHasta2fa() != null) {
            auditoria.setIntentosFallidos2fa(0);
            auditoria.setBloqueoHasta2fa(null);
            usuarioAuditoriaRepository.save(auditoria);
        }
    }

    public static String formatearTiempoRestante(long segundosRestantes) {
        long seg = Math.max(1L, segundosRestantes);
        long horas = seg / 3600;
        long minutos = (seg % 3600) / 60;
        long segundos = seg % 60;
        if (horas > 0) {
            return String.format("%d h %02d min %02d s", horas, minutos, segundos);
        }
        if (minutos > 0) {
            return String.format("%d min %02d s", minutos, segundos);
        }
        return String.format("%d s", segundos);
    }

    private Estado2FA construirEstadoLibre(int intentosFallidos) {
        int fallos = Math.max(0, Math.min(MAX_INTENTOS_PIN - 1, intentosFallidos));
        return new Estado2FA(false, fallos, MAX_INTENTOS_PIN, MAX_INTENTOS_PIN - fallos, null, 0L);
    }

    private int normalizarIntentos(Integer intentos) {
        return (intentos == null || intentos < 0) ? 0 : intentos;
    }
}
