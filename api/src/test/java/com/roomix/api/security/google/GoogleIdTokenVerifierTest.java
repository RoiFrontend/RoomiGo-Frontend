package com.roomix.api.security.google;

import com.nimbusds.jose.JOSEObjectType;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.roomix.api.exception.UnauthorizedException;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;

import java.time.Instant;
import java.util.Date;
import java.util.function.UnaryOperator;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Las mismas comprobaciones que se aplican a los tokens reales de Google, con tokens
 * firmados por una clave propia de la prueba (sin llamar a internet).
 */
class GoogleIdTokenVerifierTest {

    private static final String CLIENT_ID = "123-abc.apps.googleusercontent.com";

    private static RSAKey googleKey;
    private static RSAKey otherKey;
    private static GoogleIdTokenVerifier verifier;

    @BeforeAll
    static void setUp() throws Exception {
        googleKey = new RSAKeyGenerator(2048).keyID("google").generate();
        otherKey = new RSAKeyGenerator(2048).keyID("otra").generate();
        verifier = new GoogleIdTokenVerifier(CLIENT_ID,
                NimbusJwtDecoder.withPublicKey(googleKey.toRSAPublicKey()).build());
    }

    @Test
    void acceptsAValidTokenAndReadsTheProfile() throws Exception {
        GoogleIdentity identity = verifier.verify(token(googleKey, claims -> claims));

        assertThat(identity.subject()).isEqualTo("1098765");
        assertThat(identity.email()).isEqualTo("ana@gmail.com");
        assertThat(identity.emailVerified()).isTrue();
        assertThat(identity.givenName()).isEqualTo("Ana");
        assertThat(identity.familyName()).isEqualTo("Quispe");
        assertThat(identity.picture()).isEqualTo("https://lh3.googleusercontent.com/a/foto");
        assertThat(verifier.isEnabled()).isTrue();
    }

    @Test
    void acceptsTheIssuerWithoutHttpsAndEmailVerifiedAsText() throws Exception {
        GoogleIdentity identity = verifier.verify(token(googleKey, claims -> claims
                .issuer("accounts.google.com").claim("email_verified", "true")));
        assertThat(identity.emailVerified()).isTrue();
    }

    @Test
    void rejectsTokensForAnotherAppFromAnotherIssuerExpiredOrForged() throws Exception {
        assertRejected(token(googleKey, claims -> claims.audience("otra-app.apps.googleusercontent.com")));
        assertRejected(token(googleKey, claims -> claims.issuer("https://evil.example.com")));
        assertRejected(token(googleKey, claims -> claims
                .issueTime(Date.from(Instant.now().minusSeconds(7200)))
                .expirationTime(Date.from(Instant.now().minusSeconds(3600)))));
        assertRejected(token(otherKey, claims -> claims)); // firma que no es de Google
        assertRejected("esto-no-es-un-jwt");
    }

    @Test
    void withoutClientIdItIsDisabledAndRejectsEverything() throws Exception {
        GoogleIdTokenVerifier disabled = new GoogleIdTokenVerifier("  ",
                NimbusJwtDecoder.withPublicKey(googleKey.toRSAPublicKey()).build());
        assertThat(disabled.isEnabled()).isFalse();
        assertThatThrownBy(() -> disabled.verify(token(googleKey, claims -> claims)))
                .isInstanceOf(UnauthorizedException.class);
    }

    private static void assertRejected(String idToken) {
        assertThatThrownBy(() -> verifier.verify(idToken)).isInstanceOf(UnauthorizedException.class);
    }

    private static String token(RSAKey key, UnaryOperator<JWTClaimsSet.Builder> customize) throws Exception {
        Instant now = Instant.now();
        JWTClaimsSet.Builder claims = new JWTClaimsSet.Builder()
                .issuer("https://accounts.google.com")
                .audience(CLIENT_ID)
                .subject("1098765")
                .issueTime(Date.from(now))
                .expirationTime(Date.from(now.plusSeconds(3600)))
                .claim("email", "ana@gmail.com")
                .claim("email_verified", true)
                .claim("given_name", "Ana")
                .claim("family_name", "Quispe")
                .claim("picture", "https://lh3.googleusercontent.com/a/foto");
        SignedJWT jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256)
                .keyID(key.getKeyID()).type(JOSEObjectType.JWT).build(), customize.apply(claims).build());
        jwt.sign(new RSASSASigner(key));
        return jwt.serialize();
    }
}
