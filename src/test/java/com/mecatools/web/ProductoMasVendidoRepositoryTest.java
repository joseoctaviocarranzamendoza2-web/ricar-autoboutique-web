package com.mecatools.web;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.transaction.annotation.Transactional;

import com.mecatools.web.models.Categoria;
import com.mecatools.web.models.Compra;
import com.mecatools.web.models.DetalleCompra;
import com.mecatools.web.models.Producto;
import com.mecatools.web.models.Usuario;
import com.mecatools.web.repositories.CategoriaRepository;
import com.mecatools.web.repositories.CompraRepository;
import com.mecatools.web.repositories.ProductoRepository;
import com.mecatools.web.repositories.UsuarioRepository;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:producto-mas-vendido;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop"
})
@Transactional
class ProductoMasVendidoRepositoryTest {

    @Autowired
    private ProductoRepository productoRepository;

    @Autowired
    private CategoriaRepository categoriaRepository;

    @Autowired
    private CompraRepository compraRepository;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Test
    void returnsTheEightBestSellingActiveProductsInSalesOrder() {
        String suffix = UUID.randomUUID().toString();
        Categoria categoria = new Categoria();
        categoria.setNombre("Ranking " + suffix.substring(0, 8));
        categoria.setTipo("PRODUCTO");
        categoria = categoriaRepository.saveAndFlush(categoria);

        Usuario usuario = new Usuario();
        usuario.setNombres("Usuario");
        usuario.setApellidos("Prueba");
        usuario.setEmail("ranking-" + suffix + "@example.test");
        usuario.setPassword("hash");
        usuario.setTelefono("912345678");
        usuario.setCiudad("Trujillo");
        usuario = usuarioRepository.saveAndFlush(usuario);

        List<Long> activeProductIds = new ArrayList<>();
        for (int index = 0; index < 9; index++) {
            Producto producto = crearProducto("Producto ranking " + index, "Activo", categoria);
            activeProductIds.add(producto.getId());
            registrarVenta(usuario, producto, 900 - index);
        }

        Producto inactivo = crearProducto("Producto inactivo", "Inactivo", categoria);
        registrarVenta(usuario, inactivo, 10_000);

        List<Producto> masVendidos = productoRepository.findTopSellingActive(PageRequest.of(0, 8));

        assertEquals(8, masVendidos.size());
        assertEquals(activeProductIds.subList(0, 8),
                masVendidos.stream().map(Producto::getId).toList());
        assertFalse(masVendidos.stream().anyMatch(producto -> producto.getId().equals(inactivo.getId())));
    }

    private Producto crearProducto(String nombre, String estado, Categoria categoria) {
        Producto producto = new Producto();
        producto.setNombre(nombre);
        producto.setPrecio(10.0);
        producto.setStock(100);
        producto.setEstado(estado);
        producto.setCategoria(categoria);
        return productoRepository.saveAndFlush(producto);
    }

    private void registrarVenta(Usuario usuario, Producto producto, int cantidad) {
        Compra compra = new Compra();
        compra.setFecha("2026-12-06 12:00");
        compra.setTotal(producto.getPrecio() * cantidad);
        compra.setEstado("Por entregar");
        compra.setUsuario(usuario);

        DetalleCompra detalle = new DetalleCompra();
        detalle.setCompra(compra);
        detalle.setProducto(producto);
        detalle.setCantidad(cantidad);
        detalle.setPrecioUnitario(producto.getPrecio());
        compra.setDetalles(new ArrayList<>(List.of(detalle)));

        compraRepository.saveAndFlush(compra);
    }
}
