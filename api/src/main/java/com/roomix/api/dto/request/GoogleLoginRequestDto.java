package com.roomix.api.dto.request;

import com.roomix.api.entity.enums.UserRole;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;

/**
 * ID token («credential») que Google Identity Services entrega al navegador.
 * El rol solo se envía la primera vez, cuando la cuenta aún no existe.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class GoogleLoginRequestDto {

    @NotBlank(message = "Falta el token de Google.")
    @Size(max = 4096, message = "El token de Google no es válido.")
    private String credential;

    private UserRole role;
}
