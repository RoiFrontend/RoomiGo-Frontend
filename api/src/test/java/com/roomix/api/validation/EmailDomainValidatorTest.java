package com.roomix.api.validation;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class EmailDomainValidatorTest {

    private final EmailDomainValidator validator = new EmailDomainValidator();

    @Test
    void acceptsPeruvianInstitutionalUniversityEmail() {
        assertThat(validator.isValid("192218@unamba.edu.pe", null)).isTrue();
    }

    @Test
    void acceptsExistingPublicEmailProviders() {
        assertThat(validator.isValid("usuario@gmail.com", null)).isTrue();
        assertThat(validator.isValid("usuario@outlook.com", null)).isTrue();
    }

    @Test
    void rejectsPublicProvidersOutsideTheAllowlistAndBareSuffix() {
        assertThat(validator.isValid("usuario@yahoo.com", null)).isFalse();
        assertThat(validator.isValid("usuario@edu.pe", null)).isFalse();
    }
}
