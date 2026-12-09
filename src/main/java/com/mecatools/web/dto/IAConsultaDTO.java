package com.mecatools.web.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record IAConsultaDTO(@NotBlank @Size(max = 400) String pregunta, Long conversacionId) {}
