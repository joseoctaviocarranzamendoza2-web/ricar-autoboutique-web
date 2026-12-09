package com.mecatools.web.controllers;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller

// Clase de controlador para manejar las rutas y vistas de las páginas públicas.
public class PaginaPublicaController {

    // Redirige la ruta raíz hacia /inicio para unificar la URL y resaltar el enlace activo tanto en local como en despliegue
    @GetMapping("/")
    public String index() {
        return "redirect:/inicio";
    }

    @GetMapping("/inicio")
    public String inicio() {
        return "navbar/inicio";
    }

    @GetMapping("/inicio/login")
    public String inicioLogin() {
        return "navbar/inicio";
    }

    @GetMapping("/inicio/login/identity")
    public String inicioLoginIdentity() {
        return "navbar/inicio";
    }

    @GetMapping("/inicio/register")
    public String inicioRegistro() {
        return "navbar/inicio";
    }

    @GetMapping({"/servicios", "/servicios/catalogo"})
    public String servicios() {
        return "navbar/servicios";
    }

    @GetMapping("/servicios/login")
    public String serviciosLogin() {
        return "navbar/servicios";
    }

    @GetMapping("/servicios/login/identity")
    public String serviciosLoginIdentity() {
        return "navbar/servicios";
    }

    @GetMapping("/servicios/register")
    public String serviciosRegistro() {
        return "navbar/servicios";
    }

    @GetMapping({"/productos", "/productos/catalogo"})
    public String productos() {
        return "navbar/productos";
    }

    @GetMapping("/productos/login")
    public String productosLogin() {
        return "navbar/productos";
    }

    @GetMapping("/productos/login/identity")
    public String productosLoginIdentity() {
        return "navbar/productos";
    }

    @GetMapping("/productos/register")
    public String productosRegistro() {
        return "navbar/productos";
    }

    @GetMapping({"/nosotros", "/nosotros/trayectoria"})
    public String nosotros() {
        return "navbar/nosotros";
    }

    @GetMapping("/nosotros/login")
    public String nosotrosLogin() {
        return "navbar/nosotros";
    }

    @GetMapping("/nosotros/login/identity")
    public String nosotrosLoginIdentity() {
        return "navbar/nosotros";
    }

    @GetMapping("/nosotros/register")
    public String nosotrosRegistro() {
        return "navbar/nosotros";
    }

    @GetMapping({"/contacto", "/contacto/canales"})
    public String contacto() {
        return "navbar/contacto";
    }

    @GetMapping("/contacto/login")
    public String contactoLogin() {
        return "navbar/contacto";
    }

    @GetMapping("/contacto/login/identity")
    public String contactoLoginIdentity() {
        return "navbar/contacto";
    }

    @GetMapping("/contacto/register")
    public String contactoRegistro() {
        return "navbar/contacto";
    }

    @GetMapping({"/terminos-y-condiciones", "/terminos-y-condiciones/login", "/terminos-y-condiciones/login/identity", "/terminos-y-condiciones/register"})
    public String terminosYCondiciones() {
        return "navbar/terminos";
    }

    @GetMapping({"/politica-de-privacidad", "/politica-de-privacidad/login", "/politica-de-privacidad/login/identity", "/politica-de-privacidad/register"})
    public String politicaDePrivacidad() {
        return "navbar/privacidad";
    }

}
