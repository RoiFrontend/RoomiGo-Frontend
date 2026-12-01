package com.roomix.api;

import com.roomix.api.payment.MercadoPagoClient;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** CORS con orígenes exactos y CSP según la ruta (API frente a Swagger UI). */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "spring.datasource.url=jdbc:h2:mem:roomix-security-headers;MODE=PostgreSQL;DB_CLOSE_DELAY=-1")
class SecurityHeadersIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @MockitoBean private MercadoPagoClient mercadoPago;

    @Test
    void preflightIsAllowedOnlyForConfiguredOrigins() throws Exception {
        mockMvc.perform(options("/api/v1/rooms").header("Origin", "https://roomigo.test")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "https://roomigo.test"));

        // Antes se aceptaban *.vercel.app y localhost en cualquier puerto
        for (String origin : new String[] {"https://otra-app.vercel.app", "http://localhost:9999", "https://evil.test"}) {
            mockMvc.perform(options("/api/v1/rooms").header("Origin", origin)
                            .header("Access-Control-Request-Method", "GET"))
                    .andExpect(status().isForbidden())
                    .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
        }
    }

    @Test
    void apiResponsesUseTheStrictPolicy() throws Exception {
        String csp = mockMvc.perform(get("/health"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getHeader("Content-Security-Policy");
        assertThat(csp).startsWith("default-src 'none'").doesNotContain("unsafe-inline").contains("frame-ancestors 'none'");

        String apiCsp = mockMvc.perform(get("/api/v1/rooms"))
                .andReturn().getResponse().getHeader("Content-Security-Policy");
        assertThat(apiCsp).isEqualTo(csp);
    }

    @Test
    void swaggerUiHasItsOwnPolicyWithoutInlineScripts() throws Exception {
        String csp = mockMvc.perform(get("/swagger-ui/index.html"))
                .andReturn().getResponse().getHeader("Content-Security-Policy");
        assertThat(csp).contains("script-src 'self'").doesNotContain("script-src 'self' 'unsafe-inline'")
                .doesNotContain("https:;");
    }
}
