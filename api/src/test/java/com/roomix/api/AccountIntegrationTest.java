package com.roomix.api;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.roomix.api.entity.PasswordResetCode;
import com.roomix.api.entity.User;
import com.roomix.api.entity.enums.UserRole;
import com.roomix.api.payment.MercadoPagoClient;
import com.roomix.api.repository.PasswordResetCodeRepository;
import com.roomix.api.repository.RoleRepository;
import com.roomix.api.repository.UserRepository;
import com.roomix.api.service.EmailService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.LocalDateTime;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Mi cuenta (perfil y cambio de contraseña) y recuperación de contraseña con código,
 * usando tokens JWT reales para comprobar que los anteriores a un cambio dejan de valer.
 */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "spring.datasource.url=jdbc:h2:mem:roomix-account;MODE=PostgreSQL;DB_CLOSE_DELAY=-1")
class AccountIntegrationTest {

    private static final String PASSWORD = "Clave123!";
    private static final String NEW_PASSWORD = "Nueva456#";
    private static final String GENERIC_FORGOT = "Si el correo está registrado, te enviamos un código de 6 dígitos. Vence en 15 minutos.";

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private RoleRepository roleRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private PasswordResetCodeRepository resetCodeRepository;
    @Autowired private PasswordEncoder passwordEncoder;

    @MockitoBean private MercadoPagoClient mercadoPago;
    @MockitoBean private EmailService emailService;

    private User user;

    @BeforeEach
    void setUp() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        user = userRepository.save(User.builder().firstName("Kevin").lastName("Tito")
                .email("kevin-" + suffix + "@roomix.test").password(passwordEncoder.encode(PASSWORD))
                .phone("985660123").role(roleRepository.findByName(UserRole.ROLE_TENANT).orElseThrow()).build());
    }

    // ------------------------------------------------------------------ recuperación

    @Test
    void forgotRespondsTheSameForUnknownEmailsAndSendsNothing() throws Exception {
        call(post("/api/v1/auth/password/forgot"), "{\"email\":\"nadie@roomix.test\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value(GENERIC_FORGOT));
        call(post("/api/v1/auth/password/forgot"), "{\"email\":\"" + user.getEmail() + "\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value(GENERIC_FORGOT));
        verify(emailService, times(1)).sendPasswordResetCode(anyString(), anyString(), anyString(), anyInt());
    }

    @Test
    void resetWithTheCodeChangesThePasswordAndClosesOpenSessions() throws Exception {
        String oldToken = login(PASSWORD);
        Thread.sleep(1100); // el iat del JWT tiene precisión de segundos
        String code = requestCode();

        assertThat(resetCodeRepository.findAll()).allSatisfy(c -> assertThat(c.getCodeHash()).doesNotContain(code));
        reset(code, NEW_PASSWORD).andExpect(status().isOk());

        call(post("/api/v1/auth/login"), credentials(PASSWORD)).andExpect(status().isUnauthorized());
        String newToken = login(NEW_PASSWORD);
        call(get("/api/v1/users/me").header("Authorization", "Bearer " + newToken), null).andExpect(status().isOk());
        call(get("/api/v1/users/me").header("Authorization", "Bearer " + oldToken), null)
                .andExpect(result -> assertThat(result.getResponse().getStatus()).isIn(401, 403));

        // El código es de un solo uso
        reset(code, "Otra789$").andExpect(status().isBadRequest());
    }

    @Test
    void fiveWrongAttemptsCancelTheCode() throws Exception {
        String code = requestCode();
        String wrong = code.equals("000000") ? "111111" : "000000";
        for (int i = 0; i < 5; i++) {
            reset(wrong, NEW_PASSWORD).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.startsWith("El código no es válido")));
        }
        reset(code, NEW_PASSWORD).andExpect(status().isBadRequest());
        assertThat(passwordEncoder.matches(PASSWORD, userRepository.findById(user.getId()).orElseThrow().getPassword())).isTrue();
    }

    @Test
    void expiredCodesAreRejectedAndResendIsThrottled() throws Exception {
        String code = requestCode();
        // Un segundo pedido inmediato no envía otro correo
        call(post("/api/v1/auth/password/forgot"), "{\"email\":\"" + user.getEmail() + "\"}").andExpect(status().isOk());
        verify(emailService, times(1)).sendPasswordResetCode(anyString(), anyString(), anyString(), anyInt());

        PasswordResetCode stored = resetCodeRepository.findTopByUserIdAndUsedFalseOrderByCreatedAtDescIdDesc(user.getId()).orElseThrow();
        stored.setExpiresAt(LocalDateTime.now().minusMinutes(1));
        resetCodeRepository.save(stored);
        reset(code, NEW_PASSWORD).andExpect(status().isBadRequest());
    }

    @Test
    void resetRequiresAStrongPassword() throws Exception {
        String code = requestCode();
        reset(code, "debil123").andExpect(status().isBadRequest());
        // El código sigue sirviendo con una contraseña válida
        reset(code, NEW_PASSWORD).andExpect(status().isOk());
    }

    // ------------------------------------------------------------------ perfil

    @Test
    void profileIsReadAndUpdatedOnTheServer() throws Exception {
        String token = login(PASSWORD);
        call(get("/api/v1/users/me").header("Authorization", "Bearer " + token), null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.email").value(user.getEmail()))
                .andExpect(jsonPath("$.data.firstName").value("Kevin"));

        // Mismo teléfono escrito de otra forma: no pide contraseña
        String image = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==";
        profile(token, "{\"firstName\":\"Kevin Alonso\",\"lastName\":\"Tito <b>Chalco</b>\",\"phone\":\"+51 985 660 123\",\"profileImage\":\"" + image + "\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.firstName").value("Kevin Alonso"))
                .andExpect(jsonPath("$.data.lastName").value("Tito Chalco"))
                .andExpect(jsonPath("$.data.profileImage").value(image));

        User saved = userRepository.findById(user.getId()).orElseThrow();
        assertThat(saved.getFirstName()).isEqualTo("Kevin Alonso");
        assertThat(saved.getPhone()).isEqualTo("+51985660123");
    }

    @Test
    void changingThePhoneRequiresTheCurrentPassword() throws Exception {
        String token = login(PASSWORD);
        String body = "{\"firstName\":\"Kevin\",\"lastName\":\"Tito\",\"phone\":\"912345678\"%s}";
        profile(token, body.formatted("")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Confirma con tu contraseña actual para cambiar el teléfono."));
        profile(token, body.formatted(",\"currentPassword\":\"Mala999!\"")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("La contraseña actual no es correcta."));
        assertThat(userRepository.findById(user.getId()).orElseThrow().getPhone()).isEqualTo("985660123");

        profile(token, body.formatted(",\"currentPassword\":\"" + PASSWORD + "\"")).andExpect(status().isOk());
        assertThat(userRepository.findById(user.getId()).orElseThrow().getPhone()).isEqualTo("+51912345678");
    }

    @Test
    void profileRejectsInvalidData() throws Exception {
        String token = login(PASSWORD);
        profile(token, "{\"firstName\":\"\",\"lastName\":\"Tito\"}").andExpect(status().isBadRequest());
        profile(token, "{\"firstName\":\"Kevin\",\"lastName\":\"Tito\",\"phone\":\"12345\"}").andExpect(status().isBadRequest());
        profile(token, "{\"firstName\":\"Kevin\",\"lastName\":\"Tito\",\"phone\":\"985660123\",\"profileImage\":\"javascript:alert(1)\"}")
                .andExpect(status().isBadRequest());
        profile(token, "{\"firstName\":\"Kevin\",\"lastName\":\"Tito\",\"phone\":\"985660123\",\"profileImage\":\"data:image/svg+xml;base64,PHN2Zz4=\"}")
                .andExpect(status().isBadRequest());
        call(get("/api/v1/users/me"), null).andExpect(result -> assertThat(result.getResponse().getStatus()).isIn(401, 403));
    }

    @Test
    void changePasswordNeedsTheCurrentOneAndReturnsAFreshToken() throws Exception {
        String oldToken = login(PASSWORD);
        Thread.sleep(1100);
        call(put("/api/v1/users/me/password").header("Authorization", "Bearer " + oldToken),
                "{\"currentPassword\":\"Mala999!\",\"newPassword\":\"" + NEW_PASSWORD + "\"}")
                .andExpect(status().isBadRequest());
        call(put("/api/v1/users/me/password").header("Authorization", "Bearer " + oldToken),
                "{\"currentPassword\":\"" + PASSWORD + "\",\"newPassword\":\"" + PASSWORD + "\"}")
                .andExpect(status().isBadRequest());

        String response = call(put("/api/v1/users/me/password").header("Authorization", "Bearer " + oldToken),
                "{\"currentPassword\":\"" + PASSWORD + "\",\"newPassword\":\"" + NEW_PASSWORD + "\"}")
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String freshToken = objectMapper.readTree(response).path("data").path("accessToken").asText();

        call(get("/api/v1/users/me").header("Authorization", "Bearer " + freshToken), null).andExpect(status().isOk());
        call(get("/api/v1/users/me").header("Authorization", "Bearer " + oldToken), null)
                .andExpect(result -> assertThat(result.getResponse().getStatus()).isIn(401, 403));
        login(NEW_PASSWORD);
    }

    // ------------------------------------------------------------------ modo de uso

    @Test
    void switchingBetweenTenantAndOwnerKeepsTheSameTokenWorking() throws Exception {
        String token = login(PASSWORD);
        call(get("/api/v1/rooms/my-rooms").header("Authorization", "Bearer " + token), null)
                .andExpect(status().isForbidden());

        role(token, "ROLE_OWNER")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.role").value("ROLE_OWNER"));
        call(get("/api/v1/rooms/my-rooms").header("Authorization", "Bearer " + token), null)
                .andExpect(status().isOk());

        role(token, "ROLE_TENANT").andExpect(jsonPath("$.data.role").value("ROLE_TENANT"));
        call(get("/api/v1/users/me").header("Authorization", "Bearer " + token), null)
                .andExpect(jsonPath("$.data.role").value("ROLE_TENANT"));
    }

    @Test
    void nobodyBecomesAdminAndAdminsDoNotSwitch() throws Exception {
        String token = login(PASSWORD);
        role(token, "ROLE_ADMIN").andExpect(status().isBadRequest());
        role(token, "ROLE_JEFE").andExpect(status().isBadRequest());
        call(put("/api/v1/users/me/role"), "{\"role\":\"ROLE_OWNER\"}")
                .andExpect(result -> assertThat(result.getResponse().getStatus()).isIn(401, 403));

        user.setRole(roleRepository.findByName(UserRole.ROLE_ADMIN).orElseThrow());
        userRepository.save(user);
        role(token, "ROLE_OWNER").andExpect(status().isBadRequest());
        assertThat(userRepository.findByEmail(user.getEmail()).orElseThrow().getRole().getName())
                .isEqualTo(UserRole.ROLE_ADMIN);
    }

    // ------------------------------------------------------------------ auxiliares

    /** Cada petición desde una IP distinta, para no tropezar con el límite de peticiones de /auth. */
    private ResultActions call(MockHttpServletRequestBuilder request, String json) throws Exception {
        request.header("X-Forwarded-For", "10.0." + ThreadLocalRandom.current().nextInt(256) + "." + ThreadLocalRandom.current().nextInt(256));
        if (json != null) request.contentType(MediaType.APPLICATION_JSON).content(json);
        return mockMvc.perform(request);
    }

    private ResultActions role(String token, String role) throws Exception {
        return call(put("/api/v1/users/me/role").header("Authorization", "Bearer " + token), "{\"role\":\"" + role + "\"}");
    }

    private ResultActions profile(String token, String json) throws Exception {
        return call(put("/api/v1/users/me").header("Authorization", "Bearer " + token), json);
    }

    private String credentials(String password) {
        return "{\"email\":\"" + user.getEmail() + "\",\"password\":\"" + password + "\"}";
    }

    private String login(String password) throws Exception {
        String body = call(post("/api/v1/auth/login"), credentials(password))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        JsonNode json = objectMapper.readTree(body);
        return json.path("data").path("accessToken").asText();
    }

    private String requestCode() throws Exception {
        call(post("/api/v1/auth/password/forgot"), "{\"email\":\"" + user.getEmail().toUpperCase() + "\"}")
                .andExpect(status().isOk());
        ArgumentCaptor<String> code = ArgumentCaptor.forClass(String.class);
        verify(emailService, atLeastOnce()).sendPasswordResetCode(eq(user.getEmail()), anyString(), code.capture(), eq(15));
        assertThat(code.getValue()).matches("\\d{6}");
        return code.getValue();
    }

    private ResultActions reset(String code, String newPassword) throws Exception {
        return call(post("/api/v1/auth/password/reset"),
                "{\"email\":\"" + user.getEmail() + "\",\"code\":\"" + code + "\",\"newPassword\":\"" + newPassword + "\"}");
    }
}
