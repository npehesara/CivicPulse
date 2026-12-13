package civicpulse_backend.controller;

import civicpulse_backend.dto.user.ChangePasswordRequest;
import civicpulse_backend.service.PasswordChangeLaunchService;
import org.springframework.http.CacheControl;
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
public class PasswordChangeViewController {

    private final PasswordChangeLaunchService launchService;

    public PasswordChangeViewController(PasswordChangeLaunchService launchService) {
        this.launchService = launchService;
    }

    public static class SubmitPasswordChangePayload {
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

    @GetMapping(value = "/account/change-password", produces = MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<String> changePasswordPage(@RequestParam(value = "ticket", required = false) String ticket) {
        boolean valid = launchService.isTicketValid(ticket);
        String html = """
                <!DOCTYPE html>
                <html lang="en">
                <head>
                  <meta charset="UTF-8" />
                  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
                  <meta name="referrer" content="no-referrer" />
                  <title>CivicPulse - Change Password</title>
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
                    .submit-btn { width: 100%; padding: 12px; border: none; border-radius: 10px; background: #0f766e; color: #fff; font-size: 15px; font-weight: 700; cursor: pointer; margin-top: 6px; }
                    .submit-btn:disabled { opacity: 0.6; cursor: not-allowed; }
                    .alert { padding: 12px; border-radius: 10px; font-size: 13px; margin-bottom: 16px; display: none; line-height: 1.45; }
                    .alert.error { display: block; background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; }
                    .alert.success { display: block; background: #f0fdf4; color: #15803d; border: 1px solid #bbf7d0; }
                    .hint { font-size: 12px; color: #64748b; margin-bottom: 14px; }
                  </style>
                </head>
                <body>
                  <div class="card">
                    <div class="brand">
                      <div class="badge">CP</div>
                      <div>
                        <h1>CivicPulse</h1>
                        <div class="subtitle">Change your account password</div>
                      </div>
                    </div>
                    <div id="alertBox" class="alert"></div>
                    <form id="changeForm" style="display:none;">
                      <label for="currentPassword">Current Password</label>
                      <div class="input-wrap">
                        <input id="currentPassword" type="password" required placeholder="Enter current password" />
                        <button type="button" class="toggle-btn" onclick="toggleVis('currentPassword', this)">Show</button>
                      </div>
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
                      <div class="hint">Password must be 8-100 characters, non-whitespace, and different from your current password.</div>
                      <button id="submitBtn" class="submit-btn" type="submit">Change Password</button>
                    </form>
                  </div>
                  <script>
                    const params = new URLSearchParams(window.location.search);
                    const ticket = params.get('ticket') || '';
                    if (ticket && window.history && window.history.replaceState) {
                      window.history.replaceState({}, document.title, '/account/change-password');
                    }
                    const isInitiallyValid = __VALID__;
                    const alertBox = document.getElementById('alertBox');
                    const changeForm = document.getElementById('changeForm');
                    const submitBtn = document.getElementById('submitBtn');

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
                      showAlert('error', 'This password change session is invalid or has expired. Please return to Edit Profile and tap Change Password again.');
                    } else {
                      changeForm.style.display = 'block';
                    }

                    changeForm.addEventListener('submit', async (e) => {
                      e.preventDefault();
                      const currentPassword = document.getElementById('currentPassword').value;
                      const newPassword = document.getElementById('newPassword').value;
                      const confirmPassword = document.getElementById('confirmPassword').value;

                      if (!currentPassword) {
                        showAlert('error', 'Current password is required.');
                        return;
                      }
                      if (!newPassword.trim() || newPassword.length < 8) {
                        showAlert('error', 'New password must be at least 8 non-whitespace characters.');
                        return;
                      }
                      if (newPassword !== confirmPassword) {
                        showAlert('error', 'New password and confirmation password do not match.');
                        return;
                      }
                      if (newPassword === currentPassword) {
                        showAlert('error', 'New password must be different from your current password.');
                        return;
                      }

                      submitBtn.disabled = true;
                      submitBtn.textContent = 'Updating...';
                      try {
                        const res = await fetch('/account/change-password/submit', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ ticket, currentPassword, newPassword, confirmPassword })
                        });
                        const data = await res.json().catch(() => ({}));
                        if (!res.ok) {
                          showAlert('error', data.message || 'Unable to change password. Please verify your current password.');
                          submitBtn.disabled = false;
                          submitBtn.textContent = 'Change Password';
                          return;
                        }
                        changeForm.style.display = 'none';
                        showAlert('success', data.message || 'Password changed successfully. Please return to the CivicPulse app and sign in again.');
                      } catch (err) {
                        showAlert('error', 'Network error while updating password.');
                        submitBtn.disabled = false;
                        submitBtn.textContent = 'Change Password';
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

    @PostMapping(value = "/account/change-password/submit", produces = MediaType.APPLICATION_JSON_VALUE)
    @ResponseBody
    public ResponseEntity<Map<String, String>> submitPasswordChange(@RequestBody SubmitPasswordChangePayload payload) {
        ChangePasswordRequest request = new ChangePasswordRequest();
        request.setCurrentPassword(payload.getCurrentPassword());
        request.setNewPassword(payload.getNewPassword());
        request.setConfirmPassword(payload.getConfirmPassword());

        launchService.consumeAndChangePassword(payload.getTicket(), request);
        return ResponseEntity.ok(Map.of(
                "message",
                "Password changed successfully. Please return to the CivicPulse app and sign in again with your new password."
        ));
    }
}
