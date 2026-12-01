package com.roomix.api;

import com.roomix.api.entity.User;
import com.roomix.api.entity.enums.UserRole;
import com.roomix.api.entity.enums.UserStatus;
import com.roomix.api.exception.UnauthorizedException;
import com.roomix.api.payment.MercadoPagoClient;
import com.roomix.api.repository.RoleRepository;
import com.roomix.api.repository.UserRepository;
import com.roomix.api.security.google.GoogleIdTokenVerifier;
import com.roomix.api.security.google.GoogleIdentity;
import com.roomix.api.service.EmailService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.UUID;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.SessionFactory;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * POST /api/v1/auth/google con un verificador simulado: la firma real de Google se prueba
 * aparte en GoogleIdTokenVerifierTest. Aquí se comprueba qué hace RoomiGo con la identidad.
 */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:roomix-google;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "spring.jpa.properties.hibernate.generate_statistics=true"
})
class GoogleAuthIntegrationTest {

    private static final String CLIENT_ID = "test-client.apps.googleusercontent.com";
    private static final String TOKEN = "token-de-google";

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private RoleRepository roleRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private EntityManagerFactory entityManagerFactory;

    @MockitoBean private GoogleIdTokenVerifier verifier;
    @MockitoBean private MercadoPagoClient mercadoPago;
    @MockitoBean private EmailService emailService;

    private String email;

    @BeforeEach
    void setUp() {
        email = "ana-" + UUID.randomUUID().toString().substring(0, 8) + "@gmail.com";
        when(verifier.isEnabled()).thenReturn(true);
        when(verifier.clientId()).thenReturn(CLIENT_ID);
        googleSays(new GoogleIdentity("sub-1", email.toUpperCase(), true, "Ana", "Quispe",
                "https://lh3.googleusercontent.com/a/foto"));
    }

    @Test
    void configTellsTheBrowserWhichClientIdToUse() throws Exception {
        mockMvc.perform(get("/api/v1/auth/google/config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.enabled").value(true))
                .andExpect(jsonPath("$.data.clientId").value(CLIENT_ID));

        when(verifier.isEnabled()).thenReturn(false);
        mockMvc.perform(get("/api/v1/auth/google/config"))
                .andExpect(jsonPath("$.data.enabled").value(false))
                .andExpect(jsonPath("$.data.clientId").doesNotExist());
    }

    @Test
    void firstTimeAsksForTheRoleWithoutCreatingTheAccount() throws Exception {
        google(null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.roleRequired").value(true))
                .andExpect(jsonPath("$.data.session").doesNotExist())
                .andExpect(header().doesNotExist("Set-Cookie"))
                .andExpect(jsonPath("$.data.profile.firstName").value("Ana"))
                .andExpect(jsonPath("$.data.profile.email").value(email));

        assertThat(userRepository.findByEmail(email)).isEmpty();
    }

    @Test
    void withTheChosenRoleItCreatesTheAccountAndTheSessionWorks() throws Exception {
        JsonNode data = data(google("ROLE_OWNER")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.roleRequired").value(false))
                .andExpect(jsonPath("$.data.session.user.role").value("ROLE_OWNER"))
                .andExpect(jsonPath("$.data.session.user.email").value(email))
                .andExpect(header().string("Set-Cookie", org.hamcrest.Matchers.startsWith("roomigo_session=ey"))));

        User saved = userRepository.findByEmail(email).orElseThrow();
        assertThat(saved.getFirstName()).isEqualTo("Ana");
        assertThat(saved.getLastName()).isEqualTo("Quispe");
        assertThat(saved.getProfileImage()).isEqualTo("https://lh3.googleusercontent.com/a/foto");

        String token = data.get("session").get("accessToken").asText();
        mockMvc.perform(get("/api/v1/users/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.email").value(email));
    }

    @Test
    void returningLoginFetchesUserAndRoleWithOneDatabaseQuery() throws Exception {
        userRepository.save(User.builder().firstName("Ana").lastName("Quispe").email(email)
                .password(passwordEncoder.encode("Clave123!"))
                .profileImage("https://lh3.googleusercontent.com/a/foto")
                .role(roleRepository.findByName(UserRole.ROLE_OWNER).orElseThrow()).build());
        var statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        statistics.clear();

        google(null).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.session.user.role").value("ROLE_OWNER"));

        assertThat(statistics.getPrepareStatementCount()).isEqualTo(1);
    }

    @Test
    void anExistingAccountLinksByEmailAndKeepsItsRole() throws Exception {
        userRepository.save(User.builder().firstName("Ana").lastName("Quispe").email(email)
                .password(passwordEncoder.encode("Clave123!"))
                .role(roleRepository.findByName(UserRole.ROLE_TENANT).orElseThrow()).build());

        google("ROLE_OWNER") // el rol enviado no cambia el de una cuenta existente
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.roleRequired").value(false))
                .andExpect(jsonPath("$.data.session.user.role").value("ROLE_TENANT"));
    }

    @Test
    void refusesAdminRoleUnverifiedEmailAndSuspendedAccounts() throws Exception {
        google("ROLE_ADMIN").andExpect(status().isBadRequest());
        assertThat(userRepository.findByEmail(email)).isEmpty();

        googleSays(new GoogleIdentity("sub-2", email, false, "Ana", "Quispe", null));
        google("ROLE_TENANT").andExpect(status().isUnauthorized());
        assertThat(userRepository.findByEmail(email)).isEmpty();

        googleSays(new GoogleIdentity("sub-1", email, true, "Ana", "Quispe", null));
        userRepository.save(User.builder().firstName("Ana").lastName("Quispe").email(email)
                .password(passwordEncoder.encode("Clave123!")).status(UserStatus.SUSPENDED)
                .role(roleRepository.findByName(UserRole.ROLE_TENANT).orElseThrow()).build());
        google(null).andExpect(status().isUnauthorized());
    }

    @Test
    void invalidTokensAndDisabledGoogleDoNotLogIn() throws Exception {
        when(verifier.verify(anyString())).thenThrow(new UnauthorizedException("No pudimos validar tu cuenta de Google."));
        google("ROLE_TENANT").andExpect(status().isUnauthorized());

        when(verifier.isEnabled()).thenReturn(false);
        google("ROLE_TENANT")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("El acceso con Google no está disponible. Usa correo y contraseña."));

        mockMvc.perform(post("/api/v1/auth/google").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
        assertThat(userRepository.findByEmail(email)).isEmpty();
    }

    @Test
    void theOldEmailCodeEndpointsAreGone() throws Exception {
        mockMvc.perform(post("/api/v1/auth/social/send-code").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"provider\":\"GOOGLE\"}"))
                .andExpect(result -> assertThat(result.getResponse().getStatus()).isBetween(400, 499));
    }

    // ------------------------------------------------------------------ ayudas

    private void googleSays(GoogleIdentity identity) {
        when(verifier.verify(TOKEN)).thenReturn(identity);
    }

    private ResultActions google(String role) throws Exception {
        String body = role == null
                ? "{\"credential\":\"" + TOKEN + "\"}"
                : "{\"credential\":\"" + TOKEN + "\",\"role\":\"" + role + "\"}";
        return mockMvc.perform(post("/api/v1/auth/google").contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private JsonNode data(ResultActions result) throws Exception {
        return objectMapper.readTree(result.andReturn().getResponse().getContentAsString()).get("data");
    }
}
