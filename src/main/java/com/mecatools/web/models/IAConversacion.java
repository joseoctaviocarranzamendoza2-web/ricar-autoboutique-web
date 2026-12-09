package com.mecatools.web.models;

import jakarta.persistence.*;
import java.time.LocalDateTime;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "ia_conversacion", indexes = {
        @Index(name = "idx_ia_conversacion_usuario_actualizado", columnList = "usuario_id, actualizado_en")
})
@Getter
@Setter
public class IAConversacion {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "usuario_id", nullable = false)
    private Usuario usuario;

    @Column(nullable = false, length = 160)
    private String titulo;

    @Lob
    @Column(nullable = false, columnDefinition = "LONGTEXT")
    private String mensajesJson = "[]";

    @Lob
    @Column(columnDefinition = "LONGTEXT")
    private String ultimoAnalisisJson;

    @Column(nullable = false)
    private LocalDateTime creadoEn;

    @Column(nullable = false)
    private LocalDateTime actualizadoEn;

    @PrePersist
    void alCrear() {
        creadoEn = LocalDateTime.now();
        actualizadoEn = creadoEn;
    }

    @PreUpdate
    void alActualizar() { actualizadoEn = LocalDateTime.now(); }
}
