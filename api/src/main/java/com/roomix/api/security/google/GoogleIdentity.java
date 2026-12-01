package com.roomix.api.security.google;

/** Datos de la persona sacados de un ID token de Google ya verificado. */
public record GoogleIdentity(
        String subject,
        String email,
        boolean emailVerified,
        String givenName,
        String familyName,
        String picture) {
}
