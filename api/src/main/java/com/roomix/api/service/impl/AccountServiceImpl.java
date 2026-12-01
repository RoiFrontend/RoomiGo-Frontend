package com.roomix.api.service.impl;

import com.roomix.api.dto.request.ChangePasswordRequestDto;
import com.roomix.api.dto.request.PasswordRules;
import com.roomix.api.dto.request.ForgotPasswordRequestDto;
import com.roomix.api.dto.request.ResetPasswordRequestDto;
import com.roomix.api.dto.request.UpdateProfileRequestDto;
import com.roomix.api.dto.response.AuthResponseDto;
import com.roomix.api.dto.response.UserResponseDto;
import com.roomix.api.entity.PasswordResetCode;
import com.roomix.api.entity.User;
import com.roomix.api.entity.enums.UserRole;
import com.roomix.api.entity.enums.UserStatus;
import com.roomix.api.exception.BadRequestException;
import com.roomix.api.exception.ResourceNotFoundException;
import com.roomix.api.mapper.UserMapper;
import com.roomix.api.repository.PasswordResetCodeRepository;
import com.roomix.api.repository.RoleRepository;
import com.roomix.api.repository.UserRepository;
import com.roomix.api.security.InputSanitizer;
import com.roomix.api.security.JwtTokenProvider;
import com.roomix.api.security.LoginAttemptService;
import com.roomix.api.service.AccountService;
import com.roomix.api.service.EmailService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Objects;
import java.util.regex.Pattern;

@Slf4j
@Service
@RequiredArgsConstructor
public class AccountServiceImpl implements AccountService {

    /** Vigencia del código de recuperación. */
    static final int RESET_CODE_MINUTES = 15;
    /** Intentos fallidos permitidos por código antes de anularlo. */
    static final int RESET_MAX_ATTEMPTS = 5;
    /** No se envía otro código al mismo usuario antes de este tiempo (evita inundar su correo). */
    static final int RESET_RESEND_SECONDS = 60;
    /** Foto de perfil comprimida en el navegador (~256 px); margen amplio para el base64. */
    static final int MAX_PROFILE_IMAGE_CHARS = 400_000;

    private static final String INVALID_CODE = "El código no es válido o ya venció. Pide uno nuevo si lo necesitas.";
    private static final Pattern DATA_IMAGE = Pattern.compile("^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$");
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordResetCodeRepository resetCodeRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider tokenProvider;
    private final UserMapper userMapper;
    private final InputSanitizer inputSanitizer;
    private final EmailService emailService;
    private final LoginAttemptService loginAttemptService;

    // ------------------------------------------------------------------ perfil

    @Override
    @Transactional(readOnly = true)
    public UserResponseDto getProfile(String email) {
        return userMapper.toDto(findUser(email));
    }

    @Override
    @Transactional
    public UserResponseDto changeRole(String email, UserRole role) {
        if (role != UserRole.ROLE_TENANT && role != UserRole.ROLE_OWNER) {
            throw new BadRequestException("Solo puedes elegir entre inquilino y propietario.");
        }
        User user = findUser(email);
        UserRole current = user.getRole().getName();
        if (current == UserRole.ROLE_ADMIN) {
            throw new BadRequestException("Las cuentas de administración no cambian de modo.");
        }
        if (current != role) {
            // El rol se lee de la base en cada petición: el token actual sigue valiendo con el rol nuevo.
            // Publicaciones y reservas no se tocan; al volver al otro modo siguen ahí.
            user.setRole(roleRepository.findByName(role)
                    .orElseThrow(() -> new ResourceNotFoundException("El rol especificado no existe.")));
            user = userRepository.save(user);
        }
        return userMapper.toDto(user);
    }

    @Override
    @Transactional
    public UserResponseDto updateProfile(String email, UpdateProfileRequestDto request) {
        User user = findUser(email);

        String phone = validPhone(request.getPhone());
        if (!Objects.equals(normalizePhone(user.getPhone()), phone)) {
            requireCurrentPassword(user, request.getCurrentPassword(),
                    "Confirma con tu contraseña actual para cambiar el teléfono.");
        }

        user.setFirstName(inputSanitizer.sanitizeText(request.getFirstName()));
        user.setLastName(inputSanitizer.sanitizeText(request.getLastName()));
        user.setPhone(phone);
        user.setProfileImage(validProfileImage(request.getProfileImage()));
        return userMapper.toDto(userRepository.save(user));
    }

    @Override
    @Transactional
    public AuthResponseDto changePassword(String email, ChangePasswordRequestDto request) {
        User user = findUser(email);
        requireCurrentPassword(user, request.getCurrentPassword(), "Ingresa tu contraseña actual.");
        if (passwordEncoder.matches(request.getNewPassword(), user.getPassword())) {
            throw new BadRequestException("La nueva contraseña debe ser distinta de la actual.");
        }
        setPassword(user, request.getNewPassword());
        // El token se emite después de registrar el cambio, así que sigue valiendo.
        return AuthResponseDto.builder()
                .accessToken(tokenProvider.generateToken(user.getEmail()))
                .user(userMapper.toDto(user))
                .build();
    }

    // ------------------------------------------------------------------ recuperación

    /**
     * Genera y envía un código. La respuesta es la misma exista o no la cuenta, para no revelar qué
     * correos están registrados; por eso aquí nunca se lanza un error por correo desconocido.
     */
    @Override
    @Transactional
    public void requestPasswordReset(ForgotPasswordRequestDto request) {
        String email = normalizeEmail(request.getEmail());
        User user = userRepository.findByEmail(email).orElse(null);
        if (user == null || user.getStatus() != UserStatus.ACTIVE) {
            log.info("[RECUPERACIÓN] Pedido para un correo sin cuenta activa; no se envía código.");
            return;
        }

        PasswordResetCode last = resetCodeRepository
                .findTopByUserIdAndUsedFalseOrderByCreatedAtDescIdDesc(user.getId()).orElse(null);
        if (last != null && last.getCreatedAt() != null
                && last.getCreatedAt().isAfter(LocalDateTime.now().minusSeconds(RESET_RESEND_SECONDS))) {
            log.info("[RECUPERACIÓN] Código reciente para el usuario {}; no se reenvía todavía.", user.getId());
            return;
        }

        resetCodeRepository.invalidateActiveCodes(user.getId());
        String code = String.format("%06d", RANDOM.nextInt(1_000_000));
        resetCodeRepository.save(PasswordResetCode.builder()
                .user(user)
                .codeHash(passwordEncoder.encode(code))
                .expiresAt(LocalDateTime.now().plusMinutes(RESET_CODE_MINUTES))
                .build());
        emailService.sendPasswordResetCode(user.getEmail(), user.getFirstName(), code, RESET_CODE_MINUTES);
    }

    /** Los intentos fallidos se guardan aunque la operación termine en error. */
    @Override
    @Transactional(noRollbackFor = BadRequestException.class)
    public void resetPassword(ResetPasswordRequestDto request) {
        String email = normalizeEmail(request.getEmail());
        User user = userRepository.findByEmail(email)
                .filter(u -> u.getStatus() == UserStatus.ACTIVE)
                .orElseThrow(() -> new BadRequestException(INVALID_CODE));
        PasswordResetCode reset = resetCodeRepository
                .findTopByUserIdAndUsedFalseOrderByCreatedAtDescIdDesc(user.getId())
                .orElseThrow(() -> new BadRequestException(INVALID_CODE));

        if (reset.getExpiresAt().isBefore(LocalDateTime.now()) || reset.getAttempts() >= RESET_MAX_ATTEMPTS) {
            reset.setUsed(true);
            throw new BadRequestException(INVALID_CODE);
        }
        if (!passwordEncoder.matches(request.getCode().trim(), reset.getCodeHash())) {
            reset.setAttempts(reset.getAttempts() + 1);
            if (reset.getAttempts() >= RESET_MAX_ATTEMPTS) reset.setUsed(true);
            throw new BadRequestException(INVALID_CODE);
        }

        reset.setUsed(true);
        setPassword(user, request.getNewPassword());
        // Quien recupera su cuenta no debe seguir bloqueado por los intentos de inicio de sesión fallidos.
        loginAttemptService.loginSucceeded(email);
        log.info("[RECUPERACIÓN] Contraseña restablecida para el usuario {}", user.getId());
    }

    // ------------------------------------------------------------------ auxiliares

    private User findUser(String email) {
        return userRepository.findByEmail(normalizeEmail(email))
                .orElseThrow(() -> new ResourceNotFoundException("Usuario no encontrado."));
    }

    private void requireCurrentPassword(User user, String currentPassword, String missingMessage) {
        if (currentPassword == null || currentPassword.isBlank()) {
            throw new BadRequestException(missingMessage);
        }
        if (!passwordEncoder.matches(currentPassword, user.getPassword())) {
            throw new BadRequestException("La contraseña actual no es correcta.");
        }
    }

    /** Guarda la contraseña y marca el cambio: los tokens emitidos antes dejan de valer. */
    private void setPassword(User user, String newPassword) {
        user.setPassword(passwordEncoder.encode(newPassword));
        user.setPasswordChangedAt(LocalDateTime.now());
        userRepository.save(user);
    }

    private static String normalizeEmail(String email) {
        return email == null ? "" : email.toLowerCase().trim();
    }

    /** Mismo número con o sin +51 y espacios; vacío = sin teléfono. */
    static String normalizePhone(String phone) {
        if (phone == null) return null;
        String digits = phone.replaceAll("[^\\d]", "");
        if (digits.isEmpty()) return null;
        if (digits.length() == 11 && digits.startsWith("51")) digits = digits.substring(2);
        return "+51" + digits;
    }

    /** Normaliza y exige un móvil peruano (9 dígitos que empiezan en 9). */
    private static String validPhone(String phone) {
        if (phone != null && !phone.isBlank() && !phone.matches("^[\\d\\s+()-]+$")) {
            throw new BadRequestException(PasswordRules.PHONE_MESSAGE);
        }
        String normalized = normalizePhone(phone);
        if (normalized != null && !normalized.matches("^\\+519\\d{8}$")) {
            throw new BadRequestException(PasswordRules.PHONE_MESSAGE);
        }
        return normalized;
    }

    private static String validProfileImage(String image) {
        if (image == null || image.isBlank()) return null;
        String value = image.trim();
        boolean ok = (value.startsWith("data:") && DATA_IMAGE.matcher(value).matches())
                || (value.startsWith("https://") && value.length() <= 500 && !value.contains(" "));
        if (!ok) {
            throw new BadRequestException("La foto de perfil debe ser una imagen JPG, PNG o WebP.");
        }
        if (value.length() > MAX_PROFILE_IMAGE_CHARS) {
            throw new BadRequestException("La foto de perfil es demasiado pesada.");
        }
        return value;
    }
}
