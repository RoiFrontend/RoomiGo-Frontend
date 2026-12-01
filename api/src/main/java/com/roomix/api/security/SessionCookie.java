package com.roomix.api.security;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.time.Duration;

/**
 * Cookie de sesión del navegador: lleva el mismo JWT que la respuesta de acceso, pero el JavaScript de la página no
 * puede leerla ({@code HttpOnly}), así que un script inyectado no puede robar la sesión.
 *
 * <ul>
 *   <li>{@code Secure}: solo viaja por HTTPS ({@code http://localhost} cuenta como seguro en los navegadores).</li>
 *   <li>{@code SameSite=Lax}: otro sitio no puede enviarla en un {@code fetch} ni en un formulario POST.</li>
 *   <li>{@code Path=/api}: no acompaña las páginas ni los archivos estáticos.</li>
 * </ul>
 *
 * <p>En producción el navegador habla con Vercel, que reenvía {@code /api} a Render: la cookie queda en el dominio
 * del sitio (primera parte), no en el de Render.</p>
 */
@Component
public class SessionCookie {

    public static final String NAME = "roomigo_session";
    static final String PATH = "/api";

    private final boolean secure;
    private final Duration maxAge;

    public SessionCookie(@Value("${app.auth.cookie-secure:true}") boolean secure,
                         @Value("${app.jwt.expiration-ms}") long expirationMs) {
        this.secure = secure;
        this.maxAge = Duration.ofMillis(expirationMs);
    }

    /** Cookie que abre la sesión con {@code token}; dura lo mismo que el JWT. */
    public String issue(String token) {
        return build(token, maxAge);
    }

    /** Cookie vacía y vencida: el navegador borra la sesión. */
    public String clear() {
        return build("", Duration.ZERO);
    }

    /** JWT de la cookie de sesión, o null si la petición no la trae. */
    public String read(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return null;
        }
        for (Cookie cookie : cookies) {
            if (NAME.equals(cookie.getName()) && StringUtils.hasText(cookie.getValue())) {
                return cookie.getValue();
            }
        }
        return null;
    }

    private String build(String value, Duration age) {
        return ResponseCookie.from(NAME, value)
                .httpOnly(true)
                .secure(secure)
                .sameSite("Lax")
                .path(PATH)
                .maxAge(age)
                .build()
                .toString();
    }
}
