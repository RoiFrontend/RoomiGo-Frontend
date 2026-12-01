package com.roomix.api.security;

import com.roomix.api.entity.User;
import com.roomix.api.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@RequiredArgsConstructor
public class CustomUserDetailsService implements UserDetailsService {

    private final UserRepository userRepository;

    @Override
    public UserDetails loadUserByUsername(String email) throws UsernameNotFoundException {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new UsernameNotFoundException("Usuario no encontrado con el correo: " + email));

        SimpleGrantedAuthority authority = new SimpleGrantedAuthority(user.getRole().getName().name());

        return new RoomixUserDetails(
                user.getEmail(),
                user.getPassword(),
                user.getStatus() == com.roomix.api.entity.enums.UserStatus.ACTIVE,
                List.of(authority),
                user.getPasswordChangedAt() == null ? null
                        : user.getPasswordChangedAt().atZone(java.time.ZoneId.systemDefault()).toInstant()
        );
    }
}