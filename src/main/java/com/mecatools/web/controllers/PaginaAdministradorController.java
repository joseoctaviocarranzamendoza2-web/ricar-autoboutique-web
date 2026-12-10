package com.mecatools.web.controllers;

import com.mecatools.web.controllers.util.SesionValidator;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
// Clase de controlador para manejar las rutas y vistas del panel de administración.
public class PaginaAdministradorController {

    // Inyección de dependencia del validador de sesión para verificar la autenticidad y el rol del usuario.
    private final SesionValidator sesionValidator;
    private static final String ROL = "administrador";

    public PaginaAdministradorController(SesionValidator sesionValidator) {
        this.sesionValidator = sesionValidator;
    }

    // ---- Navbar: páginas públicas con contexto de sesión ----

    @GetMapping("/inicio/administrador")
    public String inicio(Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        return "navbar/inicio";
    }

    @GetMapping({"/servicios/administrador", "/servicios/administrador/catalogo"})
    public String servicios(Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        return "navbar/servicios";
    }

    @GetMapping({"/productos/administrador", "/productos/administrador/catalogo"})
    public String productos(Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        return "navbar/productos";
    }

    @GetMapping({"/nosotros/administrador", "/nosotros/administrador/trayectoria"})
    public String nosotros(Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        return "navbar/nosotros";
    }

    @GetMapping({"/contacto/administrador", "/contacto/administrador/canales"})
    public String contacto(Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        return "navbar/contacto";
    }

    @GetMapping("/terminos-y-condiciones/administrador")
    public String terminosYCondiciones(Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        return "navbar/terminos";
    }

    @GetMapping("/politica-de-privacidad/administrador")
    public String politicaDePrivacidad(Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        return "navbar/privacidad";
    }

    // ---- Sidebar: panel del administrador ----

    // Ruta raíz del panel: redirige a la última sección guardada si existe en cookie, o a citas por defecto
    @GetMapping("/administrador")
    public String panel(@CookieValue(value = "ultimaSeccionAdmin", required = false) String ultimaSeccion, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        if ("productos".equals(ultimaSeccion)) {
            return "redirect:/panel/administrador/catalogo/productos";
        } else if ("servicios".equals(ultimaSeccion)) {
            return "redirect:/panel/administrador/catalogo/servicios";
        } else if ("categorias".equals(ultimaSeccion)) {
            return "redirect:/panel/administrador/catalogo/categorias";
        } else if ("clientes".equals(ultimaSeccion)) {
            return "redirect:/panel/administrador/gestion/clientes";
        } else if ("mensajes".equals(ultimaSeccion)) {
            return "redirect:/panel/administrador/gestion/mensajes";
        }
        return "redirect:/panel/administrador/reservas/citas";
    }

    @GetMapping("/panel/administrador/reservas/citas")
    public String panelCitas(Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL);
        model.addAttribute("seccionActiva", "citas");
        return "roles/administrador";
    }

    @GetMapping("/panel/administrador/catalogo/productos")
    public String panelProductos(Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL);
        model.addAttribute("seccionActiva", "productos");
        return "roles/administrador";
    }

    @GetMapping("/panel/administrador/catalogo/servicios")
    public String panelServicios(Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL);
        model.addAttribute("seccionActiva", "servicios");
        return "roles/administrador";
    }

    @GetMapping("/panel/administrador/catalogo/categorias")
    public String panelCategorias(Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL);
        model.addAttribute("seccionActiva", "categorias");
        return "roles/administrador";
    }

    @GetMapping("/panel/administrador/gestion/clientes")
    public String panelClientes(Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL);
        model.addAttribute("seccionActiva", "clientes");
        return "roles/administrador";
    }

    @GetMapping("/panel/administrador/gestion/mensajes")
    public String panelMensajes(Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL);
        model.addAttribute("seccionActiva", "mensajes");
        return "roles/administrador";
    }

}
