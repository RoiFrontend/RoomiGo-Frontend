package com.roomix.api.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.Arrays;
import java.util.List;

/**
 * CORS con una lista explícita de orígenes por entorno ({@code APP_CORS_ALLOWED_ORIGINS}, separados por comas).
 * Sin comodines: en producción solo el dominio del frontend; por defecto, el servidor de desarrollo local.
 *
 * <p>En producción el navegador habla con Vercel, que reenvía {@code /api} a Render: la petición llega con el
 * {@code Origin} del dominio de Vercel, que es el que hay que permitir.</p>
 */
@Slf4j
@Configuration
public class CorsConfig {

    @Bean
    public CorsConfigurationSource corsConfigurationSource(
            @Value("${app.cors.allowed-origins}") String allowedOrigins) {
        List<String> origins = parseOrigins(allowedOrigins);
        log.info("[CORS] Orígenes permitidos: {}", origins);

        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(origins);
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH", "HEAD"));
        configuration.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-Requested-With", "Accept"));
        configuration.setAllowCredentials(true);
        configuration.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    /** Orígenes exactos (esquema + dominio + puerto). Un comodín se rechaza al arrancar. */
    static List<String> parseOrigins(String value) {
        List<String> origins = Arrays.stream(value == null ? new String[0] : value.split(","))
                .map(String::trim)
                .map(origin -> origin.endsWith("/") ? origin.substring(0, origin.length() - 1) : origin)
                .filter(origin -> !origin.isEmpty())
                .distinct()
                .toList();
        for (String origin : origins) {
            if (origin.contains("*")) {
                throw new IllegalStateException("APP_CORS_ALLOWED_ORIGINS no admite comodines: " + origin);
            }
            if (!origin.matches("^https?://[^/\\s]+$")) {
                throw new IllegalStateException("Origen CORS no válido (usa esquema://dominio[:puerto]): " + origin);
            }
        }
        return origins;
    }
}
