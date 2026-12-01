package com.roomix.api.dto.response;

import lombok.*;

/**
 * Respuesta de POST /auth/google. Si la cuenta ya existe, trae la sesión.
 * Si es la primera vez, {@code roleRequired} es true y el navegador debe
 * preguntar «inquilino o propietario» y volver a enviar el mismo token con el rol.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class GoogleLoginResponseDto {

    private boolean roleRequired;

    /** Sesión de RoomiGo; null mientras falte elegir el rol. */
    private AuthResponseDto session;

    /** Nombre y foto de Google, para saludar en el paso de elegir rol. */
    private Profile profile;

    public record Profile(String email, String firstName, String lastName, String picture) {
    }
}
