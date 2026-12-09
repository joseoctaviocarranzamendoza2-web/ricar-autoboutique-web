package com.mecatools.web.controllers;

import com.mecatools.web.controllers.util.SesionValidator;
import com.mecatools.web.models.Usuario;
import com.mecatools.web.security.UsuarioDetails;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

@Controller
// Clase de controlador para manejar las rutas y vistas del panel del cliente.
public class PaginaClienteController {

    // Inyección de dependencia del validador de sesión para verificar la autenticidad y el rol del usuario.
    private final SesionValidator sesionValidator;
    private static final String ROL = "cliente";

    public PaginaClienteController(SesionValidator sesionValidator) {
        this.sesionValidator = sesionValidator;
    }

    // ---- Navbar 1: páginas públicas con contexto de sesión ----

    @GetMapping("/inicio/cliente/{id}")
    public String inicio(@PathVariable Long id, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        return "navbar/inicio";
    }

    @GetMapping({"/servicios/cliente/{id}", "/servicios/cliente/{id}/catalogo"})
    public String servicios(@PathVariable Long id, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        return "navbar/servicios";
    }

    @GetMapping({"/productos/cliente/{id}", "/productos/cliente/{id}/catalogo"})
    public String productos(@PathVariable Long id, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        return "navbar/productos";
    }

    @GetMapping({"/nosotros/cliente/{id}", "/nosotros/cliente/{id}/trayectoria"})
    public String nosotros(@PathVariable Long id, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        return "navbar/nosotros";
    }

    @GetMapping({"/contacto/cliente/{id}", "/contacto/cliente/{id}/canales"})
    public String contacto(@PathVariable Long id, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        return "navbar/contacto";
    }

    @GetMapping("/terminos-y-condiciones/cliente/{id}")
    public String terminosYCondiciones(@PathVariable Long id, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        return "navbar/terminos";
    }

    @GetMapping("/politica-de-privacidad/cliente/{id}")
    public String politicaDePrivacidad(@PathVariable Long id, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        return "navbar/privacidad";
    }

    // ---- Navbar 2: panel del cliente con pestañas ----

    // Ruta raíz del panel: redirige a la pestaña de perfil por defecto
    @GetMapping("/cliente/{id}")
    public String panel(@PathVariable Long id, Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL, id);
        return "redirect:/panel/cliente/" + id + "/perfil";
    }

    @GetMapping("/panel/cliente/{id}/perfil")
    public String panelPerfil(@PathVariable Long id, Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL, id);
        model.addAttribute("tabActiva", "tab-perfil");
        cargarAtributosCliente(auth, model);
        return "roles/cliente";
    }

    @GetMapping("/panel/cliente/{id}/compras")
    public String panelCompras(@PathVariable Long id, Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL, id);
        model.addAttribute("tabActiva", "tab-compras");
        cargarAtributosCliente(auth, model);
        return "roles/cliente";
    }

    @GetMapping("/panel/cliente/{id}/servicios")
    public String panelServicios(@PathVariable Long id, Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL, id);
        model.addAttribute("tabActiva", "tab-servicios");
        cargarAtributosCliente(auth, model);
        return "roles/cliente";
    }

    @GetMapping("/panel/cliente/{id}/historial")
    public String panelHistorial(@PathVariable Long id, Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL, id);
        model.addAttribute("tabActiva", "tab-historial");
        cargarAtributosCliente(auth, model);
        return "roles/cliente";
    }

    @GetMapping("/panel/cliente/{id}/mensajes")
    public String panelMensajes(@PathVariable Long id, Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL, id);
        model.addAttribute("tabActiva", "tab-mensajes");
        cargarAtributosCliente(auth, model);
        return "roles/cliente";
    }

    private void cargarAtributosCliente(Authentication auth, Model model) {
        boolean puedeCambiarRol = false;
        if (auth != null && auth.getPrincipal() instanceof UsuarioDetails uDetails) {
            Usuario u = uDetails.getUsuario();
            puedeCambiarRol = u.tieneRol("administrador") || u.tieneRol("gerente") || u.getNombresRoles().size() > 1;
        }
        model.addAttribute("puedeCambiarRol", puedeCambiarRol);
    }

}
