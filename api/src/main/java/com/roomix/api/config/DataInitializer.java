package com.roomix.api.config;

import com.roomix.api.entity.Role;
import com.roomix.api.entity.User;
import com.roomix.api.entity.enums.UserRole;
import com.roomix.api.entity.enums.UserStatus;
import com.roomix.api.repository.RoleRepository;
import com.roomix.api.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.Arrays;

/**
 * Inicializador de Infraestructura y Limpieza de Datos de Prueba.
 * Garantiza roles del sistema y cuenta administrativa, purgando registros mock de demostración.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class DataInitializer implements CommandLineRunner {

    private final RoleRepository roleRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JdbcTemplate jdbcTemplate;

    @Value("${APP_ADMIN_INITIAL_PASSWORD:}")
    private String initialAdminPassword;

    @Value("${APP_ADMIN_INITIAL_EMAIL:roger@gmail.com}")
    private String initialAdminEmail;

    @Value("${APP_ADMIN_INITIAL_FIRST_NAME:Roger}")
    private String initialAdminFirstName;

    @Value("${APP_ADMIN_INITIAL_LAST_NAME:Roomix}")
    private String initialAdminLastName;

    @Value("${ROOMIX_PURGE_MOCK_DATA:false}")
    private boolean purgeMockData;

    @Override
    public void run(String... args) {
        log.info("[SISTEMA] Verificando roles del sistema...");

        Arrays.stream(UserRole.values()).forEach(userRole -> {
            if (roleRepository.findByName(userRole).isEmpty()) {
                Role role = Role.builder()
                        .name(userRole)
                        .description("Rol predeterminado " + userRole.name())
                        .build();
                roleRepository.save(role);
                log.info("[SISTEMA] Rol garantizado: {}", userRole.name());
            }
        });

        Role adminRole = roleRepository.findByName(UserRole.ROLE_ADMIN).orElseThrow();

        // 1. Asegurar Usuario Administrador General de la Plataforma
        User admin = userRepository.findByEmail(initialAdminEmail).orElse(null);
        if (admin == null) {
            admin = userRepository.findByEmail("roger@roomix.com")
                    .or(() -> userRepository.findByEmail("admin@roomix.com"))
                    .orElse(null);
            if (admin != null) {
                admin.setEmail(initialAdminEmail);
            }
        }
        if (admin == null && (initialAdminPassword == null || initialAdminPassword.isBlank())) {
            throw new IllegalStateException("APP_ADMIN_INITIAL_PASSWORD es obligatorio para crear el administrador inicial");
        }

        if (admin == null) {
            admin = User.builder()
                    .email(initialAdminEmail)
                    .phone("+51 983 456 789")
                    .profileImage("https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=400&q=80")
                    .build();
        }

        admin.setFirstName(initialAdminFirstName);
        admin.setLastName(initialAdminLastName);
        admin.setRole(adminRole);
        admin.setStatus(UserStatus.ACTIVE);
        if (initialAdminPassword != null && !initialAdminPassword.isBlank()) {
            admin.setPassword(passwordEncoder.encode(initialAdminPassword));
        }
        userRepository.save(admin);
        log.info("[SISTEMA] Usuario Administrador General garantizado: {}", initialAdminEmail);

        // 2. Limpieza segura y directa de registros de prueba (anti-mock)
        if (purgeMockData) {
            log.warn("[SISTEMA] ROOMIX_PURGE_MOCK_DATA=true: purgando registros mock y datos de prueba heredados...");
        try {
            jdbcTemplate.execute("DELETE FROM reviews WHERE reservation_id IN (SELECT id FROM reservations WHERE tenant_id IN (SELECT id FROM users WHERE email IN ('propietario@roomix.com', 'inquilino@roomix.com')) OR room_id IN (SELECT r.id FROM rooms r JOIN properties p ON p.id = r.property_id WHERE p.owner_id IN (SELECT id FROM users WHERE email = 'propietario@roomix.com')));");
            jdbcTemplate.execute("DELETE FROM payments WHERE reservation_id IN (SELECT id FROM reservations WHERE tenant_id IN (SELECT id FROM users WHERE email IN ('propietario@roomix.com', 'inquilino@roomix.com')) OR room_id IN (SELECT r.id FROM rooms r JOIN properties p ON p.id = r.property_id WHERE p.owner_id IN (SELECT id FROM users WHERE email = 'propietario@roomix.com')));");
            jdbcTemplate.execute("DELETE FROM reservations WHERE tenant_id IN (SELECT id FROM users WHERE email IN ('propietario@roomix.com', 'inquilino@roomix.com')) OR room_id IN (SELECT r.id FROM rooms r JOIN properties p ON p.id = r.property_id WHERE p.owner_id IN (SELECT id FROM users WHERE email = 'propietario@roomix.com'));");
            jdbcTemplate.execute("DELETE FROM room_images WHERE room_id IN (SELECT r.id FROM rooms r JOIN properties p ON p.id = r.property_id WHERE p.owner_id IN (SELECT id FROM users WHERE email = 'propietario@roomix.com'));");
            jdbcTemplate.execute("DELETE FROM rooms WHERE property_id IN (SELECT id FROM properties WHERE owner_id IN (SELECT id FROM users WHERE email = 'propietario@roomix.com'));");
            jdbcTemplate.execute("DELETE FROM properties WHERE owner_id IN (SELECT id FROM users WHERE email = 'propietario@roomix.com');");
            jdbcTemplate.execute("DELETE FROM users WHERE email IN ('propietario@roomix.com', 'inquilino@roomix.com');");
            log.info("[AUDITORÍA LIMPIEZA] Registros mock de prueba eliminados exitosamente de la base de datos.");
        } catch (Exception ex) {
            log.warn("[AUDITORÍA LIMPIEZA] Aviso al purgar registros de prueba: {}", ex.getMessage());
        }
        } else {
            log.info("[SISTEMA] Limpieza mock omitida; habilitar ROOMIX_PURGE_MOCK_DATA solo durante una migracion controlada.");
        }

        // La protección de las tablas en Supabase (RLS y permisos de anon/authenticated) vive en la
        // migración V10__proteger_tablas_en_supabase.sql.

        log.info("[SISTEMA] Base de datos lista para operar.");
    }
}
