package com.roomix.api.security.supabase;

import com.roomix.api.exception.UnauthorizedException;
import com.roomix.api.security.google.GoogleIdentity;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.stereotype.Component;

import java.util.Map;

/** Verifica el JWT de Supabase con sus claves públicas. Nunca usa la secret key en el navegador. */
@Component
public class SupabaseTokenVerifier {

    private final String issuer;
    private final JwtDecoder decoder;

    public SupabaseTokenVerifier(@Value("${app.supabase.url:}") String supabaseUrl) {
        String base = supabaseUrl == null ? "" : supabaseUrl.replaceAll("/+$", "");
        this.issuer = base.isBlank() ? "" : base + "/auth/v1";
        if (issuer.isBlank()) {
            this.decoder = null;
        } else {
            NimbusJwtDecoder configured = NimbusJwtDecoder
                    .withJwkSetUri(issuer + "/.well-known/jwks.json")
                    .jwsAlgorithm(SignatureAlgorithm.ES256)
                    .build();
            configured.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                    new JwtTimestampValidator(),
                    new JwtClaimValidator<String>("iss", issuer::equals),
                    new JwtClaimValidator<Object>("aud", this::authenticatedAudience)));
            this.decoder = configured;
        }
    }

    public GoogleIdentity verify(String token) {
        if (decoder == null) throw new UnauthorizedException("El acceso con Supabase no está configurado.");
        try {
            Jwt jwt = decoder.decode(token);
            Map<String, Object> metadata = jwt.getClaimAsMap("user_metadata");
            boolean verified = Boolean.TRUE.equals(jwt.getClaim("email_verified"))
                    || (metadata != null && Boolean.TRUE.equals(metadata.get("email_verified")));
            return new GoogleIdentity(jwt.getSubject(), jwt.getClaimAsString("email"), verified,
                    string(metadata, "given_name", "name"), string(metadata, "family_name"),
                    string(metadata, "avatar_url", "picture"));
        } catch (JwtException ex) {
            throw new UnauthorizedException("La sesión de Google venció o no es válida.");
        }
    }

    private boolean authenticatedAudience(Object value) {
        if (value instanceof String text) return "authenticated".equals(text);
        if (value instanceof Iterable<?> values) {
            for (Object item : values) if ("authenticated".equals(String.valueOf(item))) return true;
        }
        return false;
    }

    private static String string(Map<String, Object> source, String... keys) {
        if (source == null) return null;
        for (String key : keys) {
            Object value = source.get(key);
            if (value != null && !String.valueOf(value).isBlank()) return String.valueOf(value);
        }
        return null;
    }
}
