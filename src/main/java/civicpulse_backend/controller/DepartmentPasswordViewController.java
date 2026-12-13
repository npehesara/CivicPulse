package civicpulse_backend.controller;

import civicpulse_backend.service.DepartmentPasswordLaunchService;
import civicpulse_backend.service.DepartmentPasswordLaunchService.TicketMode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseBody;

import java.net.URI;
import java.util.LinkedHashMap;
import java.util.Map;

@Controller
public class DepartmentPasswordViewController {

    private final DepartmentPasswordLaunchService launchService;

    @Value("${civicpulse.department.login-url:${DEPARTMENT_LOGIN_URL:}}")
    private String configuredDepartmentLoginUrl = "";

    public DepartmentPasswordViewController(DepartmentPasswordLaunchService launchService) {
        this.launchService = launchService;
    }

    public static class AdminDepartmentPasswordPayload {
        private String ticket;
        private String newPassword;
        private String confirmPassword;

        public String getTicket() { return ticket; }
        public void setTicket(String ticket) { this.ticket = ticket; }
        public String getNewPassword() { return newPassword; }
        public void setNewPassword(String newPassword) { this.newPassword = newPassword; }
        public String getConfirmPassword() { return confirmPassword; }
        public void setConfirmPassword(String confirmPassword) { this.confirmPassword = confirmPassword; }
    }

    public static class DepartmentSelfChangePayload {
        private String ticket;
        private String currentPassword;
        private String newPassword;
        private String confirmPassword;

        public String getTicket() { return ticket; }
        public void setTicket(String ticket) { this.ticket = ticket; }
        public String getCurrentPassword() { return currentPassword; }
        public void setCurrentPassword(String currentPassword) { this.currentPassword = currentPassword; }
        public String getNewPassword() { return newPassword; }
        public void setNewPassword(String newPassword) { this.newPassword = newPassword; }
        public String getConfirmPassword() { return confirmPassword; }
        public void setConfirmPassword(String confirmPassword) { this.confirmPassword = confirmPassword; }
    }

    @GetMapping(value = "/account/department-password", produces = MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<String> adminDepartmentPasswordPage(
            @RequestParam(value = "ticket", required = false) String ticket) {
        boolean valid = launchService.isTicketValid(ticket, TicketMode.ADMIN_SETUP_OR_RESET);
        String html = buildHostedHtml(
                "CivicPulse - Department Password Setup",
                "Set or reset department portal password",
                "/account/department-password",
                "/account/department-password/submit",
                false,
                valid,
                "Save Department Password",
                "Password must be 8-100 non-whitespace characters.",
                "This password setup session is invalid or has expired. Please relaunch from the Admin portal.",
                ""
        );
        return noStoreResponse(html);
    }

    @PostMapping(value = "/account/department-password/submit", produces = MediaType.APPLICATION_JSON_VALUE)
    @ResponseBody
    public ResponseEntity<Map<String, String>> submitAdminDepartmentPassword(
            @RequestBody AdminDepartmentPasswordPayload payload) {
        launchService.completeAdminPasswordSetupOrReset(
                payload.getTicket(),
                payload.getNewPassword(),
                payload.getConfirmPassword()
        );
        return ResponseEntity.ok(Map.of(
                "message", "Department password saved securely. You may close this tab and return to the Admin portal."
        ));
    }

    @GetMapping(value = "/account/department-change-password", produces = MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<String> departmentChangePasswordPage(
            @RequestParam(value = "ticket", required = false) String ticket) {
        boolean valid = launchService.isTicketValid(ticket, TicketMode.DEPARTMENT_SELF_CHANGE);
        String trustedLoginUrl = resolveTrustedDepartmentLoginUrl();
        String html = buildHostedHtml(
                "CivicPulse - Change Department Password",
                "Change your department portal password",
                "/account/department-change-password",
                "/account/department-change-password/submit",
                true,
                valid,
                "Change Password",
                "Password must be 8-100 non-whitespace characters and different from your current password.",
                "This password change session is invalid or has expired. Please reopen from the Department portal.",
                trustedLoginUrl
        );
        return noStoreResponse(html);
    }

    @PostMapping(value = "/account/department-change-password/submit", produces = MediaType.APPLICATION_JSON_VALUE)
    @ResponseBody
    public ResponseEntity<Map<String, String>> submitDepartmentSelfPasswordChange(
            @RequestBody DepartmentSelfChangePayload payload) {
        launchService.completeDepartmentSelfPasswordChange(
                payload.getTicket(),
                payload.getCurrentPassword(),
                payload.getNewPassword(),
                payload.getConfirmPassword()
        );
        Map<String, String> body = new LinkedHashMap<>();
        body.put("message", "Password changed successfully. Existing sessions have been signed out. Please sign in again.");
        String trustedLoginUrl = resolveTrustedDepartmentLoginUrl();
        if (!trustedLoginUrl.isEmpty()) {
            body.put("redirectUrl", trustedLoginUrl);
        }
        return ResponseEntity.ok(body);
    }

    /**
     * Resolves the configured Department login URL only if it uses a trusted scheme/host
     * (HTTPS, or HTTP strictly for localhost/127.0.0.1). Never uses user-supplied input.
     */
    String resolveTrustedDepartmentLoginUrl() {
        if (configuredDepartmentLoginUrl == null || configuredDepartmentLoginUrl.isBlank()) {
            return "";
        }
        String candidate = configuredDepartmentLoginUrl.trim();
        try {
            URI uri = URI.create(candidate);
            String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
            String host = uri.getHost() != null ? uri.getHost().toLowerCase() : "";
            if (host.isEmpty()) {
                return "";
            }
            if ("https".equals(scheme)) {
                return uri.toString();
            }
            if ("http".equals(scheme) && ("127.0.0.1".equals(host) || "localhost".equals(host))) {
                return uri.toString();
            }
            return "";
        } catch (IllegalArgumentException ex) {
            return "";
        }
    }

    private ResponseEntity<String> noStoreResponse(String html) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .header("Pragma", "no-cache")
                .header("Referrer-Policy", "no-referrer")
                .body(html);
    }

    private String buildHostedHtml(
            String title,
            String subtitle,
            String cleanPath,
            String submitPath,
            boolean requireCurrentPassword,
            boolean initiallyValid,
            String submitLabel,
            String hintText,
            String invalidMessage,
            String redirectUrl) {
        String currentPasswordSection = requireCurrentPassword ? """
                      <label for="currentPassword">Current Password</label>
                      <div class="input-wrap">
                        <input id="currentPassword" type="password" required placeholder="Enter current password" />
                        <button type="button" class="toggle-btn" onclick="toggleVis('currentPassword', this)">Show</button>
                      </div>
                """ : "";

        return """
                <!DOCTYPE html>
                <html lang="en">
                <head>
                  <meta charset="UTF-8" />
                  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
                  <meta name="referrer" content="no-referrer" />
                  <title>__TITLE__</title>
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
                        <div class="subtitle">__SUBTITLE__</div>
                      </div>
                    </div>
                    <div id="alertBox" class="alert"></div>
                    <form id="deptForm" style="display:none;">
                      __CURRENT_SECTION__
                      <label for="newPassword">New Password</label>
                      <div class="input-wrap">
                        <input id="newPassword" type="password" minlength="8" maxlength="100" required placeholder="At least 8 characters" />
                        <button type="button" class="toggle-btn" onclick="toggleVis('newPassword', this)">Show</button>
                      </div>
                      <label for="confirmPassword">Confirm New Password</label>
                      <div class="input-wrap">
                        <input id="confirmPassword" type="password" minlength="8" maxlength="100" required placeholder="Re-enter new password" />
                        <button type="button" class="toggle-btn" onclick="toggleVis('confirmPassword', this)">Show</button>
                      </div>
                      <div class="hint">__HINT__</div>
                      <button id="submitBtn" class="submit-btn" type="submit">__SUBMIT_LABEL__</button>
                    </form>
                    <div id="redirectBox" style="display:none; margin-top: 12px;">
                      <a id="redirectLink" class="submit-btn" href="__REDIRECT_URL__">Return to Department Portal</a>
                    </div>
                  </div>
                  <script>
                    const params = new URLSearchParams(window.location.search);
                    const ticket = params.get('ticket') || '';
                    if (ticket && window.history && window.history.replaceState) {
                      window.history.replaceState({}, document.title, '__CLEAN_PATH__');
                    }
                    const isInitiallyValid = __VALID__;
                    const requireCurrent = __REQUIRE_CURRENT__;
                    const alertBox = document.getElementById('alertBox');
                    const deptForm = document.getElementById('deptForm');
                    const submitBtn = document.getElementById('submitBtn');
                    const redirectBox = document.getElementById('redirectBox');
                    const redirectLink = document.getElementById('redirectLink');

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
                      showAlert('error', '__INVALID_MSG__');
                    } else {
                      deptForm.style.display = 'block';
                    }

                    deptForm.addEventListener('submit', async (e) => {
                      e.preventDefault();
                      const currentEl = document.getElementById('currentPassword');
                      const currentPassword = currentEl ? currentEl.value : '';
                      const newPassword = document.getElementById('newPassword').value;
                      const confirmPassword = document.getElementById('confirmPassword').value;

                      if (!newPassword.trim() || newPassword.length < 8) {
                        showAlert('error', 'Password must be at least 8 non-whitespace characters.');
                        return;
                      }
                      if (newPassword !== confirmPassword) {
                        showAlert('error', 'Password and confirm password do not match.');
                        return;
                      }

                      submitBtn.disabled = true;
                      submitBtn.textContent = 'Saving...';
                      try {
                        const body = requireCurrent
                          ? { ticket, currentPassword, newPassword, confirmPassword }
                          : { ticket, newPassword, confirmPassword };
                        const res = await fetch('__SUBMIT_PATH__', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify(body)
                        });
                        const data = await res.json().catch(() => ({}));
                        if (!res.ok) {
                          showAlert('error', data.message || 'Unable to save password.');
                          submitBtn.disabled = false;
                          submitBtn.textContent = '__SUBMIT_LABEL__';
                          return;
                        }
                        deptForm.style.display = 'none';
                        showAlert('success', data.message || 'Password saved successfully.');
                        const targetUrl = data.redirectUrl || '__REDIRECT_URL__';
                        if (targetUrl) {
                          redirectLink.href = targetUrl;
                          redirectBox.style.display = 'block';
                          setTimeout(() => { window.location.href = targetUrl; }, 1000);
                        }
                      } catch (err) {
                        showAlert('error', 'Network error while saving password.');
                        submitBtn.disabled = false;
                        submitBtn.textContent = '__SUBMIT_LABEL__';
                      }
                    });
                  </script>
                </body>
                </html>
                """
                .replace("__TITLE__", title)
                .replace("__SUBTITLE__", subtitle)
                .replace("__CURRENT_SECTION__", currentPasswordSection)
                .replace("__HINT__", hintText)
                .replace("__SUBMIT_LABEL__", submitLabel)
                .replace("__REDIRECT_URL__", redirectUrl)
                .replace("__CLEAN_PATH__", cleanPath)
                .replace("__VALID__", String.valueOf(initiallyValid))
                .replace("__REQUIRE_CURRENT__", String.valueOf(requireCurrentPassword))
                .replace("__INVALID_MSG__", invalidMessage)
                .replace("__SUBMIT_PATH__", submitPath);
    }
}
