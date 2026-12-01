package com.roomix.api.security;

import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.userdetails.User;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Collection;

/**
 * Usuario autenticado con la fecha del último cambio de contraseña, para rechazar los tokens
 * emitidos antes (sesiones abiertas en otros dispositivos tras un cambio o una recuperación).
 */
public class RoomixUserDetails extends User {

    private final Instant passwordChangedAt;

    public RoomixUserDetails(String username, String password, boolean enabled,
                             Collection<? extends GrantedAuthority> authorities, Instant passwordChangedAt) {
        super(username, password, enabled, true, true, true, authorities);
        this.passwordChangedAt = passwordChangedAt;
    }

    /**
     * El token vale si se emitió después del último cambio. El {@code iat} del JWT tiene precisión de
     * segundos, así que se compara con el cambio truncado al segundo (el token nuevo, emitido en el
     * mismo segundo del cambio, sigue valiendo).
     */
    public boolean acceptsTokenIssuedAt(Instant issuedAt) {
        if (passwordChangedAt == null) return true;
        if (issuedAt == null) return false;
        return !issuedAt.isBefore(passwordChangedAt.truncatedTo(ChronoUnit.SECONDS));
    }
}
