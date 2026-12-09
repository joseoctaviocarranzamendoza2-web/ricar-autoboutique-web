package com.mecatools.web.dto;

public record ServicioMasUsadoDTO(
        Long id,
        String nombre,
        Double precioBase,
        Integer duracionHoras,
        String descripcion,
        String imagen,
        String categoria) {
}
