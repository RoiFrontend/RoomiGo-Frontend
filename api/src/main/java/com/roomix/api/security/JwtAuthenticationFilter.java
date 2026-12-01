package com.roomix.api.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Set;

/**
 * Autentica con el JWT del encabezado {@code Authorization: Bearer} (Swagger, scripts) o, si no viene, con el de la
 * cookie de sesión del navegador ({@link SessionCookie}).
 *
 * <p>Con la cookie, las escrituras deben traer {@code X-Requested-With}: un formulario de otro sitio no puede ponerlo
 * y un {@code fetch} de otro origen necesitaría un permiso CORS que no tiene. Es una segunda barrera contra CSRF,
 * además de {@code SameSite=Lax}. Sin ese encabezado, la petición sigue como anónima.</p>
 */
@Component
@RequiredArgsConstructor
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    static final String CSRF_HEADER = "X-Requested-With";
    private static final Set<String> SAFE_METHODS = Set.of("GET", "HEAD", "OPTIONS");

    private final JwtTokenProvider tokenProvider;
    private final CustomUserDetailsService userDetailsService;
    private final SessionCookie sessionCookie;

    /**
     * Las rutas de acceso son públicas y no usan la sesión: no se valida la anterior (la cookie también llega ahí)
     * para no consultar al usuario en cada ingreso.
     */
    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return request.getRequestURI().startsWith(request.getContextPath() + "/api/v1/auth/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {

        String token = getJwtFromRequest(request);

        if (StringUtils.hasText(token) && tokenProvider.validateToken(token)) {
            String username = tokenProvider.getUsernameFromJWT(token);

            UserDetails userDetails = userDetailsService.loadUserByUsername(username);
            // Token anterior a un cambio de contraseña: se ignora (la petición sigue como anónima).
            if (userDetails instanceof RoomixUserDetails details
                    && !details.acceptsTokenIssuedAt(tokenProvider.getIssuedAt(token))) {
                filterChain.doFilter(request, response);
                return;
            }
            UsernamePasswordAuthenticationToken authenticationToken = new UsernamePasswordAuthenticationToken(
                    userDetails,
                    null,
                    userDetails.getAuthorities()
            );

            authenticationToken.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
            SecurityContextHolder.getContext().setAuthentication(authenticationToken);
        }

        filterChain.doFilter(request, response);
    }

    private String getJwtFromRequest(HttpServletRequest request) {
        String bearerToken = request.getHeader("Authorization");
        if (StringUtils.hasText(bearerToken) && bearerToken.startsWith("Bearer ")) {
            return bearerToken.substring(7);
        }
        boolean safe = SAFE_METHODS.contains(request.getMethod());
        if (!safe && !StringUtils.hasText(request.getHeader(CSRF_HEADER))) {
            return null;
        }
        return sessionCookie.read(request);
    }
}