package com.roomix.api.config;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CorsConfigTest {

    @Test
    void parsesExactOriginsAndIgnoresSpacesAndTrailingSlashes() {
        assertThat(CorsConfig.parseOrigins(" https://roomigo.vercel.app/ , http://localhost:4200,,http://localhost:4200"))
                .containsExactly("https://roomigo.vercel.app", "http://localhost:4200");
    }

    @Test
    void rejectsWildcardsAndMalformedOrigins() {
        assertThatThrownBy(() -> CorsConfig.parseOrigins("https://*.vercel.app"))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("comodines");
        assertThatThrownBy(() -> CorsConfig.parseOrigins("roomigo.vercel.app"))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> CorsConfig.parseOrigins("https://roomigo.vercel.app/api"))
                .isInstanceOf(IllegalStateException.class);
    }
}
