package civicpulse_backend.security;

import civicpulse_backend.entity.AccountStatus;
import civicpulse_backend.entity.Department;
import civicpulse_backend.entity.Role;
import civicpulse_backend.entity.User;
import civicpulse_backend.repository.DepartmentRepository;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.FactorGrantedAuthority;
import org.springframework.security.core.session.SessionInformation;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.ClientAuthenticationMethod;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;
import org.springframework.security.oauth2.core.oidc.OidcScopes;
import org.springframework.security.oauth2.core.oidc.endpoint.OidcParameterNames;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.oauth2.server.authorization.OAuth2Authorization;
import org.springframework.security.oauth2.server.authorization.OAuth2TokenType;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClient;
import org.springframework.security.oauth2.server.authorization.context.AuthorizationServerContextHolder;
import org.springframework.security.oauth2.server.authorization.settings.AuthorizationServerSettings;
import org.springframework.security.oauth2.server.authorization.settings.ClientSettings;
import org.springframework.security.oauth2.server.authorization.token.DefaultOAuth2TokenContext;
import org.springframework.security.oauth2.server.authorization.token.JwtGenerator;

import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.util.Date;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DepartmentAuthenticationProviderTest {

    @Mock
    private DepartmentRepository departmentRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @InjectMocks
    private DepartmentAuthenticationProvider provider;

    private Department department;
    private User officialUser;

    @BeforeEach
    void setUp() {
        officialUser = new User();
        officialUser.setUserId(10L);
        officialUser.setFullName("Public Works");
        officialUser.setEmail("works@civicpulse.gov");
        officialUser.setPasswordHash("encoded-hash");
        officialUser.setRole(Role.OFFICIAL);
        officialUser.setAccountStatus(AccountStatus.ACTIVE);

        department = new Department("Public Works", "Roads", "0112223333", "works@civicpulse.gov", null);
        department.setDepartmentId(1L);
        department.setOfficialUser(officialUser);
    }

    @Test
    void authenticatesValidDepartmentOfficial() {
        when(departmentRepository.findByDepartmentNameIgnoreCase("Public Works"))
                .thenReturn(List.of(department));
        when(passwordEncoder.matches("secret123", "encoded-hash")).thenReturn(true);

        Authentication result = provider.authenticate(
                new UsernamePasswordAuthenticationToken("  Public Works ", "secret123"));

        assertTrue(result.isAuthenticated());
        assertNull(result.getCredentials());
        assertEquals("works@civicpulse.gov", result.getName());
        assertTrue(result.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_OFFICIAL")));
        assertTrue(result.getAuthorities().stream()
                .anyMatch(a -> a instanceof FactorGrantedAuthority fga
                        && FactorGrantedAuthority.PASSWORD_AUTHORITY.equals(fga.getAuthority())
                        && fga.getIssuedAt() != null));
    }

    @Test
    void rejectsNonOfficialRole() {
        officialUser.setRole(Role.ADMIN);
        when(departmentRepository.findByDepartmentNameIgnoreCase("Public Works"))
                .thenReturn(List.of(department));

        assertThrows(BadCredentialsException.class, () -> provider.authenticate(
                new UsernamePasswordAuthenticationToken("Public Works", "secret123")));
    }

    @Test
    void rejectsWrongPassword() {
        when(departmentRepository.findByDepartmentNameIgnoreCase("Public Works"))
                .thenReturn(List.of(department));
        when(passwordEncoder.matches("wrong", "encoded-hash")).thenReturn(false);

        assertThrows(BadCredentialsException.class, () -> provider.authenticate(
                new UsernamePasswordAuthenticationToken("Public Works", "wrong")));
    }

    @Test
    void rejectsInactiveOrSuspendedAccount() {
        officialUser.setAccountStatus(AccountStatus.INACTIVE);
        when(departmentRepository.findByDepartmentNameIgnoreCase("Public Works"))
                .thenReturn(List.of(department));

        assertThrows(DisabledException.class, () -> provider.authenticate(
                new UsernamePasswordAuthenticationToken("Public Works", "secret123")));
    }

    @Test
    void rejectsDepartmentWithoutLinkedOfficialUser() {
        department.setOfficialUser(null);
        when(departmentRepository.findByDepartmentNameIgnoreCase("Public Works"))
                .thenReturn(List.of(department));

        assertThrows(BadCredentialsException.class, () -> provider.authenticate(
                new UsernamePasswordAuthenticationToken("Public Works", "secret123")));
    }

    @Test
    void rejectsDuplicateDepartmentNames() {
        Department duplicate = new Department("Public Works", "Other", null, null, null);
        duplicate.setDepartmentId(2L);
        when(departmentRepository.findByDepartmentNameIgnoreCase("Public Works"))
                .thenReturn(List.of(department, duplicate));

        assertThrows(BadCredentialsException.class, () -> provider.authenticate(
                new UsernamePasswordAuthenticationToken("Public Works", "secret123")));
    }

    @Test
    void generatesOidcIdTokenAndAccessTokenWithoutNullAuthenticationTime() throws Exception {
        when(departmentRepository.findByDepartmentNameIgnoreCase("Public Works"))
                .thenReturn(List.of(department));
        when(passwordEncoder.matches("secret123", "encoded-hash")).thenReturn(true);

        Authentication authResult = provider.authenticate(
                new UsernamePasswordAuthenticationToken("Public Works", "secret123"));

        KeyPairGenerator keyPairGenerator = KeyPairGenerator.getInstance("RSA");
        keyPairGenerator.initialize(2048);
        KeyPair keyPair = keyPairGenerator.generateKeyPair();
        RSAKey rsaKey = new RSAKey.Builder((RSAPublicKey) keyPair.getPublic())
                .privateKey((RSAPrivateKey) keyPair.getPrivate())
                .keyID(UUID.randomUUID().toString())
                .build();
        JwtGenerator jwtGenerator = new JwtGenerator(new NimbusJwtEncoder(new ImmutableJWKSet<>(new JWKSet(rsaKey))));

        RegisteredClient departmentClient = RegisteredClient.withId("civicpulse-department-web-client-id")
                .clientId("civicpulse-department-web-client")
                .clientAuthenticationMethod(ClientAuthenticationMethod.NONE)
                .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
                .redirectUri("http://127.0.0.1:5174/oauth2/callback")
                .scope(OidcScopes.OPENID)
                .scope(OidcScopes.PROFILE)
                .clientSettings(ClientSettings.builder().requireProofKey(true).build())
                .build();

        AuthorizationServerSettings settings = AuthorizationServerSettings.builder()
                .issuer("https://civicpulse-backend-cezi.onrender.com")
                .build();
        AuthorizationServerContextHolder.setContext(new org.springframework.security.oauth2.server.authorization.context.AuthorizationServerContext() {
            @Override
            public String getIssuer() {
                return settings.getIssuer();
            }

            @Override
            public AuthorizationServerSettings getAuthorizationServerSettings() {
                return settings;
            }
        });

        try {
            OAuth2AuthorizationRequest authRequest = OAuth2AuthorizationRequest.authorizationCode()
                    .authorizationUri("https://civicpulse-backend-cezi.onrender.com/oauth2/authorize")
                    .clientId("civicpulse-department-web-client")
                    .redirectUri("http://127.0.0.1:5174/oauth2/callback")
                    .scopes(Set.of(OidcScopes.OPENID, OidcScopes.PROFILE))
                    .state("test-state")
                    .build();

            OAuth2Authorization authorization = OAuth2Authorization.withRegisteredClient(departmentClient)
                    .principalName(authResult.getName())
                    .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
                    .authorizedScopes(Set.of(OidcScopes.OPENID, OidcScopes.PROFILE))
                    .attribute(OAuth2AuthorizationRequest.class.getName(), authRequest)
                    .build();

            DefaultOAuth2TokenContext idTokenContext = DefaultOAuth2TokenContext.builder()
                    .registeredClient(departmentClient)
                    .principal(authResult)
                    .authorization(authorization)
                    .authorizationServerContext(AuthorizationServerContextHolder.getContext())
                    .authorizedScopes(Set.of(OidcScopes.OPENID, OidcScopes.PROFILE))
                    .tokenType(new OAuth2TokenType(OidcParameterNames.ID_TOKEN))
                    .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
                    .put(SessionInformation.class,
                            new SessionInformation(authResult.getPrincipal(), "test-session-id", new Date()))
                    .build();

            Jwt idToken = jwtGenerator.generate(idTokenContext);
            assertNotNull(idToken);
            assertEquals("works@civicpulse.gov", idToken.getSubject());
            assertEquals("test-session-id", idToken.getClaim("sid"));
            assertNotNull(idToken.getClaim("auth_time"));

            DefaultOAuth2TokenContext accessTokenContext = DefaultOAuth2TokenContext.builder()
                    .registeredClient(departmentClient)
                    .principal(authResult)
                    .authorizationServerContext(AuthorizationServerContextHolder.getContext())
                    .authorizedScopes(Set.of(OidcScopes.OPENID, OidcScopes.PROFILE))
                    .tokenType(OAuth2TokenType.ACCESS_TOKEN)
                    .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
                    .build();

            Jwt accessToken = jwtGenerator.generate(accessTokenContext);
            assertNotNull(accessToken);
            assertEquals("works@civicpulse.gov", accessToken.getSubject());
        } finally {
            AuthorizationServerContextHolder.resetContext();
        }
    }
}
