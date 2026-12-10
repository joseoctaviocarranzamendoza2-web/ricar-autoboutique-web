package com.mecatools.web.api;

import com.mecatools.web.models.Comentario;
import com.mecatools.web.models.Usuario;
import com.mecatools.web.security.UsuarioDetails;
import com.mecatools.web.services.ComentarioService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.validation.BindingResult;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;

// Controlador REST para manejar las operaciones relacionadas con la entidad Comentario.
@RestController
// Mapeo de la ruta base para las operaciones de comentario.
@RequestMapping("/api/comentarios")
// Clase de controlador para manejar las solicitudes HTTP relacionadas con la entidad Comentario.
public class ComentarioApiController {

    // Inyección de dependencia del servicio de comentario para manejar la lógica de negocio.
    private final ComentarioService comentarioService;

    public ComentarioApiController(ComentarioService comentarioService) {
        this.comentarioService = comentarioService;
    }

    // Método para listar todos los comentarios disponibles en la base de datos. Devuelve una respuesta HTTP con el estado OK y la lista de comentarios.
    @GetMapping
    public ResponseEntity<List<Comentario>> listar() {
        return ResponseEntity.ok(comentarioService.listar());
    }

    // Método para obtener el comentario del usuario autenticado sin exponer su ID en la URL.
    @GetMapping("/mio")
    public ResponseEntity<?> obtenerMio(Authentication auth) {
        Usuario usuario = usuarioDe(auth);
        if (usuario == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "No autenticado"));
        }
        return comentarioService.obtenerPorUsuario(usuario.getId()).<ResponseEntity<?>>map(ResponseEntity::ok).orElse(ResponseEntity.notFound().build());
    }

    // Método para crear un nuevo comentario. Valida los datos recibidos y devuelve una respuesta HTTP con el estado Created y el comentario creado, o un estado Bad Request si hay errores de validación, o un estado Forbidden si el usuario no tiene permiso para crear el comentario, o un estado Conflict si hay conflictos en la creación del comentario.
    @PostMapping
    public ResponseEntity<?> crear(@Valid @RequestBody Comentario comentario, BindingResult result, Authentication auth) {
        if (result.hasErrors()) {
            String msg = result.getFieldErrors().stream().map(e -> e.getDefaultMessage()).findFirst().orElse("Datos inválidos");
            return ResponseEntity.badRequest().body(Map.of("error", msg));
        }
        Usuario usuario = usuarioDe(auth);
        if (usuario == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "No autenticado"));
        }
        try {
            return ResponseEntity.status(HttpStatus.CREATED).body(comentarioService.crear(comentario, usuario));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalStateException e) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", e.getMessage()));
        }
    }

    // Método para actualizar el comentario del usuario autenticado sin exponer su ID en la URL.
    @PutMapping("/mio")
    public ResponseEntity<?> actualizarMio(@Valid @RequestBody Comentario datos, Authentication auth) {
        Usuario usuario = usuarioDe(auth);
        if (usuario == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "No autenticado"));
        }
        try {
            return ResponseEntity.ok(comentarioService.actualizar(usuario.getId(), datos, usuario));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        }
    }

    // Método para eliminar el comentario del usuario autenticado sin exponer su ID en la URL.
    @DeleteMapping("/mio")
    public ResponseEntity<?> eliminarMio(Authentication auth) {
        Usuario usuario = usuarioDe(auth);
        if (usuario == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "No autenticado"));
        }
        try {
            comentarioService.eliminar(usuario.getId(), usuario);
            return ResponseEntity.ok(Map.of("mensaje", "Comentario eliminado"));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        }
    }

    // Método privado para obtener el usuario autenticado a partir del objeto Authentication. Devuelve el usuario correspondiente al principal de la autenticación.
    private Usuario usuarioDe(Authentication auth) {
        if (auth == null || !auth.isAuthenticated() || !(auth.getPrincipal() instanceof UsuarioDetails details)) {
            return null;
        }
        return details.getUsuario();
    }

}
