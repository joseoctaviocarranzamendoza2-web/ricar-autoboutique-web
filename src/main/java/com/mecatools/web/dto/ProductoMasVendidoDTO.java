package com.mecatools.web.dto;

public record ProductoMasVendidoDTO(
        Long id,
        String nombre,
        Double precio,
        String imagen,
        String etiqueta,
        String categoriaNombre) {
}
