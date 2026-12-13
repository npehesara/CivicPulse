package civicpulse_backend.config;

import civicpulse_backend.repository.DepartmentRepository;
import civicpulse_backend.repository.UserRepository;
import civicpulse_backend.security.DepartmentAuthenticationProvider;
import civicpulse_backend.security.JwtAuthenticationEntryPoint;
import civicpulse_backend.security.JwtAuthenticationFilter;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.source.JWKSource;
import com.nimbusds.jose.proc.SecurityContext;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.ClientAuthenticationMethod;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.core.oidc.OidcScopes;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.authorization.InMemoryOAuth2AuthorizationService;
import org.springframework.security.oauth2.server.authorization.OAuth2Authorization;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationService;
import org.springframework.security.oauth2.server.authorization.OAuth2TokenType;
import org.springframework.security.oauth2.server.authorization.client.InMemoryRegisteredClientRepository;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClient;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClientRepository;
import org.springframework.security.config.annotation.web.configuration.OAuth2AuthorizationServerConfiguration;
import org.springframework.security.config.annotation.web.configurers.oauth2.server.authorization.OAuth2AuthorizationServerConfigurer;
import org.springframework.security.oauth2.server.authorization.settings.AuthorizationServerSettings;
import org.springframework.security.oauth2.server.authorization.settings.ClientSettings;
import org.springframework.security.oauth2.server.authorization.settings.TokenSettings;
import org.springframework.security.oauth2.server.authorization.token.JwtEncodingContext;
import org.springframework.security.oauth2.server.authorization.token.OAuth2TokenCustomizer;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.LoginUrlAuthenticationEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.util.matcher.MediaTypeRequestMatcher;
import org.springframework.security.web.savedrequest.HttpSessionRequestCache;
import org.springframework.security.web.savedrequest.RequestCache;
import org.springframework.web.filter.ForwardedHeaderFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.security.crypto.keygen.Base64StringKeyGenerator;
import org.springframework.security.crypto.keygen.StringKeyGenerator;
import org.springframework.security.oauth2.core.OAuth2RefreshToken;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.oauth2.server.authorization.token.DelegatingOAuth2TokenGenerator;
import org.springframework.security.oauth2.server.authorization.token.JwtGenerator;
import org.springframework.security.oauth2.server.authorization.token.OAuth2AccessTokenGenerator;
import org.springframework.security.oauth2.server.authorization.token.OAuth2TokenGenerator;
import civicpulse_backend.security.PublicClientRefreshTokenAuthenticationConverter;
import civicpulse_backend.security.PublicClientRefreshTokenAuthenticationProvider;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final JwtAuthenticationEntryPoint jwtAuthenticationEntryPoint;
    private final UserDetailsService userDetailsService;

    public SecurityConfig(JwtAuthenticationFilter jwtAuthenticationFilter,
            JwtAuthenticationEntryPoint jwtAuthenticationEntryPoint,
            UserDetailsService userDetailsService) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
        this.jwtAuthenticationEntryPoint = jwtAuthenticationEntryPoint;
        this.userDetailsService = userDetailsService;
    }

    @Bean
    public ForwardedHeaderFilter forwardedHeaderFilter() {
        return new ForwardedHeaderFilter();
    }

    @Bean
    public RequestCache requestCache() {
        HttpSessionRequestCache cache = new HttpSessionRequestCache();
        // Spring Security 6+ defaults matchingRequestParameterName to "continue",
        // meaning getRequest() returns null unless ?continue is present in the URL.
        // LoginUrlAuthenticationEntryPoint does NOT append ?continue, so POST /login
        // never carries it. Setting null restores the pre-6 behaviour: always check
        // the session, allowing SavedRequestAwareAuthenticationSuccessHandler to
        // retrieve the saved OAuth /oauth2/authorize request and redirect correctly.
        cache.setMatchingRequestParameterName(null);
        return cache;
    }

    @Bean
    public org.springframework.security.web.authentication.AuthenticationSuccessHandler authenticationSuccessHandler() {
        return (request, response, authentication) -> {
            org.springframework.security.web.savedrequest.SavedRequest savedRequest = requestCache().getRequest(request,
                    response);
            if (savedRequest == null) {
                jakarta.servlet.http.HttpSession session = request.getSession(false);
                if (session != null) {
                    savedRequest = (org.springframework.security.web.savedrequest.SavedRequest) session
                            .getAttribute("SPRING_SECURITY_SAVED_REQUEST");
                }
            }

            String redirectUrl = null;
            if (savedRequest != null) {
                redirectUrl = savedRequest.getRedirectUrl();
                requestCache().removeRequest(request, response);
            }

            jakarta.servlet.http.HttpSession session = request.getSession(false);
            if (session != null) {
                session.removeAttribute("SPRING_SECURITY_SAVED_REQUEST");
                if (redirectUrl == null || redirectUrl.equals("/") || redirectUrl.isBlank()) {
                    redirectUrl = (String) session.getAttribute("OAUTH_AUTHORIZATION_REQUEST_URL");
                }
            }

            if (redirectUrl == null || redirectUrl.equals("/") || redirectUrl.isBlank()) {
                String returnTo = request.getParameter("return_to");
                if (returnTo != null && returnTo.contains("/oauth2/authorize")) {
                    redirectUrl = returnTo;
                }
            }

            if (redirectUrl != null && redirectUrl.contains("/oauth2/authorize")) {
                if (session != null) {
                    session.removeAttribute("OAUTH_AUTHORIZATION_REQUEST_URL");
                    if (redirectUrl.contains("prompt=login") || redirectUrl.contains("prompt%3Dlogin")) {
                        session.setAttribute("PROMPT_LOGIN_SATISFIED", Boolean.TRUE);
                    }
                }
                // Normalize to relative path to prevent reverse-proxy host/scheme/port leaks
                String relativeUrl = redirectUrl.substring(redirectUrl.indexOf("/oauth2/authorize"));
                response.sendRedirect(relativeUrl);
                return;
            }

            if (redirectUrl != null && !redirectUrl.equals("/")) {
                response.sendRedirect(redirectUrl);
                return;
            }

            response.sendRedirect("/");
        };
    }

    public static final String DEPARTMENT_CLIENT_ID = "civicpulse-department-web-client";
    public static final String DEPARTMENT_LOGIN_PATH = "/department/login";
    public static final String DEFAULT_LOGIN_PATH = "/login";

    private static String resolveLoginPath(jakarta.servlet.http.HttpServletRequest request) {
        String clientId = request.getParameter("client_id");
        if (DEPARTMENT_CLIENT_ID.equals(clientId)) {
            return DEPARTMENT_LOGIN_PATH;
        }
        return DEFAULT_LOGIN_PATH;
    }

    public static class PromptLoginFilter extends org.springframework.web.filter.OncePerRequestFilter {
        private final org.springframework.security.web.savedrequest.RequestCache requestCache;

        public PromptLoginFilter(org.springframework.security.web.savedrequest.RequestCache requestCache) {
            this.requestCache = requestCache;
        }

        @Override
        protected void doFilterInternal(jakarta.servlet.http.HttpServletRequest request,
                jakarta.servlet.http.HttpServletResponse response,
                jakarta.servlet.FilterChain filterChain) throws jakarta.servlet.ServletException, java.io.IOException {
            if (request.getRequestURI() != null && request.getRequestURI().startsWith("/oauth2/authorize")) {
                String prompt = request.getParameter("prompt");
                String queryString = request.getQueryString();
                boolean isPromptLogin = (prompt != null && prompt.contains("login"))
                        || (queryString != null
                                && (queryString.contains("prompt=login") || queryString.contains("prompt%3Dlogin")));

                if (isPromptLogin) {
                    jakarta.servlet.http.HttpSession session = request.getSession(false);
                    if (session != null && Boolean.TRUE.equals(session.getAttribute("PROMPT_LOGIN_SATISFIED"))) {
                        session.removeAttribute("PROMPT_LOGIN_SATISFIED");
                    } else {
                        // Preserve the original OAuth authorization request before clearing context
                        requestCache.saveRequest(request, response);

                        String authUrl = request.getRequestURI() + (queryString != null ? "?" + queryString : "");
                        jakarta.servlet.http.HttpSession currentSession = request.getSession(true);
                        currentSession.setAttribute("OAUTH_AUTHORIZATION_REQUEST_URL", authUrl);

                        if (session != null) {
                            session.removeAttribute(
                                    org.springframework.security.web.context.HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY);
                        }
                        org.springframework.security.core.context.SecurityContextHolder.clearContext();

                        // Redirect to client-specific login page with return_to to preserve OAuth context
                        // across proxy/cookie boundaries
                        String loginPath = resolveLoginPath(request);
                        response.sendRedirect(loginPath + "?return_to="
                                + java.net.URLEncoder.encode(authUrl, java.nio.charset.StandardCharsets.UTF_8));
                        return;
                    }
                }
            }
            filterChain.doFilter(request, response);
        }
    }

    public static class OAuthLoginUrlAuthenticationEntryPoint extends LoginUrlAuthenticationEntryPoint {
        public OAuthLoginUrlAuthenticationEntryPoint(String loginFormUrl) {
            super(loginFormUrl);
        }

        @Override
        protected String determineUrlToUseForThisRequest(jakarta.servlet.http.HttpServletRequest request,
                jakarta.servlet.http.HttpServletResponse response,
                org.springframework.security.core.AuthenticationException exception) {
            String uri = request.getRequestURI();
            if (uri != null && uri.contains("/oauth2/authorize")) {
                String loginPath = resolveLoginPath(request);
                String qs = request.getQueryString();
                String fullAuthUrl = uri + (qs != null ? "?" + qs : "");
                return loginPath + "?return_to="
                        + java.net.URLEncoder.encode(fullAuthUrl, java.nio.charset.StandardCharsets.UTF_8);
            }
            return super.determineUrlToUseForThisRequest(request, response, exception);
        }
    }

    /**
     * Spring Authorization Server Filter Chain (Priority Order 1).
     * Handles standard OAuth 2.1 protocol endpoints:
     * - /oauth2/authorize (Authorization Code + PKCE)
     * - /oauth2/token (Token & Refresh Token exchange)
     * - /oauth2/jwks (Public RSA keys)
     * - /.well-known/openid-configuration
     */
    @Bean
    @Order(1)
    public SecurityFilterChain authorizationServerSecurityFilterChain(HttpSecurity http,
            RegisteredClientRepository registeredClientRepository,
            AuthorizationServerSettings authorizationServerSettings) throws Exception {
        OAuth2AuthorizationServerConfigurer authorizationServerConfigurer = new OAuth2AuthorizationServerConfigurer();

        http
                .securityMatcher(authorizationServerConfigurer.getEndpointsMatcher())
                .with(authorizationServerConfigurer, authorizationServer -> authorizationServer
                        .authorizationServerSettings(authorizationServerSettings)
                        .oidc(Customizer.withDefaults())
                        .clientAuthentication(clientAuth -> {
                            clientAuth.authenticationConverter(new PublicClientRefreshTokenAuthenticationConverter());
                            clientAuth.authenticationProvider(
                                    new PublicClientRefreshTokenAuthenticationProvider(registeredClientRepository));
                        }))
                .authorizeHttpRequests(authorize -> authorize.anyRequest().authenticated())
                .requestCache(cache -> cache.requestCache(requestCache()))
                .addFilterAfter(new PromptLoginFilter(requestCache()),
                        org.springframework.security.web.context.SecurityContextHolderFilter.class)
                .exceptionHandling(exceptions -> exceptions
                        .defaultAuthenticationEntryPointFor(
                                new OAuthLoginUrlAuthenticationEntryPoint("/login"),
                                new MediaTypeRequestMatcher(MediaType.TEXT_HTML)))
                .authenticationProvider(authenticationProvider())
                .cors(cors -> cors.configurationSource(corsConfigurationSource()));

        return http.build();
    }

    /**
     * Department Portal Login Filter Chain (Priority Order 2).
     * Handles GET/POST /department/login using Department Name + Password authentication.
     */
    @Bean
    @Order(2)
    public SecurityFilterChain departmentSecurityFilterChain(
            HttpSecurity http,
            DepartmentAuthenticationProvider departmentAuthenticationProvider) throws Exception {
        http
                .securityMatcher(DEPARTMENT_LOGIN_PATH)
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(AbstractHttpConfigurer::disable)
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(DEPARTMENT_LOGIN_PATH).permitAll()
                        .anyRequest().authenticated())
                .requestCache(cache -> cache.requestCache(requestCache()))
                .formLogin(form -> form
                        .loginPage(DEPARTMENT_LOGIN_PATH)
                        .loginProcessingUrl(DEPARTMENT_LOGIN_PATH)
                        .usernameParameter("departmentName")
                        .passwordParameter("password")
                        .permitAll()
                        .successHandler(authenticationSuccessHandler())
                        .failureHandler((request, response, exception) -> {
                            String returnTo = request.getParameter("return_to");
                            String failureUrl = DEPARTMENT_LOGIN_PATH + "?error";
                            if (returnTo != null && returnTo.contains("/oauth2/authorize")) {
                                failureUrl += "&return_to="
                                        + java.net.URLEncoder.encode(returnTo, java.nio.charset.StandardCharsets.UTF_8);
                            }
                            response.sendRedirect(failureUrl);
                        }))
                .authenticationProvider(departmentAuthenticationProvider);

        return http.build();
    }

    /**
     * Application & OAuth2 Resource Server Filter Chain (Priority Order 3).
     * Handles /api/** REST endpoints and protects them using Bearer JWT tokens.
     */
    @Bean
    @Order(3)
    public SecurityFilterChain defaultSecurityFilterChain(HttpSecurity http) throws Exception {
        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(AbstractHttpConfigurer::disable)
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.POST, "/api/auth/register", "/api/auth/login").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/territories", "/api/territories/lookup").permitAll()
                        .requestMatchers("/api/auth/**").permitAll()
                        .requestMatchers("/login", DEPARTMENT_LOGIN_PATH, "/account/change-password", "/account/change-password/submit", "/account/register-password", "/account/register-password/submit", "/account/department-password", "/account/department-password/submit", "/account/department-change-password", "/account/department-change-password/submit").permitAll()
                        .requestMatchers("/error").permitAll()
                        .requestMatchers("/oauth2/**", "/.well-known/**").permitAll()
                        .requestMatchers("/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll()
                        .anyRequest().authenticated())
                .requestCache(cache -> cache.requestCache(requestCache()))
                .formLogin(form -> form
                        .loginPage("/login")
                        .permitAll()
                        .successHandler(authenticationSuccessHandler())
                        .failureHandler((request, response, exception) -> {
                            String returnTo = request.getParameter("return_to");
                            String failureUrl = "/login?error";
                            if (returnTo != null && returnTo.contains("/oauth2/authorize")) {
                                failureUrl += "&return_to="
                                        + java.net.URLEncoder.encode(returnTo, java.nio.charset.StandardCharsets.UTF_8);
                            }
                            response.sendRedirect(failureUrl);
                        }))
                .oauth2ResourceServer(oauth2 -> oauth2
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(jwtAuthenticationConverter()))
                        .authenticationEntryPoint(jwtAuthenticationEntryPoint))
                .authenticationProvider(authenticationProvider())
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    /**
     * Registered Client Repository for OAuth 2.1.
     * Configures the Flutter mobile public client (no client_secret, PKCE
     * enforced).
     */
    @Bean
    public RegisteredClientRepository registeredClientRepository() {
        RegisteredClient mobileClient = RegisteredClient.withId("civicpulse-mobile-client-id")
                .clientId("civicpulse-mobile-client")
                .clientAuthenticationMethod(ClientAuthenticationMethod.NONE)
                .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
                .authorizationGrantType(AuthorizationGrantType.REFRESH_TOKEN)
                .redirectUri("civicpulse://oauth2redirect")
                .redirectUri("http://127.0.0.1:8080/authorized")
                .redirectUri("http://localhost:8080/authorized")
                .postLogoutRedirectUri("civicpulse://oauth2redirect")
                .scope(OidcScopes.OPENID)
                .scope(OidcScopes.PROFILE)
                .scope("offline_access")
                .scope("civicpulse.read")
                .scope("civicpulse.write")
                .clientSettings(ClientSettings.builder()
                        .requireProofKey(true)
                        .requireAuthorizationConsent(false)
                        .build())
                .tokenSettings(TokenSettings.builder()
                        .accessTokenTimeToLive(Duration.ofMinutes(15))
                        .refreshTokenTimeToLive(Duration.ofDays(30))
                        .reuseRefreshTokens(false)
                        .build())
                .build();

        RegisteredClient adminWebClient = RegisteredClient.withId("civicpulse-admin-web-client-id")
                .clientId("civicpulse-admin-web-client")
                .clientAuthenticationMethod(ClientAuthenticationMethod.NONE)
                .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
                .redirectUri("http://localhost:3000/oauth2/callback")
                .redirectUri("http://127.0.0.1:3000/oauth2/callback")
                .redirectUri("http://localhost:5173/oauth2/callback")
                .redirectUri("http://127.0.0.1:5173/oauth2/callback")
                .scope(OidcScopes.OPENID)
                .scope(OidcScopes.PROFILE)
                .scope("offline_access")
                .clientSettings(ClientSettings.builder()
                        .requireProofKey(true)
                        .requireAuthorizationConsent(false)
                        .build())
                .tokenSettings(TokenSettings.builder()
                        .accessTokenTimeToLive(Duration.ofMinutes(15))
                        .refreshTokenTimeToLive(Duration.ofDays(30))
                        .reuseRefreshTokens(false)
                        .build())
                .build();

        RegisteredClient departmentWebClient = RegisteredClient.withId("civicpulse-department-web-client-id")
                .clientId(DEPARTMENT_CLIENT_ID)
                .clientAuthenticationMethod(ClientAuthenticationMethod.NONE)
                .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
                .authorizationGrantType(AuthorizationGrantType.REFRESH_TOKEN)
                .redirectUri("http://localhost:3000/oauth2/callback")
                .redirectUri("http://127.0.0.1:3000/oauth2/callback")
                .redirectUri("http://localhost:3001/oauth2/callback")
                .redirectUri("http://127.0.0.1:3001/oauth2/callback")
                .redirectUri("http://localhost:5173/oauth2/callback")
                .redirectUri("http://127.0.0.1:5173/oauth2/callback")
                .redirectUri("http://localhost:5174/oauth2/callback")
                .redirectUri("http://127.0.0.1:5174/oauth2/callback")
                .postLogoutRedirectUri("http://localhost:3000/login")
                .postLogoutRedirectUri("http://127.0.0.1:3000/login")
                .postLogoutRedirectUri("http://localhost:3001/login")
                .postLogoutRedirectUri("http://127.0.0.1:3001/login")
                .postLogoutRedirectUri("http://localhost:5173/login")
                .postLogoutRedirectUri("http://127.0.0.1:5173/login")
                .postLogoutRedirectUri("http://localhost:5174/login")
                .postLogoutRedirectUri("http://127.0.0.1:5174/login")
                .scope(OidcScopes.OPENID)
                .scope(OidcScopes.PROFILE)
                .scope("offline_access")
                .clientSettings(ClientSettings.builder()
                        .requireProofKey(true)
                        .requireAuthorizationConsent(false)
                        .build())
                .tokenSettings(TokenSettings.builder()
                        .accessTokenTimeToLive(Duration.ofMinutes(15))
                        .refreshTokenTimeToLive(Duration.ofDays(30))
                        .reuseRefreshTokens(false)
                        .build())
                .build();

        return new InMemoryRegisteredClientRepository(mobileClient, adminWebClient, departmentWebClient);
    }

    /**
     * Customizes JWT access tokens to include CivicPulse user roles and metadata.
     */
    @Bean
    public OAuth2TokenCustomizer<JwtEncodingContext> jwtTokenCustomizer(
            UserRepository userRepository,
            DepartmentRepository departmentRepository) {
        return context -> {
            if (OAuth2TokenType.ACCESS_TOKEN.equals(context.getTokenType())) {
                Authentication principal = context.getPrincipal();
                Set<String> authorities = principal.getAuthorities().stream()
                        .map(GrantedAuthority::getAuthority)
                        .collect(Collectors.toSet());

                context.getClaims().claims(claims -> {
                    claims.put("roles", authorities);
                });

                userRepository.findByEmail(principal.getName()).ifPresent(user -> {
                    context.getClaims().claims(claims -> {
                        claims.put("userId", user.getUserId());
                        claims.put("fullName", user.getFullName());
                        claims.put("tokenVersion", user.getTokenVersion() != null ? user.getTokenVersion() : 0L);
                    });
                    departmentRepository.findByOfficialUser_UserId(user.getUserId()).ifPresent(department -> {
                        context.getClaims().claims(claims -> {
                            claims.put("departmentId", department.getDepartmentId());
                            claims.put("departmentName", department.getDepartmentName());
                        });
                    });
                });
            }
        };
    }

    /**
     * Converts OAuth2 JWT claims to Spring Security GrantedAuthority collection.
     * Maps both 'scope' -> 'SCOPE_...' and 'roles' -> 'ROLE_...'.
     */
    @Bean
    public JwtAuthenticationConverter jwtAuthenticationConverter() {
        JwtGrantedAuthoritiesConverter defaultConverter = new JwtGrantedAuthoritiesConverter();

        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(jwt -> {
            Collection<GrantedAuthority> authorities = new ArrayList<>(defaultConverter.convert(jwt));

            Object rolesClaim = jwt.getClaim("roles");
            if (rolesClaim instanceof Collection<?> rolesList) {
                for (Object role : rolesList) {
                    if (role instanceof String roleStr) {
                        if (!roleStr.startsWith("ROLE_")) {
                            authorities.add(new SimpleGrantedAuthority("ROLE_" + roleStr));
                        } else {
                            authorities.add(new SimpleGrantedAuthority(roleStr));
                        }
                    }
                }
            } else if (rolesClaim instanceof String roleStr) {
                if (!roleStr.startsWith("ROLE_")) {
                    authorities.add(new SimpleGrantedAuthority("ROLE_" + roleStr));
                } else {
                    authorities.add(new SimpleGrantedAuthority(roleStr));
                }
            }

            return authorities;
        });
        return converter;
    }

    /**
     * Generates an in-memory 2048-bit RSA Key Pair for asymmetric JWT signing in
     * development.
     */
    @Bean
    public JWKSource<SecurityContext> jwkSource() {
        RSAKey rsaKey = generateRsaKey();
        JWKSet jwkSet = new JWKSet(rsaKey);
        return (jwkSelector, securityContext) -> jwkSelector.select(jwkSet);
    }

    /**
     * Configures the OAuth2TokenGenerator supporting Access Tokens, ID Tokens, and
     * Refresh Tokens for PKCE clients.
     */
    @Bean
    public OAuth2TokenGenerator<?> tokenGenerator(JWKSource<SecurityContext> jwkSource,
            OAuth2TokenCustomizer<JwtEncodingContext> jwtTokenCustomizer) {
        NimbusJwtEncoder jwtEncoder = new NimbusJwtEncoder(jwkSource);
        JwtGenerator jwtGenerator = new JwtGenerator(jwtEncoder);
        if (jwtTokenCustomizer != null) {
            jwtGenerator.setJwtCustomizer(jwtTokenCustomizer);
        }
        OAuth2AccessTokenGenerator accessTokenGenerator = new OAuth2AccessTokenGenerator();

        StringKeyGenerator refreshTokenStringGenerator = new Base64StringKeyGenerator(
                Base64.getUrlEncoder().withoutPadding(), 96);
        OAuth2TokenGenerator<OAuth2RefreshToken> refreshTokenGenerator = context -> {
            if (!OAuth2TokenType.REFRESH_TOKEN.equals(context.getTokenType())) {
                return null;
            }
            if (context.getRegisteredClient() == null ||
                    !context.getRegisteredClient().getAuthorizationGrantTypes()
                            .contains(AuthorizationGrantType.REFRESH_TOKEN)) {
                return null;
            }
            Instant issuedAt = Instant.now();
            Duration timeToLive = context.getRegisteredClient().getTokenSettings().getRefreshTokenTimeToLive();
            Instant expiresAt = issuedAt.plus(timeToLive);
            return new OAuth2RefreshToken(refreshTokenStringGenerator.generateKey(), issuedAt, expiresAt);
        };

        return new DelegatingOAuth2TokenGenerator(jwtGenerator, accessTokenGenerator, refreshTokenGenerator);
    }

    private static RSAKey generateRsaKey() {
        KeyPair keyPair = generateKeyPair();
        RSAPublicKey publicKey = (RSAPublicKey) keyPair.getPublic();
        RSAPrivateKey privateKey = (RSAPrivateKey) keyPair.getPrivate();
        return new RSAKey.Builder(publicKey)
                .privateKey(privateKey)
                .keyUse(com.nimbusds.jose.jwk.KeyUse.SIGNATURE)
                .keyID(UUID.randomUUID().toString())
                .build();
    }

    private static KeyPair generateKeyPair() {
        try {
            KeyPairGenerator keyPairGenerator = KeyPairGenerator.getInstance("RSA");
            keyPairGenerator.initialize(2048);
            return keyPairGenerator.generateKeyPair();
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to generate RSA key pair", ex);
        }
    }

    @Bean
    public JwtDecoder jwtDecoder(JWKSource<SecurityContext> jwkSource, UserRepository userRepository) {
        NimbusJwtDecoder decoder = (NimbusJwtDecoder) OAuth2AuthorizationServerConfiguration.jwtDecoder(jwkSource);
        OAuth2TokenValidator<Jwt> tokenVersionValidator = jwt -> {
            String subject = jwt.getSubject();
            if (subject != null) {
                var userOpt = userRepository.findByEmail(subject);
                if (userOpt.isPresent()) {
                    long currentVersion = userOpt.get().getTokenVersion() != null
                            ? userOpt.get().getTokenVersion()
                            : 0L;
                    Object claim = jwt.getClaim("tokenVersion");
                    long jwtVersion = (claim instanceof Number num) ? num.longValue() : 0L;
                    if (jwtVersion != currentVersion) {
                        return OAuth2TokenValidatorResult.failure(
                                new OAuth2Error("invalid_token", "Token has been invalidated after password change", null));
                    }
                }
            }
            return OAuth2TokenValidatorResult.success();
        };
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefault(),
                tokenVersionValidator));
        return decoder;
    }

    @Bean
    public OAuth2AuthorizationService authorizationService(UserRepository userRepository) {
        InMemoryOAuth2AuthorizationService delegate = new InMemoryOAuth2AuthorizationService();
        return new OAuth2AuthorizationService() {
            @Override
            public void save(OAuth2Authorization authorization) {
                delegate.save(authorization);
            }

            @Override
            public void remove(OAuth2Authorization authorization) {
                delegate.remove(authorization);
            }

            @Override
            public OAuth2Authorization findById(String id) {
                return delegate.findById(id);
            }

            @Override
            public OAuth2Authorization findByToken(String token, OAuth2TokenType tokenType) {
                OAuth2Authorization auth = delegate.findByToken(token, tokenType);
                if (auth != null && OAuth2TokenType.REFRESH_TOKEN.equals(tokenType)) {
                    var refreshToken = auth.getRefreshToken();
                    Instant issuedAt = refreshToken != null && refreshToken.getToken() != null
                            ? refreshToken.getToken().getIssuedAt()
                            : null;
                    if (issuedAt != null && auth.getPrincipalName() != null) {
                        var userOpt = userRepository.findByEmail(auth.getPrincipalName());
                        if (userOpt.isPresent()
                                && userOpt.get().getPasswordChangedAt() != null
                                && issuedAt.isBefore(userOpt.get().getPasswordChangedAt())) {
                            delegate.remove(auth);
                            return null;
                        }
                    }
                }
                return auth;
            }
        };
    }

    @Bean
    public AuthorizationServerSettings authorizationServerSettings(
            @Value("${civicpulse.oauth2.issuer-url:${AUTH_ISSUER_URL:http://localhost:8080}}") String issuerUrl) {
        String cleanIssuerUrl = (issuerUrl != null && !issuerUrl.trim().isEmpty())
                ? issuerUrl.trim()
                : "http://localhost:8080";
        if (cleanIssuerUrl.endsWith("/")) {
            cleanIssuerUrl = cleanIssuerUrl.substring(0, cleanIssuerUrl.length() - 1);
        }
        return AuthorizationServerSettings.builder()
                .issuer(cleanIssuerUrl)
                .build();
    }

    @Bean
    public AuthenticationProvider authenticationProvider() {
        DaoAuthenticationProvider authProvider = new DaoAuthenticationProvider(userDetailsService);
        authProvider.setPasswordEncoder(passwordEncoder());
        return authProvider;
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration config) throws Exception {
        return config.getAuthenticationManager();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(List.of(
                "http://localhost:5173", "http://127.0.0.1:5173",
                "http://localhost:5174", "http://127.0.0.1:5174",
                "http://localhost:3000", "http://127.0.0.1:3000",
                "http://localhost:3001", "http://127.0.0.1:3001"));
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"));
        configuration
                .setAllowedHeaders(List.of("Authorization", "Content-Type", "X-Requested-With", "Accept", "Origin"));
        configuration.setExposedHeaders(List.of("Authorization"));

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }
}
