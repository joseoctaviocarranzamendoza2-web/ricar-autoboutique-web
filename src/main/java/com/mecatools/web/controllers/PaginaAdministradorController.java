package com.mecatools.web.controllers;

import com.mecatools.web.controllers.util.SesionValidator;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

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

    @GetMapping("/inicio/administrador/{id}")
    public String inicio(@PathVariable Long id, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        return "navbar/inicio";
    }

    @GetMapping({"/servicios/administrador/{id}", "/servicios/administrador/{id}/catalogo"})
    public String servicios(@PathVariable Long id, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        return "navbar/servicios";
    }

    @GetMapping({"/productos/administrador/{id}", "/productos/administrador/{id}/catalogo"})
    public String productos(@PathVariable Long id, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        return "navbar/productos";
    }

    @GetMapping({"/nosotros/administrador/{id}", "/nosotros/administrador/{id}/trayectoria"})
    public String nosotros(@PathVariable Long id, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        return "navbar/nosotros";
    }

    @GetMapping({"/contacto/administrador/{id}", "/contacto/administrador/{id}/canales"})
    public String contacto(@PathVariable Long id, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        return "navbar/contacto";
    }

    @GetMapping("/terminos-y-condiciones/administrador/{id}")
    public String terminosYCondiciones(@PathVariable Long id, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        return "navbar/terminos";
    }

    @GetMapping("/politica-de-privacidad/administrador/{id}")
    public String politicaDePrivacidad(@PathVariable Long id, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        return "navbar/privacidad";
    }

    // ---- Sidebar: panel del administrador ----

    // Ruta raíz del panel: redirige a la última sección guardada si existe en cookie, o a citas por defecto
    @GetMapping("/administrador/{id}")
    public String panel(@PathVariable Long id, @CookieValue(value = "ultimaSeccionAdmin", required = false) String ultimaSeccion, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        if ("productos".equals(ultimaSeccion)) {
            return "redirect:/panel/administrador/" + id + "/catalogo/productos";
        } else if ("servicios".equals(ultimaSeccion)) {
            return "redirect:/panel/administrador/" + id + "/catalogo/servicios";
        } else if ("categorias".equals(ultimaSeccion)) {
            return "redirect:/panel/administrador/" + id + "/catalogo/categorias";
        } else if ("clientes".equals(ultimaSeccion)) {
            return "redirect:/panel/administrador/" + id + "/gestion/clientes";
        } else if ("mensajes".equals(ultimaSeccion)) {
            return "redirect:/panel/administrador/" + id + "/gestion/mensajes";
        }
        return "redirect:/panel/administrador/" + id + "/reservas/citas";
    }

    @GetMapping("/panel/administrador/{id}/reservas/citas")
    public String panelCitas(@PathVariable Long id, Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL, id);
        model.addAttribute("seccionActiva", "citas");
        return "roles/administrador";
    }

    @GetMapping("/panel/administrador/{id}/catalogo/productos")
    public String panelProductos(@PathVariable Long id, Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL, id);
        model.addAttribute("seccionActiva", "productos");
        return "roles/administrador";
    }

    @GetMapping("/panel/administrador/{id}/catalogo/servicios")
    public String panelServicios(@PathVariable Long id, Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL, id);
        model.addAttribute("seccionActiva", "servicios");
        return "roles/administrador";
    }

    @GetMapping("/panel/administrador/{id}/catalogo/categorias")
    public String panelCategorias(@PathVariable Long id, Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL, id);
        model.addAttribute("seccionActiva", "categorias");
        return "roles/administrador";
    }

    @GetMapping("/panel/administrador/{id}/gestion/clientes")
    public String panelClientes(@PathVariable Long id, Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL, id);
        model.addAttribute("seccionActiva", "clientes");
        return "roles/administrador";
    }

    @GetMapping("/panel/administrador/{id}/gestion/mensajes")
    public String panelMensajes(@PathVariable Long id, Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL, id);
        model.addAttribute("seccionActiva", "mensajes");
        return "roles/administrador";
    }

}
