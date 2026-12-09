// Paquete que agrupa las interfaces de acceso a datos (repositorios)
package com.mecatools.web.repositories;

// Importa la entidad Servicio usada por este repositorio y la interfaz base de Spring Data JPA para operaciones CRUD
import com.mecatools.web.models.Servicio;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.util.List;

// Repositorio Spring Data para la entidad Servicio
public interface ServicioRepository extends JpaRepository<Servicio, Long> {

    // Obtiene los servicios según su estado activo o inactivo
    List<Servicio> findByEstado(String estado);

    // Obtiene los servicios activos ordenados por mayor cantidad de citas no canceladas
    @Query(value = """
            SELECT s.*
            FROM servicio s
            LEFT JOIN (
                SELECT c.id_servicio, COUNT(*) AS total_usos
                FROM cita c
                WHERE c.estado IS NULL OR c.estado <> 'Cancelada'
                GROUP BY c.id_servicio
            ) usos ON usos.id_servicio = s.id
            WHERE (s.estado IS NULL OR s.estado = 'Activo')
              AND LOWER(s.nombre) NOT LIKE '%personalizad%'
            ORDER BY COALESCE(usos.total_usos, 0) DESC, LOWER(s.nombre) ASC
            """, nativeQuery = true)
    List<Servicio> findTopUsedActive(Pageable pageable);

}
