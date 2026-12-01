package com.roomix.api;

import com.roomix.api.entity.User;
import com.roomix.api.entity.enums.UserRole;
import com.roomix.api.payment.MercadoPagoClient;
import com.roomix.api.repository.RoleRepository;
import com.roomix.api.repository.UserRepository;
import com.roomix.api.security.SessionCookie;
import com.roomix.api.service.EmailService;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Sesión del navegador en una cookie HttpOnly: se abre al ingresar, autentica las lecturas, exige
 * {@code X-Requested-With} en las escrituras (CSRF) y se borra al cerrar sesión. El Bearer sigue valiendo.
 */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "spring.datasource.url=jdbc:h2:mem:roomix-session-cookie;MODE=PostgreSQL;DB_CLOSE_DELAY=-1")
class SessionCookieIntegrationTest {

    private static final String PASSWORD = "Clave123!";

    @Autowired private MockMvc mockMvc;
    @Autowired private RoleRepository roleRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private PasswordEncoder passwordEncoder;

    @MockitoBean private MercadoPagoClient mercadoPago;
    @MockitoBean private EmailService emailService;

    private User user;

    @BeforeEach
    void setUp() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        user = userRepository.save(User.builder().firstName("Flor").lastName("Quispe")
                .email("flor-" + suffix + "@roomix.test").password(passwordEncoder.encode(PASSWORD))
                .phone("974881209").role(roleRepository.findByName(UserRole.ROLE_TENANT).orElseThrow()).build());
    }

    @Test
    void loginSetsAnHttpOnlySessionCookie() throws Exception {
        String setCookie = login().andReturn().getResponse().getHeader(HttpHeaders.SET_COOKIE);

        assertThat(setCookie).startsWith(SessionCookie.NAME + "=")
                .contains("HttpOnly", "Secure", "SameSite=Lax", "Path=/api", "Max-Age=86400");
    }

    @Test
    void theCookieAuthenticatesReadsWithoutAnAuthorizationHeader() throws Exception {
        Cookie session = sessionFrom(login());

        call(get("/api/v1/users/me").cookie(session), null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.email").value(user.getEmail()));
        call(get("/api/v1/users/me"), null).andExpect(status().isUnauthorized());
    }

    @Test
    void writesWithTheCookieRequireTheCsrfHeader() throws Exception {
        Cookie session = sessionFrom(login());
        String body = "{\"role\":\"ROLE_OWNER\"}";

        call(put("/api/v1/users/me/role").cookie(session), body).andExpect(status().isUnauthorized());
        call(put("/api/v1/users/me/role").cookie(session).header("X-Requested-With", "XMLHttpRequest"), body)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.role").value("ROLE_OWNER"));
    }

    @Test
    void logoutExpiresTheCookie() throws Exception {
        String setCookie = call(post("/api/v1/auth/logout"), null)
                .andExpect(status().isOk())
                .andReturn().getResponse().getHeader(HttpHeaders.SET_COOKIE);

        assertThat(setCookie).startsWith(SessionCookie.NAME + "=;").contains("Max-Age=0", "HttpOnly", "Path=/api");
    }

    @Test
    void bearerTokensKeepWorkingForApiClients() throws Exception {
        String token = sessionFrom(login()).getValue();

        call(put("/api/v1/users/me/role").header("Authorization", "Bearer " + token), "{\"role\":\"ROLE_OWNER\"}")
                .andExpect(status().isOk());
    }

    private ResultActions login() throws Exception {
        return call(post("/api/v1/auth/login"), "{\"email\":\"" + user.getEmail() + "\",\"password\":\"" + PASSWORD + "\"}")
                .andExpect(status().isOk());
    }

    /** La cookie tal como la guardaría el navegador (MockMvc no conserva cookies entre peticiones). */
    private static Cookie sessionFrom(ResultActions response) {
        String header = response.andReturn().getResponse().getHeader(HttpHeaders.SET_COOKIE);
        String value = header.substring((SessionCookie.NAME + "=").length(), header.indexOf(';'));
        return new Cookie(SessionCookie.NAME, value);
    }

    private ResultActions call(MockHttpServletRequestBuilder request, String json) throws Exception {
        request.header("X-Forwarded-For", "10.1." + ThreadLocalRandom.current().nextInt(256) + "." + ThreadLocalRandom.current().nextInt(256));
        if (json != null) request.contentType(MediaType.APPLICATION_JSON).content(json);
        return mockMvc.perform(request);
    }
}
