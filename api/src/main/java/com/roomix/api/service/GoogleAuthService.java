package com.roomix.api.service;

import com.roomix.api.dto.request.GoogleLoginRequestDto;
import com.roomix.api.dto.response.AuthResponseDto;
import com.roomix.api.dto.response.GoogleConfigResponseDto;
import com.roomix.api.dto.response.GoogleLoginResponseDto;
import com.roomix.api.entity.Role;
import com.roomix.api.entity.User;
import com.roomix.api.entity.enums.UserRole;
import com.roomix.api.entity.enums.UserStatus;
import com.roomix.api.exception.BadRequestException;
import com.roomix.api.exception.ResourceNotFoundException;
import com.roomix.api.exception.UnauthorizedException;
import com.roomix.api.mapper.UserMapper;
import com.roomix.api.repository.RoleRepository;
import com.roomix.api.repository.UserRepository;
import com.roomix.api.security.InputSanitizer;
import com.roomix.api.security.JwtTokenProvider;
import com.roomix.api.security.google.GoogleIdTokenVerifier;
import com.roomix.api.security.google.GoogleIdentity;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;
import java.util.UUID;

/**
 * Inicio de sesión con Google: verifica el ID token, vincula la cuenta por correo
 * verificado (o la crea con el rol elegido) y emite el JWT propio de RoomiGo.
 */
@Service
@RequiredArgsConstructor
public class GoogleAuthService {

    private static final int NAME_MAX = 50;
    private static final int EMAIL_MAX = 100;

    private final GoogleIdTokenVerifier verifier;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider tokenProvider;
    private final UserMapper userMapper;
    private final InputSanitizer inputSanitizer;

    public GoogleConfigResponseDto config() {
        boolean enabled = verifier.isEnabled();
        return new GoogleConfigResponseDto(enabled, enabled ? verifier.clientId() : null);
    }

    @Transactional
    public GoogleLoginResponseDto login(GoogleLoginRequestDto request) {
        if (!verifier.isEnabled()) {
            throw new BadRequestException("El acceso con Google no está disponible. Usa correo y contraseña.");
        }
        GoogleIdentity identity = verifier.verify(request.getCredential());
        if (!identity.emailVerified() || isBlank(identity.email())) {
            throw new UnauthorizedException("Tu cuenta de Google no tiene un correo verificado.");
        }
        String email = identity.email().toLowerCase(Locale.ROOT).trim();
        if (email.length() > EMAIL_MAX) {
            throw new BadRequestException("Tu correo de Google es demasiado largo para registrarlo.");
        }

        User user = userRepository.findByEmail(email).orElse(null);
        if (user == null) {
            if (request.getRole() == null) {
                return GoogleLoginResponseDto.builder()
                        .roleRequired(true)
                        .profile(new GoogleLoginResponseDto.Profile(email, firstName(identity, email),
                                lastName(identity), httpsOrNull(identity.picture())))
                        .build();
            }
            user = createUser(identity, email, request.getRole());
        } else if (user.getStatus() != UserStatus.ACTIVE) {
            throw new UnauthorizedException("Tu cuenta está inactiva o suspendida. Escríbenos para revisarla.");
        } else if (isBlank(user.getProfileImage()) && httpsOrNull(identity.picture()) != null) {
            user.setProfileImage(identity.picture());
            user = userRepository.save(user);
        }

        AuthResponseDto session = AuthResponseDto.builder()
                .accessToken(tokenProvider.generateToken(user.getEmail()))
                .user(userMapper.toDto(user))
                .build();
        return GoogleLoginResponseDto.builder().roleRequired(false).session(session).build();
    }

    private User createUser(GoogleIdentity identity, String email, UserRole roleName) {
        if (roleName != UserRole.ROLE_TENANT && roleName != UserRole.ROLE_OWNER) {
            throw new BadRequestException("Elige si entrarás como inquilino o como propietario.");
        }
        Role role = roleRepository.findByName(roleName)
                .orElseThrow(() -> new ResourceNotFoundException("El rol especificado no existe."));
        // Contraseña aleatoria que nadie conoce: si después quiere entrar con correo,
        // usa «¿Olvidaste tu contraseña?» para crear una.
        return userRepository.save(User.builder()
                .email(email)
                .firstName(firstName(identity, email))
                .lastName(lastName(identity))
                .password(passwordEncoder.encode(UUID.randomUUID().toString()))
                .profileImage(httpsOrNull(identity.picture()))
                .role(role)
                .status(UserStatus.ACTIVE)
                .build());
    }

    private String firstName(GoogleIdentity identity, String email) {
        String name = clean(isBlank(identity.givenName()) ? email.substring(0, email.indexOf('@')) : identity.givenName());
        return name.isEmpty() ? "Usuario" : name;
    }

    private String lastName(GoogleIdentity identity) {
        return isBlank(identity.familyName()) ? "" : clean(identity.familyName());
    }

    private String clean(String value) {
        String sanitized = inputSanitizer.sanitizeText(value);
        return sanitized.length() > NAME_MAX ? sanitized.substring(0, NAME_MAX).trim() : sanitized;
    }

    private static String httpsOrNull(String url) {
        return url != null && url.startsWith("https://") ? url : null;
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
