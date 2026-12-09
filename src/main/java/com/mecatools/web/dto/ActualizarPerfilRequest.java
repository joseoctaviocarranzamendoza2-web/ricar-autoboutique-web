package com.mecatools.web.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record ActualizarPerfilRequest(
        @NotBlank(message = "Ingresa tus nombres.")
        @Size(min = 2, max = 50, message = "Usa entre 2 y 50 caracteres.")
        String nombres,

        @NotBlank(message = "Ingresa tus apellidos.")
        @Size(min = 2, max = 50, message = "Usa entre 2 y 50 caracteres.")
        String apellidos,

        @NotBlank(message = "Ingresa tu teléfono.")
        @Pattern(regexp = "9(?!87654321)[0-9]{8}", message = "Ingresa 9 dígitos y comienza con 9.")
        String telefono,

        @Pattern(regexp = "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$", message = "Ingresa un correo electrónico válido.")
        String email,

        @Size(max = 50, message = "La ciudad no puede superar los 50 caracteres.")
        String ciudad
) {
}
