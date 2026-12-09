package com.mecatools.web;

import com.mecatools.web.dto.ServicioMasUsadoDTO;
import com.mecatools.web.models.CategoriaServicio;
import com.mecatools.web.models.Servicio;
import com.mecatools.web.repositories.CategoriaServicioRepository;
import com.mecatools.web.repositories.ServicioRepository;
import com.mecatools.web.services.ServicioService;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Pageable;

import java.lang.reflect.Proxy;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class ServicioMasUsadosServiceTest {

    @Test
    void listarMasUsadosActivosMapeaHastaCincoServiciosConCategoriaYHoras() {
        CategoriaServicio cat = new CategoriaServicio("Lubricación", "Servicios de lubricación");
        Servicio serv = new Servicio();
        serv.setId(7L);
        serv.setNombre("Cambio de Aceite");
        serv.setCategoriaServicio(cat);
        serv.setPrecioBase(45.0);
        serv.setDuracionHoras(2);
        serv.setDescripcion("Aceite sintético completo");
        serv.setImagen("/img/serv/aceite.webp");
        serv.setEstado("Activo");

        ServicioRepository servRepo = (ServicioRepository) Proxy.newProxyInstance(
                ServicioRepository.class.getClassLoader(),
                new Class<?>[]{ServicioRepository.class},
                (proxy, method, args) -> {
                    if ("findTopUsedActive".equals(method.getName())) {
                        Pageable p = (Pageable) args[0];
                        assertEquals(5, p.getPageSize());
                        return List.of(serv);
                    }
                    throw new UnsupportedOperationException(method.getName());
                });

        CategoriaServicioRepository catRepo = (CategoriaServicioRepository) Proxy.newProxyInstance(
                CategoriaServicioRepository.class.getClassLoader(),
                new Class<?>[]{CategoriaServicioRepository.class},
                (proxy, method, args) -> {
                    throw new UnsupportedOperationException(method.getName());
                });

        ServicioService service = new ServicioService(servRepo, catRepo);
        List<ServicioMasUsadoDTO> res = service.listarMasUsadosActivos();

        assertEquals(1, res.size());
        ServicioMasUsadoDTO dto = res.get(0);
        assertEquals(7L, dto.id());
        assertEquals("Cambio de Aceite", dto.nombre());
        assertEquals(45.0, dto.precioBase());
        assertEquals(2, dto.duracionHoras());
        assertEquals("Aceite sintético completo", dto.descripcion());
        assertEquals("/img/serv/aceite.webp", dto.imagen());
        assertEquals("Lubricación", dto.categoria());
    }
}
