package com.mecatools.web.services;

import com.mecatools.web.dto.IAAnalisisDTO;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

@Service
public class AIAnalysisService {
    private final RestClient client;
    private final String apiKey;
    private final String model;

    public AIAnalysisService(@Value("${ia.url}") String url,
            @Value("${ia.api-key:}") String apiKey,
            @Value("${ia.model}") String model) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(3000);
        requestFactory.setReadTimeout(12000);
        this.client = RestClient.builder().baseUrl(url).requestFactory(requestFactory).build();
        this.apiKey = apiKey;
        this.model = model;
    }

    public String interpretar(String pregunta, IAAnalisisDTO contexto, String historial) {
        if (pregunta == null || pregunta.isBlank()) {
            return "No entendí la consulta porque está vacía. Escribe una pregunta sobre ventas, inventario, clientes, servicios o citas.";
        }
        if (pregunta.isEmpty() && esSaludo(pregunta)) {
            return "Hola. Soy el asistente de RICAR. Puedo ayudarte a analizar ventas, inventario, clientes, productos, servicios y citas. ¿Qué deseas consultar?";
        }
        if (pregunta.isEmpty() && contexto == null && !esConsultaRICAR(pregunta)) {
            return respuestaLocal(pregunta, contexto);
        }
        if (apiKey == null || apiKey.isBlank()) return respuestaLocal(pregunta, contexto);

        String sistema = "Eres el analista empresarial de RICAR. Responde siempre en español, "
                + "con redacción profesional, clara y específica. Usa exclusivamente los hechos del contexto. "
                + "Menciona cifras exactas, periodo y comparación cuando estén disponibles. "
                + "Explica qué significa el resultado para el gerente. Separa hechos, limitaciones y recomendaciones. "
                + "No inventes ventas, productos, clientes, costos, porcentajes ni causas. "
                + "Responde también saludos y preguntas nuevas usando el historial y contexto disponible. "
                + "Si falta información o la consulta no corresponde al contexto, dilo explícitamente y responde de forma amable que no entendiste o no tienes datos suficientes. No ejecutes SQL ni acciones.";

        String contenido = "Pregunta del gerente: " + pregunta
                + "\nHistorial relevante: " + limitarHistorial(historial)
                + "\nContexto empresarial calculado por el backend:\n" + contextoTexto(contexto)
                + "\nRedacta una respuesta concreta de 2 a 4 párrafos. Comienza con la conclusión principal. "
                + "Sustenta cada afirmación con los datos disponibles.";

        Map<String, Object> body = Map.of(
                "model", model,
                "temperature", 0.15,
                "max_tokens", 220,
                "messages", new Object[] {
                        Map.of("role", "system", "content", sistema),
                        Map.of("role", "user", "content", contenido)
                });
        try {
            Map<?, ?> response = client.post().contentType(MediaType.APPLICATION_JSON)
                    .header("Authorization", "Bearer " + apiKey)
                    .body(body).retrieve().body(Map.class);
            Object choices = response == null ? null : response.get("choices");
            if (choices instanceof java.util.List<?> list && !list.isEmpty()
                    && list.get(0) instanceof Map<?, ?> choice
                    && choice.get("message") instanceof Map<?, ?> message) {
                Object contentResponse = message.get("content");
                if (contentResponse instanceof String text && !text.isBlank()) return text.trim();
            }
        } catch (RuntimeException ignored) {
            // Se conserva la respuesta factual calculada por el backend.
        }
        return respuestaLocal(pregunta, contexto);
    }

    private String respuestaLocal(String pregunta, IAAnalisisDTO c) {
        if (c == null || c.kpis() == null || c.kpis().isEmpty()) {
            return "No entendí la consulta o no tengo contexto suficiente para responderla. Puedo ayudarte con ventas, inventario, clientes, servicios y citas de RICAR.";
        }
        StringBuilder respuesta = new StringBuilder();
        respuesta.append(c.titulo()).append(" — periodo analizado: ").append(c.periodo()).append(". ");
        respuesta.append(c.descripcion()).append(" Los datos registrados muestran ");
        for (int i = 0; i < c.kpis().size(); i++) {
            IAAnalisisDTO.Kpi kpi = c.kpis().get(i);
            if (i > 0) respuesta.append("; ");
            respuesta.append(kpi.etiqueta()).append(" = ").append(kpi.valor());
            if (kpi.unidad() != null && !kpi.unidad().isBlank()) respuesta.append(" ").append(kpi.unidad());
            if (kpi.variacion() != null && !kpi.variacion().isBlank()) {
                respuesta.append(" (variación: ").append(kpi.variacion()).append(")");
            }
        }
        respuesta.append(".");
        if (!c.advertencias().isEmpty()) respuesta.append(" Limitación de los datos: ").append(String.join(" ", c.advertencias()));
        if (!c.recomendaciones().isEmpty()) respuesta.append(" Siguiente acción sugerida: ").append(String.join(" ", c.recomendaciones()));
        return respuesta.toString();
    }

    private boolean esSaludo(String pregunta) {
        String q = pregunta.toLowerCase(java.util.Locale.ROOT).trim();
        return q.matches("^(hola|hey|oye|buenos días|buenas tardes|buenas noches|buenas|gracias|adiós|ayuda)[!.?, ]*$");
    }

    private boolean esConsultaRICAR(String pregunta) {
        String q = pregunta.toLowerCase(java.util.Locale.ROOT);
        return q.matches(".*(venta|ingreso|compra|inventario|stock|producto|servicio|cita|cliente|rentab|gananc|margen|precio|recomend|mejor|más vendido|demanda|negocio|proyecc|compar|cuánto|cuántos|cuál|cual|cómo|como|qué|que|por qué|porque).*" );
    }

    private String contextoTexto(IAAnalisisDTO c) {
        StringBuilder texto = new StringBuilder();
        texto.append("Título: ").append(c.titulo()).append("\nPeriodo: ").append(c.periodo())
                .append("\nDescripción: ").append(c.descripcion()).append("\nKPIs: ");
        c.kpis().forEach(k -> texto.append("[ ").append(k.etiqueta()).append(" = ")
                .append(k.valor()).append(" ").append(k.unidad())
                .append(", variación = ").append(k.variacion()).append(" ] "));
        if (!c.tabla().isEmpty()) texto.append("\nDetalle de tabla: ").append(c.tabla());
        if (!c.advertencias().isEmpty()) texto.append("\nAdvertencias: ").append(c.advertencias());
        if (!c.recomendaciones().isEmpty()) texto.append("\nRecomendaciones: ").append(c.recomendaciones());
        return texto.toString();
    }

    private String limitarHistorial(String historial) {
        if (historial == null) return "[]";
        return historial.length() <= 6000 ? historial : historial.substring(historial.length() - 6000);
    }
}
