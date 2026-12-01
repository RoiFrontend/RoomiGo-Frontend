package com.roomix.api.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

import java.util.Set;

public class EmailDomainValidator implements ConstraintValidator<ValidEmailDomain, String> {
    private static final Set<String> ALLOWED_DOMAINS = Set.of("gmail.com", "hotmail.com", "outlook.com");
    private static final String PERUVIAN_INSTITUTIONAL_SUFFIX = ".edu.pe";

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        if (value == null || value.isBlank()) return true;
        int at = value.lastIndexOf('@');
        if (at < 1 || at == value.length() - 1) return false;
        String domain = value.substring(at + 1).trim().toLowerCase();
        return ALLOWED_DOMAINS.contains(domain)
                || domain.endsWith(PERUVIAN_INSTITUTIONAL_SUFFIX)
                && domain.length() > PERUVIAN_INSTITUTIONAL_SUFFIX.length();
    }
}
