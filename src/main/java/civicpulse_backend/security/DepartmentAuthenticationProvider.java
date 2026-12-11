package civicpulse_backend.security;

import civicpulse_backend.entity.AccountStatus;
import civicpulse_backend.entity.Department;
import civicpulse_backend.entity.Role;
import civicpulse_backend.entity.User;
import civicpulse_backend.repository.DepartmentRepository;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.FactorGrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collections;
import java.util.List;

/**
 * Authenticates Department Portal logins using Department Name + Password,
 * resolving strictly the linked {@link User} and enforcing the {@link Role#OFFICIAL} role.
 */
@Component
public class DepartmentAuthenticationProvider implements AuthenticationProvider {

    private final DepartmentRepository departmentRepository;
    private final PasswordEncoder passwordEncoder;

    public DepartmentAuthenticationProvider(DepartmentRepository departmentRepository,
                                            PasswordEncoder passwordEncoder) {
        this.departmentRepository = departmentRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional(readOnly = true)
    public Authentication authenticate(Authentication authentication) throws AuthenticationException {
        String departmentName = authentication.getName();
        String rawPassword = authentication.getCredentials() != null
                ? authentication.getCredentials().toString()
                : null;

        if (departmentName == null || departmentName.trim().isEmpty()
                || rawPassword == null || rawPassword.isEmpty()) {
            throw new BadCredentialsException("Department name and password are required");
        }

        List<Department> matches = departmentRepository.findByDepartmentNameIgnoreCase(departmentName.trim());
        if (matches.size() != 1) {
            throw new BadCredentialsException("Invalid department name or password");
        }

        Department department = matches.get(0);
        User user = department.getOfficialUser();
        if (user == null) {
            throw new BadCredentialsException("Invalid department name or password");
        }

        if (user.getRole() != Role.OFFICIAL) {
            throw new BadCredentialsException("Account is not authorized for Department Portal");
        }

        if (user.getAccountStatus() != AccountStatus.ACTIVE) {
            throw new DisabledException("Department account is not active");
        }

        if (!passwordEncoder.matches(rawPassword, user.getPasswordHash())) {
            throw new BadCredentialsException("Invalid department name or password");
        }

        UserDetails principal = new org.springframework.security.core.userdetails.User(
                user.getEmail(),
                "",
                true,
                true,
                true,
                true,
                Collections.singletonList(new SimpleGrantedAuthority("ROLE_" + Role.OFFICIAL.name()))
        );

        List<GrantedAuthority> tokenAuthorities = List.of(
                new SimpleGrantedAuthority("ROLE_" + Role.OFFICIAL.name()),
                FactorGrantedAuthority.fromAuthority(FactorGrantedAuthority.PASSWORD_AUTHORITY)
        );

        return UsernamePasswordAuthenticationToken.authenticated(
                principal,
                null,
                tokenAuthorities
        );
    }

    @Override
    public boolean supports(Class<?> authentication) {
        return UsernamePasswordAuthenticationToken.class.isAssignableFrom(authentication);
    }
}
