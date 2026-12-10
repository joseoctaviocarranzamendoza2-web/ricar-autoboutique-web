package com.mecatools.web.api;

import com.mecatools.web.dto.*;
import com.mecatools.web.models.IAConversacion;
import com.mecatools.web.repositories.IAConversacionRepository;
import com.mecatools.web.security.UsuarioDetails;
import com.mecatools.web.services.AIAnalysisService;
import com.mecatools.web.services.IAAnalisisService;
import jakarta.validation.Valid;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

@RestController
@RequestMapping("/api/gerente/ia")
@PreAuthorize("hasAuthority('gerente')")
public class IAAnalisisApiController {
    private static final TypeReference<List<Map<String, Object>>> MENSAJES_TYPE =
            new TypeReference<>() {};

    private final IAAnalisisService analisis;
    private final AIAnalysisService ia;
    private final IAConversacionRepository conversaciones;
    private final ObjectMapper mapper;

    public IAAnalisisApiController(IAAnalisisService analisis, AIAnalysisService ia, IAConversacionRepository conversaciones, ObjectMapper mapper) {
        this.analisis = analisis; this.ia = ia; this.conversaciones = conversaciones; this.mapper = mapper;
    }

    @PostMapping("/consultas")
    public IAAnalisisDTO consultar(@Valid @RequestBody IAConsultaDTO request, Authentication auth) throws Exception {
        UsuarioDetails principal = (UsuarioDetails) auth.getPrincipal();
        IAConversacion c = request.conversacionId() == null
                ? nueva(principal, request.pregunta())
                : conversaciones.findByIdAndUsuario_Id(request.conversacionId(), principal.getUsuario().getId())
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Conversación no encontrada"));
        IAAnalisisDTO base = analisis.preparar(request.pregunta());
        String historial = c.getMensajesJson();
        String respuesta = ia.interpretar(request.pregunta(), base, historial);
        IAAnalisisDTO result = new IAAnalisisDTO(String.valueOf(c.getId()), request.pregunta(), respuesta, base.titulo(), base.descripcion(), base.periodo(), base.kpis(), base.graficos(), base.tabla(), base.observaciones(), base.recomendaciones(), base.advertencias());
        List<Map<String, Object>> mensajes = mapper.readValue(c.getMensajesJson(), MENSAJES_TYPE);
        mensajes.add(Map.of("rol", "usuario", "texto", request.pregunta())); mensajes.add(Map.of("rol", "ia", "texto", respuesta, "analisis", result));
        c.setMensajesJson(mapper.writeValueAsString(mensajes)); c.setUltimoAnalisisJson(mapper.writeValueAsString(result)); conversaciones.save(c);
        return result;
    }

    @GetMapping("/conversaciones")
    public List<Map<String,Object>> listar(Authentication auth) {
        Long id = ((UsuarioDetails) auth.getPrincipal()).getUsuario().getId();
        return conversaciones.findTop30ByUsuario_IdOrderByActualizadoEnDesc(id).stream().map(c -> {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", c.getId()); item.put("titulo", c.getTitulo()); item.put("actualizadoEn", c.getActualizadoEn());
            return item;
        }).toList();
    }

    @GetMapping("/conversaciones/{id}")
    public ResponseEntity<?> obtener(@PathVariable Long id, Authentication auth) throws Exception {
        Long usuarioId = ((UsuarioDetails) auth.getPrincipal()).getUsuario().getId();
        return conversaciones.findByIdAndUsuario_Id(id, usuarioId).map(c -> {
            try { return ResponseEntity.ok(mapper.readValue(c.getMensajesJson(), MENSAJES_TYPE)); } catch (Exception e) { return ResponseEntity.internalServerError().build(); }
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @DeleteMapping("/conversaciones/{id}")
    public ResponseEntity<Void> eliminar(@PathVariable Long id, Authentication auth) {
        Long usuarioId = ((UsuarioDetails) auth.getPrincipal()).getUsuario().getId();
        return conversaciones.findByIdAndUsuario_Id(id, usuarioId).map(c -> { conversaciones.delete(c); return ResponseEntity.noContent().<Void>build(); }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    private IAConversacion nueva(UsuarioDetails p, String pregunta) { IAConversacion c = new IAConversacion(); c.setUsuario(p.getUsuario()); c.setTitulo(pregunta.length() > 150 ? pregunta.substring(0, 150) : pregunta); return conversaciones.save(c); }
}
