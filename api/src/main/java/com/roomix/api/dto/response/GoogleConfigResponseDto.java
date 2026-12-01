package com.roomix.api.dto.response;

/** Si el acceso con Google está activo y con qué Client ID debe iniciarse el botón. */
public record GoogleConfigResponseDto(boolean enabled, String clientId) {
}
