package com.mecatools.web.controllers;

import com.mecatools.web.controllers.util.SesionValidator;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;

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

    @GetMapping("/inicio/gerente")
    public String inicio(Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        return "navbar/inicio";
    }

    @GetMapping({"/servicios/gerente", "/servicios/gerente/catalogo"})
    public String servicios(Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        return "navbar/servicios";
    }

    @GetMapping({"/productos/gerente", "/productos/gerente/catalogo"})
    public String productos(Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        return "navbar/productos";
    }

    @GetMapping({"/nosotros/gerente", "/nosotros/gerente/trayectoria"})
    public String nosotros(Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        return "navbar/nosotros";
    }

    @GetMapping({"/contacto/gerente", "/contacto/gerente/canales"})
    public String contacto(Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        return "navbar/contacto";
    }

    @GetMapping("/panel/gerente/analisis/asistente-ia")
    public String panelAsistenteIA(Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL);
        model.addAttribute("seccionActiva", "asistente-ia");
        model.addAttribute("esGerenteSupremo", esGerenteSupremo(auth));
        return "roles/gerente";
    }

    @GetMapping("/terminos-y-condiciones/gerente")
    public String terminosYCondiciones(Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        return "navbar/terminos";
    }

    @GetMapping("/politica-de-privacidad/gerente")
    public String politicaDePrivacidad(Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        return "navbar/privacidad";
    }

    // ---- Sidebar: panel del gerente ----

    // Ruta raíz del panel: redirige a la última sección guardada si existe en
    // cookie, o al resumen por defecto
    @GetMapping("/gerente")
    public String panel(
            @CookieValue(value = "ultimaSeccionGerente", required = false) String ultimaSeccion, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        if ("reportes".equals(ultimaSeccion)) {
            return "redirect:/panel/gerente/analisis/reportes";
        } else if ("ventas".equals(ultimaSeccion)) {
            return "redirect:/panel/gerente/analisis/ventas";
        } else if ("asistente-ia".equals(ultimaSeccion)) {
            return "redirect:/panel/gerente/analisis/asistente-ia";
        } else if ("usuarios".equals(ultimaSeccion) && esGerenteSupremo(auth)) {
            return "redirect:/panel/gerente/gestion/usuarios";
        }
        return "redirect:/panel/gerente/general/resumen";
    }

    @GetMapping("/panel/gerente/general/resumen")
    public String panelResumen(Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL);
        model.addAttribute("seccionActiva", "dashboard");
        model.addAttribute("esGerenteSupremo", esGerenteSupremo(auth));
        return "roles/gerente";
    }

    @GetMapping("/panel/gerente/analisis/ventas")
    public String panelVentas(Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL);
        model.addAttribute("seccionActiva", "ventas");
        model.addAttribute("esGerenteSupremo", esGerenteSupremo(auth));
        return "roles/gerente";
    }

    @GetMapping("/panel/gerente/analisis/reportes")
    public String panelReportes(Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL);
        model.addAttribute("seccionActiva", "reportes");
        model.addAttribute("esGerenteSupremo", esGerenteSupremo(auth));
        return "roles/gerente";
    }

    // Ruta exclusiva para el Gerente Supremo: Gestión de usuarios y asignación de
    // privilegios por tiempo
    @GetMapping("/panel/gerente/gestion/usuarios")
    public String panelUsuarios(Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL);
        if (!esGerenteSupremo(auth)) {
            return "redirect:/panel/gerente/general/resumen";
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
