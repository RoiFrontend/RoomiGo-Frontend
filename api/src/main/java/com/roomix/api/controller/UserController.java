package com.roomix.api.controller;

import com.roomix.api.dto.common.ApiResponseDto;
import com.roomix.api.dto.request.ChangePasswordRequestDto;
import com.roomix.api.dto.request.ChangeRoleRequestDto;
import com.roomix.api.dto.request.UpdateProfileRequestDto;
import com.roomix.api.dto.response.AuthResponseDto;
import com.roomix.api.dto.response.UserResponseDto;
import com.roomix.api.security.SessionCookie;
import com.roomix.api.service.AccountService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/users/me")
@RequiredArgsConstructor
@Tag(name = "Mi cuenta", description = "Perfil y contraseña del usuario autenticado")
public class UserController {

    private final AccountService accountService;
    private final SessionCookie sessionCookie;

    @GetMapping
    @Operation(summary = "Ver mi perfil")
    public ResponseEntity<ApiResponseDto<UserResponseDto>> getProfile(Authentication authentication) {
        return ResponseEntity.ok(ApiResponseDto.success("Perfil",
                accountService.getProfile(authentication.getName())));
    }

    @PutMapping
    @Operation(summary = "Actualizar mi perfil",
            description = "Nombre, apellido, teléfono y foto. Cambiar el teléfono exige currentPassword.")
    public ResponseEntity<ApiResponseDto<UserResponseDto>> updateProfile(
            @Valid @RequestBody UpdateProfileRequestDto request, Authentication authentication) {
        return ResponseEntity.ok(ApiResponseDto.success("Perfil actualizado",
                accountService.updateProfile(authentication.getName(), request)));
    }

    @PutMapping("/role")
    @Operation(summary = "Cambiar entre inquilino y propietario",
            description = "Solo ROLE_TENANT o ROLE_OWNER; no aplica a administradores. El token actual sigue valiendo.")
    public ResponseEntity<ApiResponseDto<UserResponseDto>> changeRole(
            @Valid @RequestBody ChangeRoleRequestDto request, Authentication authentication) {
        return ResponseEntity.ok(ApiResponseDto.success("Modo de uso actualizado",
                accountService.changeRole(authentication.getName(), request.getRole())));
    }

    @PutMapping("/password")
    @Operation(summary = "Cambiar mi contraseña",
            description = "Exige la contraseña actual. Devuelve un token nuevo; las demás sesiones se cierran.")
    public ResponseEntity<ApiResponseDto<AuthResponseDto>> changePassword(
            @Valid @RequestBody ChangePasswordRequestDto request, Authentication authentication) {
        AuthResponseDto session = accountService.changePassword(authentication.getName(), request);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, sessionCookie.issue(session.getAccessToken()))
                .body(ApiResponseDto.success("Contraseña actualizada", session));
    }
}
