package com.mecatools.web;

import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Set;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import com.mecatools.web.dto.ActualizarPerfilRequest;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;

class ActualizarPerfilRequestTest {

    private static ValidatorFactory validatorFactory;
    private static Validator validator;

    @BeforeAll
    static void crearValidador() {
        validatorFactory = Validation.buildDefaultValidatorFactory();
        validator = validatorFactory.getValidator();
    }

    @AfterAll
    static void cerrarValidador() {
        validatorFactory.close();
    }

    @Test
    void aceptaCiudadOpcional() {
        ActualizarPerfilRequest request = new ActualizarPerfilRequest(
                "Ana", "Pérez", "912345678", null, null);

        assertTrue(validator.validate(request).isEmpty());
    }

    @Test
    void aceptaCorreoValido() {
        ActualizarPerfilRequest request = new ActualizarPerfilRequest(
                "Ana", "Pérez", "912345678", "ana@example.com", null);

        assertTrue(validator.validate(request).isEmpty());
    }

    @Test
    void rechazaCorreoVacioCuandoSeEnvia() {
        ActualizarPerfilRequest request = new ActualizarPerfilRequest(
                "Ana", "Pérez", "912345678", "", null);

        assertTrue(validator.validate(request).stream()
                .anyMatch(v -> v.getPropertyPath().toString().equals("email")));
    }

    @Test
    void validaCamposObligatoriosYTelefono() {
        ActualizarPerfilRequest request = new ActualizarPerfilRequest(
                "", "Pérez", "987654321", null, "Ciudad");

        Set<ConstraintViolation<ActualizarPerfilRequest>> violations = validator.validate(request);

        assertTrue(violations.stream().anyMatch(v -> v.getPropertyPath().toString().equals("nombres")));
        assertTrue(violations.stream().anyMatch(v -> v.getPropertyPath().toString().equals("telefono")));
    }
}
