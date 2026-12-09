package com.mecatools.web.repositories;

import com.mecatools.web.models.IAConversacion;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface IAConversacionRepository extends JpaRepository<IAConversacion, Long> {
    List<IAConversacion> findTop30ByUsuario_IdOrderByActualizadoEnDesc(Long usuarioId);
    Optional<IAConversacion> findByIdAndUsuario_Id(Long id, Long usuarioId);
}
