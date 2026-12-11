import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';

// BUG: Sensitive user token is written to localStorage with no expiry check.
// On load, an expired/tampered token is used blindly without validation.

@Component({
  selector: 'app-dbg-application',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="dbg-card">
      <div class="dbg-badge">07 — Application Panel</div>
      <h2>Bug: Stale localStorage Token Used Without Expiry Check</h2>
      <p class="dbg-desc">
        The app saves a "session token" with a timestamp to <code>localStorage</code>.
        On the next load it reads the token back and uses it <b>without checking whether
        it has expired</b>. An old or manually tampered token is accepted as valid.
      </p>
      <div class="dbg-issue-box">
        <b>🔴 Bug:</b> <code>getToken()</code> reads <code>localStorage.authToken</code>
        without validating the <code>expiresAt</code> field.
        You can open DevTools → Application → Local Storage, set any value for
        <code>authToken</code>, and the app will treat it as authenticated.
      </div>

      <div class="controls">
        <button class="btn-bug" (click)="saveStaleToken()">
          🔴 Save Already-Expired Token (5 min ago)
        </button>
        <button class="btn-bug" (click)="readTokenBuggy()">
          🔓 Read Token (no expiry check)
        </button>
        <button class="btn-secondary" (click)="clearStorage()">
          🗑 Clear localStorage
        </button>
      </div>

      <div *ngIf="status" class="dbg-log">
        <div class="log-line" [class.dup]="status.includes('ACCEPTED')" [class.ok]="status.includes('cleared')">
          {{ status }}
        </div>
      </div>

      <div class="dbg-steps">
        <b>How to see in DevTools — Application Panel:</b>
        <ol>
          <li>Click "Save Already-Expired Token"</li>
          <li>DevTools → <b>Application</b> → Local Storage → <code>http://localhost:4200</code></li>
          <li>See <code>authToken</code> and <code>tokenExpiry</code> keys</li>
          <li>Click "Read Token (no expiry check)" — app says ACCEPTED even though it's expired</li>
          <li>In Application panel: manually change <code>authToken</code> to <code>hacked</code></li>
          <li>Click "Read Token" again — still ACCEPTED — no validation at all</li>
          <li>Fix: compare <code>tokenExpiry</code> against <code>Date.now()</code> before trusting the token</li>
        </ol>
      </div>
    </div>
  `,
  styleUrls: ['./shared-dbg.css']
})
export class DbgApplicationComponent {
  status = '';

  saveStaleToken() {
    const expiredAt = Date.now() - 5 * 60 * 1000; // 5 min ago
    localStorage.setItem('authToken', 'eyJfake.token.value');
    localStorage.setItem('tokenExpiry', String(expiredAt));
    this.status = `Saved token — expired at ${new Date(expiredAt).toLocaleTimeString()}`;
  }

  readTokenBuggy() {
    const token = localStorage.getItem('authToken');
    if (!token) {
      this.status = 'No token in localStorage';
      return;
    }
    // BUG: never checks tokenExpiry — treats any stored value as valid
    this.status = `🔴 ACCEPTED token: "${token}" — expiry was NEVER checked!`;
  }

  clearStorage() {
    localStorage.removeItem('authToken');
    localStorage.removeItem('tokenExpiry');
    this.status = '✅ localStorage cleared';
  }
}
