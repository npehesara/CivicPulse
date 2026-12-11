package civicpulse_backend.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.http.MediaType;
import org.springframework.security.web.savedrequest.SavedRequest;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseBody;
import org.springframework.web.util.HtmlUtils;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

/**
 * Serves the CivicPulse Department Portal OAuth login page hosted by Spring Boot.
 * Authenticates via Department Name + Password through /department/login.
 */
@Controller
public class DepartmentLoginViewController {

    @GetMapping(value = "/department/login", produces = MediaType.TEXT_HTML_VALUE)
    @ResponseBody
    public String renderDepartmentLoginPage(
            @RequestParam(value = "error", required = false) String error,
            @RequestParam(value = "logout", required = false) String logout,
            @RequestParam(value = "return_to", required = false) String returnTo,
            HttpServletRequest request) {

        String effectiveReturnTo = returnTo;
        if (effectiveReturnTo == null || effectiveReturnTo.isBlank()) {
            HttpSession session = request.getSession(false);
            if (session != null) {
                effectiveReturnTo = (String) session.getAttribute("OAUTH_AUTHORIZATION_REQUEST_URL");
                if (effectiveReturnTo == null) {
                    SavedRequest savedReq =
                            (SavedRequest) session.getAttribute("SPRING_SECURITY_SAVED_REQUEST");
                    if (savedReq != null) {
                        effectiveReturnTo = savedReq.getRedirectUrl();
                    }
                }
            }
        }

        if (effectiveReturnTo != null && effectiveReturnTo.contains("/oauth2/authorize")) {
            HttpSession session = request.getSession(true);
            session.setAttribute("OAUTH_AUTHORIZATION_REQUEST_URL", effectiveReturnTo);
        }

        String returnToField = (effectiveReturnTo != null && effectiveReturnTo.contains("/oauth2/authorize"))
                ? "<input type=\"hidden\" name=\"return_to\" value=\""
                        + HtmlUtils.htmlEscape(effectiveReturnTo) + "\" />\n"
                : "";

        String formAction = (effectiveReturnTo != null && effectiveReturnTo.contains("/oauth2/authorize"))
                ? "/department/login?return_to="
                        + HtmlUtils.htmlEscape(URLEncoder.encode(effectiveReturnTo, StandardCharsets.UTF_8))
                : "/department/login";

        String formTag = "<form id=\"department-login-form\" method=\"post\" action=\"" + formAction + "\" novalidate>";

        String errorBanner = (error != null) ? """
            <div class="alert alert-error" role="alert">
                <svg class="alert-icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                    <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.28 7.22a.75.75 0 00-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 101.06 1.06L10 11.06l1.72 1.72a.75.75 0 101.06-1.06L11.06 10l1.72-1.72a.75.75 0 00-1.06-1.06L10 8.94 8.28 7.22z" clip-rule="evenodd" />
                </svg>
                <span>Invalid department name or password, or account is not authorized for the Department Portal.</span>
            </div>
        """ : "";

        String logoutBanner = (logout != null) ? """
            <div class="alert alert-success" role="alert">
                <svg class="alert-icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                    <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z" clip-rule="evenodd" />
                </svg>
                <span>You have been signed out of the Department Portal.</span>
            </div>
        """ : "";

        return """
            <!DOCTYPE html>
            <html lang="en">
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <title>Department Portal Sign In &middot; CivicPulse</title>
                <link rel="preconnect" href="https://fonts.googleapis.com">
                <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
                <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
                <style>
                    *, *::before, *::after {
                        box-sizing: border-box;
                        margin: 0;
                        padding: 0;
                    }
                    body {
                        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
                        background: linear-gradient(160deg, #F0FDFA 0%, #F8FAFC 50%, #EEF2FF 100%);
                        color: #0F172A;
                        min-height: 100vh;
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        justify-content: center;
                        padding: 24px 16px;
                    }
                    .login-card {
                        background: #FFFFFF;
                        border: 1px solid #E2E8F0;
                        border-radius: 20px;
                        box-shadow: 0 14px 30px -8px rgba(15, 118, 110, 0.10), 0 8px 12px -6px rgba(15, 23, 42, 0.05);
                        width: 100%;
                        max-width: 440px;
                        padding: 40px 32px;
                    }
                    .brand-header {
                        text-align: center;
                        margin-bottom: 28px;
                    }
                    .brand-pill {
                        display: inline-flex;
                        align-items: center;
                        gap: 6px;
                        padding: 5px 12px;
                        border-radius: 9999px;
                        background-color: #CCFBF1;
                        color: #0F766E;
                        font-size: 12px;
                        font-weight: 600;
                        letter-spacing: 0.03em;
                        text-transform: uppercase;
                        margin-bottom: 14px;
                    }
                    .logo-badge {
                        width: 56px;
                        height: 56px;
                        background: linear-gradient(135deg, #0F766E 0%, #115E59 100%);
                        border-radius: 16px;
                        display: inline-flex;
                        align-items: center;
                        justify-content: center;
                        margin-bottom: 14px;
                        box-shadow: 0 8px 16px -4px rgba(15, 118, 110, 0.35);
                    }
                    .logo-icon {
                        width: 28px;
                        height: 28px;
                        color: #FFFFFF;
                    }
                    .brand-title {
                        font-size: 24px;
                        font-weight: 700;
                        color: #0F172A;
                        letter-spacing: -0.025em;
                        margin-bottom: 6px;
                    }
                    .brand-subtitle {
                        font-size: 14px;
                        color: #475569;
                        line-height: 1.5;
                    }
                    .alert {
                        display: flex;
                        align-items: flex-start;
                        gap: 10px;
                        padding: 12px 14px;
                        border-radius: 12px;
                        font-size: 13.5px;
                        font-weight: 500;
                        line-height: 1.45;
                        margin-bottom: 20px;
                    }
                    .alert-error {
                        background-color: #FEF2F2;
                        border: 1px solid #FCA5A5;
                        color: #DC2626;
                    }
                    .alert-success {
                        background-color: #F0FDF4;
                        border: 1px solid #86EFAC;
                        color: #16A34A;
                    }
                    .alert-icon {
                        width: 18px;
                        height: 18px;
                        flex-shrink: 0;
                        margin-top: 1px;
                    }
                    .form-group {
                        margin-bottom: 18px;
                    }
                    .form-label {
                        display: block;
                        font-size: 13.5px;
                        font-weight: 600;
                        color: #0F172A;
                        margin-bottom: 7px;
                    }
                    .input-wrapper {
                        position: relative;
                        display: flex;
                        align-items: center;
                    }
                    .form-input {
                        width: 100%;
                        padding: 12px 14px;
                        font-size: 15px;
                        font-family: inherit;
                        color: #0F172A;
                        background: #FFFFFF;
                        border: 1.5px solid #E2E8F0;
                        border-radius: 12px;
                        outline: none;
                        transition: border-color 0.2s ease, box-shadow 0.2s ease;
                    }
                    .form-input.has-toggle {
                        padding-right: 46px;
                    }
                    .form-input::placeholder {
                        color: #94A3B8;
                    }
                    .form-input:focus {
                        border-color: #0F766E;
                        box-shadow: 0 0 0 3.5px rgba(15, 118, 110, 0.15);
                    }
                    .form-input.is-invalid {
                        border-color: #DC2626;
                    }
                    .form-input.is-invalid:focus {
                        box-shadow: 0 0 0 3.5px rgba(220, 38, 38, 0.14);
                    }
                    .toggle-password-btn {
                        position: absolute;
                        right: 10px;
                        top: 50%;
                        transform: translateY(-50%);
                        background: transparent;
                        border: none;
                        color: #64748B;
                        cursor: pointer;
                        padding: 6px;
                        border-radius: 8px;
                        display: inline-flex;
                        align-items: center;
                        justify-content: center;
                        transition: color 0.15s ease, background-color 0.15s ease;
                    }
                    .toggle-password-btn:hover {
                        color: #0F172A;
                        background-color: #F1F5F9;
                    }
                    .toggle-password-btn:focus-visible {
                        outline: 2px solid #0F766E;
                        outline-offset: 2px;
                    }
                    .toggle-icon {
                        width: 19px;
                        height: 19px;
                    }
                    .field-error {
                        display: none;
                        margin-top: 6px;
                        font-size: 12.5px;
                        font-weight: 500;
                        color: #DC2626;
                    }
                    .field-error.visible {
                        display: block;
                    }
                    .btn-submit {
                        width: 100%;
                        padding: 13px;
                        font-size: 15px;
                        font-weight: 600;
                        font-family: inherit;
                        color: #FFFFFF;
                        background-color: #0F766E;
                        border: none;
                        border-radius: 12px;
                        cursor: pointer;
                        display: inline-flex;
                        align-items: center;
                        justify-content: center;
                        gap: 8px;
                        transition: background-color 0.2s ease, transform 0.1s ease, box-shadow 0.2s ease;
                        box-shadow: 0 4px 12px rgba(15, 118, 110, 0.25);
                        margin-top: 8px;
                    }
                    .btn-submit:hover {
                        background-color: #0D9488;
                    }
                    .btn-submit:active {
                        transform: scale(0.99);
                    }
                    .btn-icon {
                        width: 17px;
                        height: 17px;
                    }
                    .security-footer {
                        margin-top: 24px;
                        padding-top: 18px;
                        border-top: 1px solid #F1F5F9;
                        text-align: center;
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        gap: 6px;
                        font-size: 12px;
                        color: #64748B;
                    }
                    .security-row {
                        display: inline-flex;
                        align-items: center;
                        gap: 6px;
                        font-weight: 500;
                    }
                    .security-icon {
                        width: 14px;
                        height: 14px;
                        color: #0F766E;
                    }
                    .provision-note {
                        font-size: 11.5px;
                        color: #94A3B8;
                    }
                    @media (max-width: 480px) {
                        .login-card {
                            padding: 28px 20px;
                            border-radius: 16px;
                        }
                        .brand-title {
                            font-size: 21px;
                        }
                    }
                </style>
            </head>
            <body>
                <main class="login-card">
                    <div class="brand-header">
                        <div>
                            <div class="logo-badge" aria-hidden="true">
                                <svg class="logo-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M3 21h18"/>
                                    <path d="M5 21V7l8-4v18"/>
                                    <path d="M19 21V11l-6-4"/>
                                    <path d="M9 9v.01"/>
                                    <path d="M9 12v.01"/>
                                    <path d="M9 15v.01"/>
                                    <path d="M9 18v.01"/>
                                </svg>
                            </div>
                        </div>
                        <span class="brand-pill">CivicPulse Official</span>
                        <h1 class="brand-title">Department Portal</h1>
                        <p class="brand-subtitle">Sign in with your assigned department credentials to manage and resolve civic issues.</p>
                    </div>

                    """ + errorBanner + logoutBanner + """

                    """ + formTag + """
                        """ + returnToField + """
                        <div class="form-group">
                            <label class="form-label" for="departmentName">Department Name</label>
                            <div class="input-wrapper">
                                <input
                                    class="form-input"
                                    type="text"
                                    id="departmentName"
                                    name="departmentName"
                                    placeholder="e.g., Public Works"
                                    required
                                    autofocus
                                    autocomplete="organization"
                                />
                            </div>
                            <div id="departmentName-error" class="field-error" role="alert">
                                Please enter your department name.
                            </div>
                        </div>

                        <div class="form-group">
                            <label class="form-label" for="password">Password</label>
                            <div class="input-wrapper">
                                <input
                                    class="form-input has-toggle"
                                    type="password"
                                    id="password"
                                    name="password"
                                    placeholder="&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;"
                                    required
                                    autocomplete="current-password"
                                />
                                <button
                                    type="button"
                                    id="toggle-password"
                                    class="toggle-password-btn"
                                    aria-label="Show password"
                                    aria-pressed="false"
                                >
                                    <svg id="eye-open" class="toggle-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                        <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/>
                                        <circle cx="12" cy="12" r="3"/>
                                    </svg>
                                    <svg id="eye-closed" class="toggle-icon" style="display:none;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                        <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/>
                                        <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/>
                                        <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/>
                                        <line x1="2" x2="22" y1="2" y2="22"/>
                                    </svg>
                                </button>
                            </div>
                            <div id="password-error" class="field-error" role="alert">
                                Please enter your password.
                            </div>
                        </div>

                        <button type="submit" class="btn-submit">
                            <svg class="btn-icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                                <path fill-rule="evenodd" d="M10 1a4.5 4.5 0 00-4.5 4.5V9H5a2 2 0 00-2 2v6a2 2 0 002 2h10a2 2 0 002-2v-6a2 2 0 00-2-2h-.5V5.5A4.5 4.5 0 0010 1zm3 8V5.5a3 3 0 10-6 0V9h6z" clip-rule="evenodd" />
                            </svg>
                            <span>Sign In</span>
                        </button>
                    </form>

                    <footer class="security-footer">
                        <div class="security-row">
                            <svg class="security-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                            </svg>
                            <span>Secured by OAuth 2.1 &middot; PKCE enabled</span>
                        </div>
                        <span class="provision-note">Department accounts are provisioned by your CivicPulse Administrator.</span>
                    </footer>
                </main>

                <script>
                    (function () {
                        var form = document.getElementById('department-login-form');
                        var deptInput = document.getElementById('departmentName');
                        var pwdInput = document.getElementById('password');
                        var deptErr = document.getElementById('departmentName-error');
                        var pwdErr = document.getElementById('password-error');
                        var toggleBtn = document.getElementById('toggle-password');
                        var eyeOpen = document.getElementById('eye-open');
                        var eyeClosed = document.getElementById('eye-closed');

                        toggleBtn.addEventListener('click', function () {
                            var isHidden = pwdInput.type === 'password';
                            pwdInput.type = isHidden ? 'text' : 'password';
                            toggleBtn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
                            toggleBtn.setAttribute('aria-pressed', isHidden ? 'true' : 'false');
                            eyeOpen.style.display = isHidden ? 'none' : 'block';
                            eyeClosed.style.display = isHidden ? 'block' : 'none';
                        });

                        function validateField(input, errEl) {
                            var valid = input.value.trim().length > 0;
                            input.classList.toggle('is-invalid', !valid);
                            errEl.classList.toggle('visible', !valid);
                            return valid;
                        }

                        deptInput.addEventListener('input', function () {
                            if (deptInput.classList.contains('is-invalid')) {
                                validateField(deptInput, deptErr);
                            }
                        });

                        pwdInput.addEventListener('input', function () {
                            if (pwdInput.classList.contains('is-invalid')) {
                                validateField(pwdInput, pwdErr);
                            }
                        });

                        form.addEventListener('submit', function (event) {
                            var deptOk = validateField(deptInput, deptErr);
                            var pwdOk = validateField(pwdInput, pwdErr);
                            if (!deptOk || !pwdOk) {
                                event.preventDefault();
                                if (!deptOk) {
                                    deptInput.focus();
                                } else {
                                    pwdInput.focus();
                                }
                            }
                        });
                    })();
                </script>
            </body>
            </html>
        """;
    }
}
