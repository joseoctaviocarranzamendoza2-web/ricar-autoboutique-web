// Paquete de entidades de dominio para el modelo de datos
package com.mecatools.web.models;

// Imports para JPA, validación y serialización de la entidad Cita
import jakarta.persistence.*;
import jakarta.validation.constraints.*;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDate;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

// Marca la clase como entidad JPA
@Entity
// Asigna la entidad a la tabla cita
@Table(name = "cita")
// Lombok genera getters
@Getter
// Lombok genera setters
@Setter

// Entidad JPA que representa una cita agendada
public class Cita {

    // Grupo de validación aplicado únicamente al crear una nueva cita
    public interface OnCreate {}

    // Identificador auto generado
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // Fecha de la cita que debe ser futura al momento de registrarse
    @NotNull(message = "La fecha no puede estar vacía")
    @Future(message = "La fecha debe ser una fecha futura", groups = OnCreate.class)
    @Column(nullable = false)
    private LocalDate fecha;

    // Evita que el usuario reserve una cita para la fecha actual cuando ya se ha pasado el horario.
    @AssertTrue(message = "La fecha debe ser posterior al día actual", groups = OnCreate.class)
    public boolean isFechaPosteriorAlDiaActual() {
        return fecha != null && fecha.isAfter(LocalDate.now());
    }

    // Hora de la cita obligatoria
    @NotBlank(message = "La hora no puede estar vacía")
    @Column(nullable = false)
    private String hora;

    // Nombre del vehículo obligatorio
    @NotBlank(message = "El vehículo no puede estar vacío")
    @Size(min = 3, max = 100, message = "Entre 3 y 100 caracteres")
    @Column(nullable = false)
    private String vehiculo;

    // Notas opcionales de la cita
    @Size(max = 2000, message = "Máximo 2000 caracteres")
    @Column(columnDefinition = "TEXT")
    private String notas;

    // Estado de la cita con valores permitidos
    @NotBlank(message = "El estado no puede estar vacío")
    @Pattern(regexp = "Pendiente|Confirmada|Completada|Cancelada", message = "Estado inválido")
    @Column(nullable = false)
    private String estado;

    // Método de pago elegido por el cliente al agendar la cita
    @Size(max = 60, message = "El método de pago no puede superar los 60 caracteres")
    @Column(name = "metodo_pago", length = 60)
    private String metodoPago;

    // Motivo de cancelación registrado por administración o el usuario
    @Column(name = "motivo_cancelacion", columnDefinition = "TEXT")
    private String motivoCancelacion;

    // Evidencia opcional (imagen) adjuntada al momento de la cancelación
    @Column(name = "evidencia_cancelacion", columnDefinition = "MEDIUMTEXT")
    private String evidenciaCancelacion;

    // Nombre y rol del usuario/administrador que canceló la cita
    @Column(name = "cancelado_por", length = 150)
    private String canceladoPor;

    // Fecha y hora en la que se canceló la cita
    @Column(name = "fecha_cancelacion")
    private java.time.LocalDateTime fechaCancelacion;

    // Relación ManyToOne hacia el usuario que solicita la cita
    @ManyToOne
    @JoinColumn(name = "id_usuario", nullable = false)
    @JsonIgnoreProperties({ "compras", "citas", "password" })
    private Usuario usuario;

    // Relación ManyToOne hacia el servicio reservado
    @ManyToOne
    @JoinColumn(name = "id_servicio", nullable = false)
    @JsonIgnoreProperties({ "citas" })
    private Servicio servicio;

}
