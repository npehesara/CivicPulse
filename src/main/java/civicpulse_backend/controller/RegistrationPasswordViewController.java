package civicpulse_backend.controller;

import civicpulse_backend.service.PendingRegistrationService;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseBody;

import java.util.Map;

@Controller
public class RegistrationPasswordViewController {

    private final PendingRegistrationService pendingRegistrationService;

    public RegistrationPasswordViewController(PendingRegistrationService pendingRegistrationService) {
        this.pendingRegistrationService = pendingRegistrationService;
    }

    public static class CompleteRegistrationPayload {
        private String ticket;
        private String password;
        private String confirmPassword;

        public String getTicket() { return ticket; }
        public void setTicket(String ticket) { this.ticket = ticket; }
        public String getPassword() { return password; }
        public void setPassword(String password) { this.password = password; }
        public String getConfirmPassword() { return confirmPassword; }
        public void setConfirmPassword(String confirmPassword) { this.confirmPassword = confirmPassword; }
    }

    @GetMapping(value = "/account/register-password", produces = MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<String> registerPasswordPage(@RequestParam(value = "ticket", required = false) String ticket) {
        boolean valid = pendingRegistrationService.isTicketValid(ticket);
        String html = """
                <!DOCTYPE html>
                <html lang="en">
                <head>
                  <meta charset="UTF-8" />
                  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
                  <meta name="referrer" content="no-referrer" />
                  <title>CivicPulse - Set Account Password</title>
                  <style>
                    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
                    body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #f1f5f9; padding: 16px; color: #0f172a; }
                    .card { width: 100%; max-width: 430px; background: #ffffff; border-radius: 16px; padding: 28px; box-shadow: 0 10px 25px rgba(15, 23, 42, 0.08); border: 1px solid #e2e8f0; }
                    .brand { display: flex; align-items: center; gap: 10px; margin-bottom: 18px; }
                    .badge { width: 38px; height: 38px; border-radius: 10px; background: #0f766e; color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 18px; }
                    h1 { font-size: 20px; margin: 0; color: #0f172a; }
                    .subtitle { font-size: 13px; color: #64748b; margin: 2px 0 0; }
                    label { display: block; font-size: 13px; font-weight: 600; margin-bottom: 6px; color: #334155; }
                    .input-wrap { position: relative; margin-bottom: 14px; }
                    input { width: 100%; padding: 11px 44px 11px 12px; border: 1px solid #cbd5e1; border-radius: 10px; font-size: 14px; outline: none; }
                    input:focus { border-color: #0f766e; }
                    .toggle-btn { position: absolute; right: 10px; top: 50%; transform: translateY(-50%); background: none; border: none; color: #475569; font-size: 12px; font-weight: 600; cursor: pointer; }
                    .submit-btn { width: 100%; padding: 12px; border: none; border-radius: 10px; background: #0f766e; color: #fff; font-size: 15px; font-weight: 700; cursor: pointer; margin-top: 6px; text-decoration: none; display: inline-block; text-align: center; }
                    .submit-btn:disabled { opacity: 0.6; cursor: not-allowed; }
                    .alert { padding: 12px; border-radius: 10px; font-size: 13px; margin-bottom: 16px; display: none; line-height: 1.45; }
                    .alert.error { display: block; background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; }
                    .alert.success { display: block; background: #f0fdf4; color: #15803d; border: 1px solid #bbf7d0; }
                    .hint { font-size: 12px; color: #64748b; margin-bottom: 14px; line-height: 1.4; }
                  </style>
                </head>
                <body>
                  <div class="card">
                    <div class="brand">
                      <div class="badge">CP</div>
                      <div>
                        <h1>CivicPulse</h1>
                        <div class="subtitle">Set a password to create your citizen account</div>
                      </div>
                    </div>
                    <div id="alertBox" class="alert"></div>
                    <form id="registerForm" style="display:none;">
                      <label for="password">Password</label>
                      <div class="input-wrap">
                        <input id="password" type="password" minlength="8" maxlength="100" required placeholder="At least 8 characters" />
                        <button type="button" class="toggle-btn" onclick="toggleVis('password', this)">Show</button>
                      </div>
                      <label for="confirmPassword">Confirm Password</label>
                      <div class="input-wrap">
                        <input id="confirmPassword" type="password" minlength="8" maxlength="100" required placeholder="Re-enter password" />
                        <button type="button" class="toggle-btn" onclick="toggleVis('confirmPassword', this)">Show</button>
                      </div>
                      <div class="hint">Requirements: 8-100 characters, non-whitespace only.</div>
                      <button id="submitBtn" class="submit-btn" type="submit">Create Account</button>
                    </form>
                    <div id="returnBox" style="display:none; margin-top: 12px;">
                      <a id="returnLink" class="submit-btn" href="civicpulse://registration-complete">Return to CivicPulse App</a>
                    </div>
                  </div>
                  <script>
                    const params = new URLSearchParams(window.location.search);
                    const ticket = params.get('ticket') || '';
                    if (ticket && window.history && window.history.replaceState) {
                      window.history.replaceState({}, document.title, '/account/register-password');
                    }
                    const isInitiallyValid = __VALID__;
                    const alertBox = document.getElementById('alertBox');
                    const registerForm = document.getElementById('registerForm');
                    const submitBtn = document.getElementById('submitBtn');
                    const returnBox = document.getElementById('returnBox');
                    const returnLink = document.getElementById('returnLink');

                    function showAlert(type, msg) {
                      alertBox.className = 'alert ' + type;
                      alertBox.textContent = msg;
                    }

                    function toggleVis(id, btn) {
                      const el = document.getElementById(id);
                      const isPass = el.type === 'password';
                      el.type = isPass ? 'text' : 'password';
                      btn.textContent = isPass ? 'Hide' : 'Show';
                    }

                    if (!isInitiallyValid || !ticket) {
                      showAlert('error', 'This registration session is invalid or has expired. Please return to the CivicPulse app and try again.');
                    } else {
                      registerForm.style.display = 'block';
                    }

                    registerForm.addEventListener('submit', async (e) => {
                      e.preventDefault();
                      const password = document.getElementById('password').value;
                      const confirmPassword = document.getElementById('confirmPassword').value;

                      if (!password.trim() || password.length < 8) {
                        showAlert('error', 'Password must be at least 8 non-whitespace characters.');
                        return;
                      }
                      if (password !== confirmPassword) {
                        showAlert('error', 'Password and confirm password do not match.');
                        return;
                      }

                      submitBtn.disabled = true;
                      submitBtn.textContent = 'Creating Account...';
                      try {
                        const res = await fetch('/account/register-password/submit', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ ticket, password, confirmPassword })
                        });
                        const data = await res.json().catch(() => ({}));
                        if (!res.ok) {
                          showAlert('error', data.message || 'Unable to create account. Please check your password and try again.');
                          submitBtn.disabled = false;
                          submitBtn.textContent = 'Create Account';
                          return;
                        }
                        registerForm.style.display = 'none';
                        const deepLink = data.deepLink || 'civicpulse://registration-complete';
                        returnLink.href = deepLink;
                        returnBox.style.display = 'block';
                        showAlert('success', data.message || 'Account created successfully! Please return to the CivicPulse app and sign in.');
                        setTimeout(() => { window.location.href = deepLink; }, 900);
                      } catch (err) {
                        showAlert('error', 'Network error while creating your account.');
                        submitBtn.disabled = false;
                        submitBtn.textContent = 'Create Account';
                      }
                    });
                  </script>
                </body>
                </html>
                """.replace("__VALID__", String.valueOf(valid));

        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .header("Pragma", "no-cache")
                .header("Referrer-Policy", "no-referrer")
                .body(html);
    }

    @PostMapping(value = "/account/register-password/submit", produces = MediaType.APPLICATION_JSON_VALUE)
    @ResponseBody
    public ResponseEntity<Map<String, String>> submitRegistrationPassword(
            @RequestBody CompleteRegistrationPayload payload) {
        pendingRegistrationService.completeRegistration(
                payload.getTicket(),
                payload.getPassword(),
                payload.getConfirmPassword()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "message", "Account created successfully! Return to the CivicPulse app to sign in.",
                "deepLink", "civicpulse://registration-complete"
        ));
    }
}
