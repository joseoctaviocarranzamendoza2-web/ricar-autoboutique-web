package com.mecatools.web.dto;

import java.util.List;
import java.util.Map;

public record IAAnalisisDTO(
        String id,
        String pregunta,
        String respuesta,
        String titulo,
        String descripcion,
        String periodo,
        List<Kpi> kpis,
        List<Grafico> graficos,
        List<Map<String, Object>> tabla,
        List<String> observaciones,
        List<String> recomendaciones,
        List<String> advertencias) {
    public record Kpi(String etiqueta, String valor, String unidad, String variacion) {}
    public record Grafico(String tipo, String titulo, List<String> etiquetas,
            List<Serie> series, String unidad, String periodo) {}
    public record Serie(String nombre, List<Number> valores) {}
}
