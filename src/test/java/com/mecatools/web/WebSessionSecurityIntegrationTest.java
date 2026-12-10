package com.mecatools.web;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.net.CookieManager;
import java.net.CookiePolicy;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.security.crypto.password.PasswordEncoder;

import com.mecatools.web.models.Rol;
import com.mecatools.web.models.Usuario;
import com.mecatools.web.repositories.RolRepository;
import com.mecatools.web.repositories.UsuarioRepository;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:web-session-security;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "app.jwt.secret=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY="
})
class WebSessionSecurityIntegrationTest {

    private static final String PASSWORD = "PruebaSegura123!";

    @LocalServerPort
    private int port;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private RolRepository rolRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private Usuario gerente;

    @BeforeEach
    void crearGerente() {
        gerente = new Usuario();
        gerente.setNombres("Usuario");
        gerente.setApellidos("Prueba");
        gerente.setEmail("gerente-" + UUID.randomUUID() + "@example.test");
        gerente.setPassword(passwordEncoder.encode(PASSWORD));
        gerente.setTelefono("912345678");
        gerente.setCiudad("Trujillo");
        gerente.setRol("gerente");
        gerente.getRoles().add(rol("cliente"));
        gerente.getRoles().add(rol("administrador"));
        gerente.getRoles().add(rol("gerente"));
        gerente = usuarioRepository.saveAndFlush(gerente);
    }

    @Test
    void loginPersistsSessionAcrossRoleRoutesAndInvalidUserIdReturns403() throws Exception {
        HttpClient client = clienteConCookies();
        HttpResponse<String> login = iniciarSesion(client);

        assertEquals(200, login.statusCode());
        assertTrue(login.headers().firstValue("Set-Cookie").orElse("").contains("JSESSIONID"));

        List<String> routes = List.of(
                "/cliente",
                "/administrador",
                "/gerente");
        for (String route : routes) {
            HttpResponse<String> response = get(client, route);
            assertEquals(302, response.statusCode(), route);
            String activeRole = route.split("/")[1];
            String defaultSection = switch (activeRole) {
                case "cliente" -> "perfil";
                case "administrador" -> "reservas/citas";
                default -> "general/resumen";
            };
            assertTrue(response.headers().firstValue("Location").orElse("")
                    .endsWith("/panel/" + activeRole + "/" + defaultSection), route);
        }

        Usuario soloCliente = crearUsuario("cliente", List.of("cliente"));
        HttpClient clientSoloCliente = clienteConCookies();
        assertEquals(200, iniciarSesion(clientSoloCliente, soloCliente).statusCode());
        HttpResponse<String> forbidden = get(clientSoloCliente, "/gerente");
        assertEquals(403, forbidden.statusCode());
        assertTrue(forbidden.body().contains("\"status\":403"));
        assertTrue(forbidden.body().contains("\"error\":\"Forbidden\""));
    }

    @Test
    void protectedRouteWithoutSessionReturns401Json() throws Exception {
        HttpResponse<String> response = get(clienteConCookies(), "/cliente");

        assertEquals(401, response.statusCode());
        assertTrue(response.body().contains("\"status\":401"));
        assertTrue(response.body().contains("\"error\":\"Unauthorized\""));
    }

    @Test
    void carouselSectionRoutesRenderForPublicAndAuthenticatedRoleViews() throws Exception {
        List<String> rutasPublicas = List.of(
                "/servicios/catalogo",
                "/productos/catalogo",
                "/nosotros/trayectoria",
                "/contacto/canales");
        HttpClient visitante = HttpClient.newHttpClient();
        for (String ruta : rutasPublicas) {
            assertEquals(200, get(visitante, ruta).statusCode(), ruta);
        }

        HttpClient usuarioAutenticado = clienteConCookies();
        assertEquals(200, iniciarSesion(usuarioAutenticado).statusCode());
        List<String> roles = List.of("cliente", "administrador", "gerente");
        List<String> rutasSeccion = List.of(
                "/servicios/%s/catalogo",
                "/productos/%s/catalogo",
                "/nosotros/%s/trayectoria",
                "/contacto/%s/canales");
        for (String rol : roles) {
            for (String ruta : rutasSeccion) {
                String rutaConContexto = ruta.formatted(rol);
                assertEquals(200, get(usuarioAutenticado, rutaConContexto).statusCode(), rutaConContexto);
            }
        }
    }

    @Test
    void bestSellingProductsEndpointIsPublic() throws Exception {
        HttpResponse<String> response = get(HttpClient.newHttpClient(), "/api/productos/mas-vendidos");

        assertEquals(200, response.statusCode());
        assertTrue(response.body().startsWith("["));
    }

    @Test
    void clientSessionSurvivesRepeatedProfileNavigationAndManagerRouteReturns403() throws Exception {
        Usuario cliente = crearUsuario("cliente", List.of("cliente"));
        HttpClient client = clienteConCookies();
        HttpResponse<String> login = iniciarSesion(client, cliente);

        assertEquals(200, login.statusCode());
        for (int i = 0; i < 5; i++) {
            HttpResponse<String> response = get(client, "/cliente");
            assertEquals(302, response.statusCode());
            assertTrue(response.headers().firstValue("Location").orElse("")
                    .endsWith("/panel/cliente/perfil"));
        }

        HttpResponse<String> forbidden = get(client, "/gerente");
        assertEquals(403, forbidden.statusCode());
        assertTrue(forbidden.body().contains("\"status\":403"));
    }

    @Test
    void jwtCookieAuthenticatesWebRoutesEvenWithoutHttpSession() throws Exception {
        HttpClient client = clienteConCookies();
        HttpResponse<String> login = iniciarSesion(client);
        assertEquals(200, login.statusCode());

        // Extraer token del JSON de login
        String body = login.body();
        int tokenStart = body.indexOf("\"token\":\"") + 9;
        int tokenEnd = body.indexOf("\"", tokenStart);
        String token = body.substring(tokenStart, tokenEnd);

        // Cliente nuevo SIN JSESSIONID (simula sesión de servidor reiniciada o expirada)
        HttpClient clientSinSesion = HttpClient.newHttpClient();
        HttpRequest reqGerente = HttpRequest.newBuilder(uri("/gerente"))
                .header("Cookie", "access_token=" + token)
                .GET()
                .build();
        HttpResponse<String> respGerente = clientSinSesion.send(reqGerente, HttpResponse.BodyHandlers.ofString());
        assertEquals(302, respGerente.statusCode());
        assertTrue(respGerente.headers().firstValue("Location").orElse("").contains("/panel/gerente/"));

        HttpRequest reqAdmin = HttpRequest.newBuilder(uri("/administrador"))
                .header("Cookie", "access_token=" + token)
                .GET()
                .build();
        HttpResponse<String> respAdmin = clientSinSesion.send(reqAdmin, HttpResponse.BodyHandlers.ofString());
        assertEquals(302, respAdmin.statusCode());
        assertTrue(respAdmin.headers().firstValue("Location").orElse("").contains("/panel/administrador/"));

        HttpRequest reqCliente = HttpRequest.newBuilder(uri("/cliente"))
                .header("Cookie", "access_token=" + token)
                .GET()
                .build();
        HttpResponse<String> respCliente = clientSinSesion.send(reqCliente, HttpResponse.BodyHandlers.ofString());
        assertEquals(302, respCliente.statusCode());
        assertTrue(respCliente.headers().firstValue("Location").orElse("").contains("/panel/cliente/"));
    }

    @Test
    void browserHtmlRequestWithoutAuthRedirectsToLoginInsteadOfRawJson() throws Exception {
        HttpClient client = HttpClient.newHttpClient();
        HttpRequest req = HttpRequest.newBuilder(uri("/cliente"))
                .header("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
                .GET()
                .build();
        HttpResponse<String> resp = client.send(req, HttpResponse.BodyHandlers.ofString());
        assertEquals(302, resp.statusCode());
        assertTrue(resp.headers().firstValue("Location").orElse("").contains("/inicio/login"));
    }

    @Test
    void rootPathRedirectsToInicioLocallyAndBehindHttpsProxy() throws Exception {
        HttpClient client = HttpClient.newHttpClient();

        HttpResponse<String> rootResp = get(client, "/");
        assertEquals(302, rootResp.statusCode());
        String localLocation = rootResp.headers().firstValue("Location").orElse("");
        assertTrue(localLocation.endsWith("/inicio"), "Location local inesperado: " + localLocation);

        HttpRequest proxyReq = HttpRequest.newBuilder(uri("/"))
                .header("X-Forwarded-Proto", "https")
                .header("X-Forwarded-Host", "ricar-autoboutique.onrender.com")
                .GET()
                .build();
        HttpResponse<String> proxyResp = client.send(proxyReq, HttpResponse.BodyHandlers.ofString());
        assertTrue(proxyResp.statusCode() == 302 || proxyResp.statusCode() == 303,
                "Status proxy inesperado: " + proxyResp.statusCode());
        String proxyLocation = proxyResp.headers().firstValue("Location").orElse("");
        assertTrue(
                proxyLocation.equals("/inicio") || proxyLocation.equals("https://ricar-autoboutique.onrender.com/inicio"),
                "Location proxy inesperado: " + proxyLocation);

        HttpClient clientRedirects = HttpClient.newBuilder()
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();
        HttpResponse<String> followedResp = get(clientRedirects, "/");
        assertEquals(200, followedResp.statusCode());
        assertEquals("/inicio", followedResp.uri().getPath());
    }

    @Test
    void terminosYCondicionesPageSupportsPublicAndAuthenticatedRoleRoutes() throws Exception {
        HttpClient visitante = HttpClient.newHttpClient();

        HttpResponse<String> terminosResp = get(visitante, "/terminos-y-condiciones");
        assertEquals(200, terminosResp.statusCode());
        assertTrue(terminosResp.body().contains("RICAR AUTOBOUTIQUE S.A.C."));
        assertTrue(terminosResp.body().contains("20479577618"));

        HttpResponse<String> inicioResp = get(visitante, "/inicio");
        assertEquals(200, inicioResp.statusCode());
        assertTrue(inicioResp.body().contains("href=\"/terminos-y-condiciones\""));

        HttpResponse<String> unauthRoleResp = get(visitante, "/terminos-y-condiciones/gerente");
        assertEquals(401, unauthRoleResp.statusCode());

        HttpClient autenticado = clienteConCookies();
        assertEquals(200, iniciarSesion(autenticado).statusCode());
        for (String rol : List.of("cliente", "administrador", "gerente")) {
            HttpResponse<String> roleResp = get(autenticado, "/terminos-y-condiciones/" + rol);
            assertEquals(200, roleResp.statusCode(), rol);
            assertTrue(roleResp.body().contains("RICAR AUTOBOUTIQUE S.A.C."), rol);
        }

        Usuario soloCliente = crearUsuario("cliente", List.of("cliente"));
        HttpClient clienteSinRolGerente = clienteConCookies();
        assertEquals(200, iniciarSesion(clienteSinRolGerente, soloCliente).statusCode());
        HttpResponse<String> forbidden = get(clienteSinRolGerente, "/terminos-y-condiciones/gerente");
        assertEquals(403, forbidden.statusCode());
    }

    @Test
    void politicaDePrivacidadPageSupportsPublicAndAuthenticatedRoleRoutes() throws Exception {
        HttpClient visitante = HttpClient.newHttpClient();

        HttpResponse<String> privResp = get(visitante, "/politica-de-privacidad");
        assertEquals(200, privResp.statusCode());
        assertTrue(privResp.body().contains("RICAR AUTOBOUTIQUE S.A.C."));
        assertTrue(privResp.body().contains("20479577618"));

        HttpResponse<String> inicioResp = get(visitante, "/inicio");
        assertEquals(200, inicioResp.statusCode());
        assertTrue(inicioResp.body().contains("href=\"/politica-de-privacidad\""));

        HttpResponse<String> unauthRoleResp = get(visitante, "/politica-de-privacidad/gerente");
        assertEquals(401, unauthRoleResp.statusCode());

        HttpClient autenticado = clienteConCookies();
        assertEquals(200, iniciarSesion(autenticado).statusCode());
        for (String rol : List.of("cliente", "administrador", "gerente")) {
            HttpResponse<String> roleResp = get(autenticado, "/politica-de-privacidad/" + rol);
            assertEquals(200, roleResp.statusCode(), rol);
            assertTrue(roleResp.body().contains("RICAR AUTOBOUTIQUE S.A.C."), rol);
        }

        Usuario soloCliente = crearUsuario("cliente", List.of("cliente"));
        HttpClient clienteSinRolGerente = clienteConCookies();
        assertEquals(200, iniciarSesion(clienteSinRolGerente, soloCliente).statusCode());
        HttpResponse<String> forbidden = get(clienteSinRolGerente, "/politica-de-privacidad/gerente");
        assertEquals(403, forbidden.statusCode());
    }

    @Test
    void loginIdentityEndpointsArePublicAcrossViews() throws Exception {
        HttpClient visitante = HttpClient.newHttpClient();
        for (String ruta : List.of(
                "/inicio/login/identity",
                "/servicios/login/identity",
                "/productos/login/identity",
                "/nosotros/login/identity",
                "/contacto/login/identity",
                "/terminos-y-condiciones/login/identity",
                "/politica-de-privacidad/login/identity")) {
            HttpResponse<String> resp = get(visitante, ruta);
            assertEquals(200, resp.statusCode(), ruta);
        }
    }

    @Test
    void gerenteSupremo2FALocksAfterFiveFailedPinAttemptsAndBlocksLoginForTwoHours() throws Exception {
        Usuario supremo = usuarioRepository.findByEmailIgnoreCase("cmjose21@gmail.com").orElseThrow();
        supremo.setPassword(passwordEncoder.encode(PASSWORD));
        usuarioRepository.saveAndFlush(supremo);

        HttpClient client = clienteConCookies();
        String step1Form = "email=" + URLEncoder.encode("cmjose21@gmail.com", StandardCharsets.UTF_8)
                + "&password=" + URLEncoder.encode(PASSWORD, StandardCharsets.UTF_8);

        HttpResponse<String> step1Resp = client.send(
                HttpRequest.newBuilder(uri("/login"))
                        .header("Content-Type", "application/x-www-form-urlencoded")
                        .POST(HttpRequest.BodyPublishers.ofString(step1Form))
                        .build(),
                HttpResponse.BodyHandlers.ofString());
        assertEquals(200, step1Resp.statusCode());
        assertTrue(step1Resp.body().contains("\"requiere2FA\":true"));

        // Sin completar 2FA no debe otorgar acceso a rutas protegidas
        assertEquals(401, get(client, "/gerente").statusCode());

        for (int i = 1; i <= 4; i++) {
            HttpResponse<String> failResp = client.send(
                    HttpRequest.newBuilder(uri("/login"))
                            .header("Content-Type", "application/x-www-form-urlencoded")
                            .POST(HttpRequest.BodyPublishers.ofString(step1Form + "&pin=00000000"))
                            .build(),
                    HttpResponse.BodyHandlers.ofString());
            assertEquals(401, failResp.statusCode());
            assertTrue(failResp.body().contains("PIN de verificaci\\u00f3n incorrecto. Acceso denegado.")
                    || failResp.body().contains("PIN de verificación incorrecto. Acceso denegado."));
            assertTrue(failResp.body().contains("\"intentosFallidos\":" + i));
        }

        // 5to intento fallido activa bloqueo 423 por 2 horas
        HttpResponse<String> fifthResp = client.send(
                HttpRequest.newBuilder(uri("/login"))
                        .header("Content-Type", "application/x-www-form-urlencoded")
                        .POST(HttpRequest.BodyPublishers.ofString(step1Form + "&pin=00000000"))
                        .build(),
                HttpResponse.BodyHandlers.ofString());
        assertEquals(423, fifthResp.statusCode());
        assertTrue(fifthResp.body().contains("\"bloqueadoTemporalmente\":true"));

        // Incluso enviando el PIN correcto durante el bloqueo, debe permanecer bloqueado (423)
        HttpResponse<String> blockedValidPin = client.send(
                HttpRequest.newBuilder(uri("/login"))
                        .header("Content-Type", "application/x-www-form-urlencoded")
                        .POST(HttpRequest.BodyPublishers.ofString(step1Form + "&pin=21112005"))
                        .build(),
                HttpResponse.BodyHandlers.ofString());
        assertEquals(423, blockedValidPin.statusCode());
        assertTrue(blockedValidPin.body().contains("\"bloqueadoTemporalmente\":true"));
    }

    @Test
    void selfApiEndpointsResolveAuthenticatedUserWithoutIdInUrl() throws Exception {
        HttpClient visitante = HttpClient.newHttpClient();
        for (String endpoint : List.of(
                "/api/usuarios/perfil",
                "/api/comentarios/mio",
                "/api/mensajes/mios",
                "/api/compras/mias",
                "/api/citas/mias")) {
            assertEquals(401, get(visitante, endpoint).statusCode(), endpoint);
        }

        Usuario cliente = crearUsuario("cliente", List.of("cliente"));
        HttpClient client = clienteConCookies();
        HttpResponse<String> login = iniciarSesion(client, cliente);
        assertEquals(200, login.statusCode());

        String body = login.body();
        int tokenStart = body.indexOf("\"token\":\"") + 9;
        int tokenEnd = body.indexOf("\"", tokenStart);
        String token = body.substring(tokenStart, tokenEnd);

        HttpRequest perfilReq = HttpRequest.newBuilder(uri("/api/usuarios/perfil"))
                .header("Authorization", "Bearer " + token)
                .GET()
                .build();
        HttpResponse<String> perfilResp = visitante.send(perfilReq, HttpResponse.BodyHandlers.ofString());
        assertEquals(200, perfilResp.statusCode());
        assertTrue(perfilResp.body().contains(cliente.getEmail()));

        for (String listEndpoint : List.of("/api/mensajes/mios", "/api/compras/mias", "/api/citas/mias")) {
            HttpRequest req = HttpRequest.newBuilder(uri(listEndpoint))
                    .header("Authorization", "Bearer " + token)
                    .GET()
                    .build();
            assertEquals(200, visitante.send(req, HttpResponse.BodyHandlers.ofString()).statusCode(), listEndpoint);
        }

        HttpRequest comentarioReq = HttpRequest.newBuilder(uri("/api/comentarios/mio"))
                .header("Authorization", "Bearer " + token)
                .GET()
                .build();
        assertEquals(404, visitante.send(comentarioReq, HttpResponse.BodyHandlers.ofString()).statusCode());
    }

    private Usuario crearUsuario(String rolPrincipal, List<String> roles) {
        Usuario usuario = new Usuario();
        usuario.setNombres("Usuario");
        usuario.setApellidos("Prueba");
        usuario.setEmail(rolPrincipal + "-" + UUID.randomUUID() + "@example.test");
        usuario.setPassword(passwordEncoder.encode(PASSWORD));
        usuario.setTelefono("912345678");
        usuario.setCiudad("Trujillo");
        usuario.setRol(rolPrincipal);
        roles.stream().map(this::rol).forEach(usuario.getRoles()::add);
        return usuarioRepository.saveAndFlush(usuario);
    }

    private Rol rol(String nombre) {
        return rolRepository.findByNombreIgnoreCase(nombre).orElseThrow();
    }

    private HttpClient clienteConCookies() {
        return HttpClient.newBuilder()
                .cookieHandler(new CookieManager(null, CookiePolicy.ACCEPT_ALL))
                .build();
    }

    private HttpResponse<String> iniciarSesion(HttpClient client) throws Exception {
        return iniciarSesion(client, gerente);
    }

    private HttpResponse<String> iniciarSesion(HttpClient client, Usuario usuario) throws Exception {
        String form = "email=" + URLEncoder.encode(usuario.getEmail(), StandardCharsets.UTF_8)
                + "&password=" + URLEncoder.encode(PASSWORD, StandardCharsets.UTF_8);
        HttpRequest request = HttpRequest.newBuilder(uri("/login"))
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(form))
                .build();
        return client.send(request, HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> get(HttpClient client, String path) throws Exception {
        return client.send(HttpRequest.newBuilder(uri(path)).GET().build(), HttpResponse.BodyHandlers.ofString());
    }

    private URI uri(String path) {
        return URI.create("http://localhost:" + port + path);
    }
}
