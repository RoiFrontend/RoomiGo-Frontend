package com.roomix.api.controller;

import com.roomix.api.dto.common.ApiResponseDto;
import com.roomix.api.dto.request.LoginRequestDto;
import com.roomix.api.dto.request.RegisterRequestDto;
import com.roomix.api.dto.response.AuthResponseDto;
import com.roomix.api.dto.request.ForgotPasswordRequestDto;
import com.roomix.api.dto.request.ResetPasswordRequestDto;
import com.roomix.api.service.AccountService;
import com.roomix.api.security.SessionCookie;
import com.roomix.api.service.AuthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import com.roomix.api.dto.request.GoogleLoginRequestDto;
import com.roomix.api.dto.response.GoogleConfigResponseDto;
import com.roomix.api.dto.response.GoogleLoginResponseDto;
import com.roomix.api.service.GoogleAuthService;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
@Tag(name = "Autenticación", description = "Endpoints de Login y Registro de Usuarios")
public class AuthController {

    private final AuthService authService;
    private final AccountService accountService;
    private final GoogleAuthService googleAuthService;
    private final SessionCookie sessionCookie;

    @PostMapping("/register")
    @Operation(summary = "Registro de usuario", description = "Registra un nuevo Propietario o Inquilino en el sistema.")
    public ResponseEntity<ApiResponseDto<AuthResponseDto>> register(@Valid @RequestBody RegisterRequestDto request) {
        AuthResponseDto response = authService.register(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .header(HttpHeaders.SET_COOKIE, sessionCookie.issue(response.getAccessToken()))
                .body(ApiResponseDto.success("Usuario registrado exitosamente", response));
    }

    @PostMapping("/login")
    @Operation(summary = "Inicio de sesión", description = "Autentica un usuario y retorna un token JWT Bearer.")
    public ResponseEntity<ApiResponseDto<AuthResponseDto>> login(@Valid @RequestBody LoginRequestDto request) {
        AuthResponseDto response = authService.login(request);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, sessionCookie.issue(response.getAccessToken()))
                .body(ApiResponseDto.success("Inicio de sesión exitoso", response));
    }

    @PostMapping("/logout")
    @Operation(summary = "Cerrar sesión",
            description = "Borra la cookie de sesión del navegador. Un token Bearer copiado sigue valiendo hasta que vence.")
    public ResponseEntity<ApiResponseDto<Void>> logout() {
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, sessionCookie.clear())
                .body(ApiResponseDto.success("Sesión cerrada", null));
    }

    @PostMapping("/password/forgot")
    @Operation(summary = "Pedir código para restablecer la contraseña",
            description = "Envía un código de 6 dígitos (vence en 15 min). Responde igual exista o no la cuenta.")
    public ResponseEntity<ApiResponseDto<Void>> forgotPassword(@Valid @RequestBody ForgotPasswordRequestDto request) {
        accountService.requestPasswordReset(request);
        return ResponseEntity.ok(ApiResponseDto.success(
                "Si el correo está registrado, te enviamos un código de 6 dígitos. Vence en 15 minutos.", null));
    }

    @PostMapping("/password/reset")
    @Operation(summary = "Restablecer la contraseña con el código",
            description = "Máximo 5 intentos por código. Cierra las sesiones abiertas.")
    public ResponseEntity<ApiResponseDto<Void>> resetPassword(@Valid @RequestBody ResetPasswordRequestDto request) {
        accountService.resetPassword(request);
        return ResponseEntity.ok(ApiResponseDto.success(
                "Tu contraseña se actualizó. Ya puedes iniciar sesión.", null));
    }

    @GetMapping("/google/config")
    @Operation(summary = "Configuración del acceso con Google",
            description = "Indica si está activo y el Client ID con el que el navegador inicia Google Identity Services.")
    public ResponseEntity<ApiResponseDto<GoogleConfigResponseDto>> googleConfig() {
        return ResponseEntity.ok(ApiResponseDto.success("Configuración de Google", googleAuthService.config()));
    }

    @PostMapping("/google")
    @Operation(summary = "Iniciar sesión con Google",
            description = "Recibe el ID token de Google Identity Services, verifica firma, emisor, audiencia y correo verificado, "
                    + "y entrega el JWT de RoomiGo. Si la cuenta no existe y no se envía el rol, responde roleRequired=true.")
    public ResponseEntity<ApiResponseDto<GoogleLoginResponseDto>> google(@Valid @RequestBody GoogleLoginRequestDto request) {
        GoogleLoginResponseDto response = googleAuthService.login(request);
        String message = response.isRoleRequired() ? "Elige cómo usarás RoomiGo" : "Inicio de sesión con Google exitoso";
        ResponseEntity.BodyBuilder ok = ResponseEntity.ok();
        if (response.getSession() != null) {
            ok.header(HttpHeaders.SET_COOKIE, sessionCookie.issue(response.getSession().getAccessToken()));
        }
        return ok.body(ApiResponseDto.success(message, response));
    }
}