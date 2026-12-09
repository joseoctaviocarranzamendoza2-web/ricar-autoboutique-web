package com.mecatools.web.controllers;

import com.mecatools.web.controllers.util.SesionValidator;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

@Controller
// Clase de controlador para manejar las rutas y vistas del panel del gerente.
public class PaginaGerenteController {

    // Inyección de dependencia del validador de sesión para verificar la
    // autenticidad y el rol del usuario.
    private final SesionValidator sesionValidator;
    private static final String ROL = "gerente";

    public PaginaGerenteController(SesionValidator sesionValidator) {
        this.sesionValidator = sesionValidator;
    }

    // ---- Navbar: páginas públicas con contexto de sesión ----

    @GetMapping("/inicio/gerente/{id}")
    public String inicio(@PathVariable Long id, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        return "navbar/inicio";
    }

    @GetMapping({"/servicios/gerente/{id}", "/servicios/gerente/{id}/catalogo"})
    public String servicios(@PathVariable Long id, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        return "navbar/servicios";
    }

    @GetMapping({"/productos/gerente/{id}", "/productos/gerente/{id}/catalogo"})
    public String productos(@PathVariable Long id, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        return "navbar/productos";
    }

    @GetMapping({"/nosotros/gerente/{id}", "/nosotros/gerente/{id}/trayectoria"})
    public String nosotros(@PathVariable Long id, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        return "navbar/nosotros";
    }

    @GetMapping({"/contacto/gerente/{id}", "/contacto/gerente/{id}/canales"})
    public String contacto(@PathVariable Long id, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        return "navbar/contacto";

    }

    @GetMapping("/panel/gerente/{id}/analisis/asistente-ia")
    public String panelAsistenteIA(@PathVariable Long id, Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL, id);
        model.addAttribute("seccionActiva", "asistente-ia");
        model.addAttribute("esGerenteSupremo", esGerenteSupremo(auth));
        return "roles/gerente";
    }

    @GetMapping("/terminos-y-condiciones/gerente/{id}")
    public String terminosYCondiciones(@PathVariable Long id, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        return "navbar/terminos";
    }

    @GetMapping("/politica-de-privacidad/gerente/{id}")
    public String politicaDePrivacidad(@PathVariable Long id, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        return "navbar/privacidad";
    }

    // ---- Sidebar: panel del gerente ----

    // Ruta raíz del panel: redirige a la última sección guardada si existe en
    // cookie, o al resumen por defecto
    @GetMapping("/gerente/{id}")
    public String panel(@PathVariable Long id,
            @CookieValue(value = "ultimaSeccionGerente", required = false) String ultimaSeccion, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        if ("reportes".equals(ultimaSeccion)) {
            return "redirect:/panel/gerente/" + id + "/analisis/reportes";
        } else if ("ventas".equals(ultimaSeccion)) {
            return "redirect:/panel/gerente/" + id + "/analisis/ventas";

        } else if ("asistente-ia".equals(ultimaSeccion)) {
            return "redirect:/panel/gerente/" + id + "/analisis/asistente-ia";
            
        } else if ("usuarios".equals(ultimaSeccion) && esGerenteSupremo(auth)) {
            return "redirect:/panel/gerente/" + id + "/gestion/usuarios";
        }
        return "redirect:/panel/gerente/" + id + "/general/resumen";
    }

    @GetMapping("/panel/gerente/{id}/general/resumen")
    public String panelResumen(@PathVariable Long id, Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL, id);
        model.addAttribute("seccionActiva", "dashboard");
        model.addAttribute("esGerenteSupremo", esGerenteSupremo(auth));
        return "roles/gerente";
    }

    @GetMapping("/panel/gerente/{id}/analisis/ventas")
    public String panelVentas(@PathVariable Long id, Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL, id);
        model.addAttribute("seccionActiva", "ventas");
        model.addAttribute("esGerenteSupremo", esGerenteSupremo(auth));
        return "roles/gerente";
    }

    @GetMapping("/panel/gerente/{id}/analisis/reportes")
    public String panelReportes(@PathVariable Long id, Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL, id);
        model.addAttribute("seccionActiva", "reportes");
        model.addAttribute("esGerenteSupremo", esGerenteSupremo(auth));
        return "roles/gerente";
    }

    // Ruta exclusiva para el Gerente Supremo: Gestión de usuarios y asignación de
    // privilegios por tiempo
    @GetMapping("/panel/gerente/{id}/gestion/usuarios")
    public String panelUsuarios(@PathVariable Long id, Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL, id);
        if (!esGerenteSupremo(auth)) {
            return "redirect:/panel/gerente/" + id + "/general/resumen";
        }
        model.addAttribute("seccionActiva", "usuarios");
        model.addAttribute("esGerenteSupremo", true);
        return "roles/gerente";
    }

    private boolean esGerenteSupremo(Authentication auth) {
        return auth != null && auth.getPrincipal() instanceof com.mecatools.web.security.UsuarioDetails ud
                && ud.getUsuario().esGerenteSupremo();
    }

}
