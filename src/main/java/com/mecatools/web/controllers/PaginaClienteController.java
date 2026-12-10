package com.mecatools.web.controllers;

import com.mecatools.web.controllers.util.SesionValidator;
import com.mecatools.web.models.Usuario;
import com.mecatools.web.security.UsuarioDetails;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;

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

    @GetMapping("/inicio/cliente")
    public String inicio(Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        return "navbar/inicio";
    }

    @GetMapping({"/servicios/cliente", "/servicios/cliente/catalogo"})
    public String servicios(Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        return "navbar/servicios";
    }

    @GetMapping({"/productos/cliente", "/productos/cliente/catalogo"})
    public String productos(Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        return "navbar/productos";
    }

    @GetMapping({"/nosotros/cliente", "/nosotros/cliente/trayectoria"})
    public String nosotros(Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        return "navbar/nosotros";
    }

    @GetMapping({"/contacto/cliente", "/contacto/cliente/canales"})
    public String contacto(Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        return "navbar/contacto";
    }

    @GetMapping("/terminos-y-condiciones/cliente")
    public String terminosYCondiciones(Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        return "navbar/terminos";
    }

    @GetMapping("/politica-de-privacidad/cliente")
    public String politicaDePrivacidad(Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        return "navbar/privacidad";
    }

    // ---- Navbar 2: panel del cliente con pestañas ----

    // Ruta raíz del panel: redirige a la pestaña de perfil por defecto
    @GetMapping("/cliente")
    public String panel(Authentication auth) {
        sesionValidator.validarAcceso(auth, ROL);
        return "redirect:/panel/cliente/perfil";
    }

    @GetMapping("/panel/cliente/perfil")
    public String panelPerfil(Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL);
        model.addAttribute("tabActiva", "tab-perfil");
        cargarAtributosCliente(auth, model);
        return "roles/cliente";
    }

    @GetMapping("/panel/cliente/compras")
    public String panelCompras(Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL);
        model.addAttribute("tabActiva", "tab-compras");
        cargarAtributosCliente(auth, model);
        return "roles/cliente";
    }

    @GetMapping("/panel/cliente/servicios")
    public String panelServicios(Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL);
        model.addAttribute("tabActiva", "tab-servicios");
        cargarAtributosCliente(auth, model);
        return "roles/cliente";
    }

    @GetMapping("/panel/cliente/historial")
    public String panelHistorial(Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL);
        model.addAttribute("tabActiva", "tab-historial");
        cargarAtributosCliente(auth, model);
        return "roles/cliente";
    }

    @GetMapping("/panel/cliente/mensajes")
    public String panelMensajes(Authentication auth, Model model) {
        sesionValidator.validarAcceso(auth, ROL);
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
