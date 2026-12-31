import { session } from 'electron';
import { STUDIO_PARTITION, StudioBrowserManager } from './studioBrowser';
import { dbRepo } from '../db/repository';
import { secureStore } from '../security/secureStore';
import type { SessionKeepAliveStatus } from '@shared/types';

const AUTH_COOKIE_NAMES = new Set([
  'SID',
  'HSID',
  'SSID',
  'APISID',
  'SAPISID',
  'SIDCC',
  '__Secure-1PSID',
  '__Secure-3PSID',
  '__Secure-1PAPISID',
  '__Secure-3PAPISID',
  '__Secure-1PSIDTS',
  '__Secure-3PSIDTS',
  '__Secure-1PSIDCC',
  '__Secure-3PSIDCC',
  'LOGIN_INFO',
]);

export class SessionKeepAliveWorker {
  private browser: StudioBrowserManager;
  private timer: NodeJS.Timeout | null = null;
  private startupTimer: NodeJS.Timeout | null = null;
  private isRefreshing = false;
  private status: SessionKeepAliveStatus;

  constructor(browser: StudioBrowserManager) {
    this.browser = browser;
    const enabled = dbRepo.getSetting('keepAliveEnabled', 'true') !== 'false';
    const intervalMinutes = Math.max(
      3,
      Number(dbRepo.getSetting('keepAliveIntervalMin', '10')) || 10
    );
    this.status = {
      enabled,
      running: false,
      intervalMinutes,
      lastRefreshAt: null,
      lastResult: 'idle',
      refreshCount: 0,
      message: enabled
        ? `Auto keep-alive scheduled every ${intervalMinutes} min`
        : 'Keep-alive worker paused',
    };
  }

  public start(): void {
    this.stop();
    if (!this.status.enabled) return;

    // Try auto-restoring encrypted cookie snapshot on startup if session cookies are missing
    this.restoreSnapshotIfNeeded().catch(() => {});

    // Run first refresh shortly after app startup
    this.startupTimer = setTimeout(() => {
      this.refreshNow().catch(() => {});
    }, 15_000);

    // Run continuous background heartbeat every N minutes while app is open
    this.timer = setInterval(() => {
      this.refreshNow().catch(() => {});
    }, this.status.intervalMinutes * 60_000);

    this.status.running = true;
  }

  public stop(): void {
    if (this.startupTimer) {
      clearTimeout(this.startupTimer);
      this.startupTimer = null;
    }
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.status.running = false;
  }

  public setEnabled(enabled: boolean): SessionKeepAliveStatus {
    dbRepo.setSetting('keepAliveEnabled', enabled ? 'true' : 'false');
    this.status.enabled = enabled;
    if (enabled) {
      this.start();
      this.status.message = `Auto keep-alive active (every ${this.status.intervalMinutes} min)`;
    } else {
      this.stop();
      this.status.message = 'Keep-alive worker paused';
    }
    return this.getStatus();
  }

  public getStatus(): SessionKeepAliveStatus {
    return { ...this.status };
  }

  private async restoreSnapshotIfNeeded(): Promise<void> {
    const ses = session.fromPartition(STUDIO_PARTITION);
    const existing = await ses.cookies.get({ domain: 'youtube.com' });
    const hasAuth = existing.some((c) => AUTH_COOKIE_NAMES.has(c.name));
    if (hasAuth) return;

    const snapshot = secureStore.getSecret('yt_studio_cookies_auto_snapshot');
    if (!snapshot) return;

    try {
      const cookies = JSON.parse(snapshot) as Electron.Cookie[];
      for (const c of cookies) {
        if (!c.name || !c.domain) continue;
        const host = c.domain.startsWith('.') ? c.domain.slice(1) : c.domain;
        const isSecure = Boolean(
          c.secure || c.name.startsWith('__Secure-') || c.name.startsWith('__Host-')
        );
        const details: Electron.CookiesSetDetails = {
          url: `${isSecure ? 'https' : 'http'}://${host}${c.path || '/'}`,
          name: c.name,
          value: c.value,
          path: c.path || '/',
          secure: isSecure,
          httpOnly: Boolean(c.httpOnly),
          sameSite: c.sameSite || 'unspecified',
        };
        if (!c.name.startsWith('__Host-')) details.domain = c.domain;
        if (c.expirationDate && c.expirationDate > Date.now() / 1000) {
          details.expirationDate = c.expirationDate;
        }
        await ses.cookies.set(details).catch(() => {});
      }
      await ses.cookies.flushStore();
    } catch {
      // ignore corrupted snapshot
    }
  }

  public async refreshNow(): Promise<SessionKeepAliveStatus> {
    if (this.isRefreshing) return this.getStatus();
    this.isRefreshing = true;

    try {
      const ses = session.fromPartition(STUDIO_PARTITION);
      const ytCookies = await ses.cookies.get({ domain: 'youtube.com' });
      const googleCookies = await ses.cookies.get({ domain: 'google.com' });
      const all = [...ytCookies, ...googleCookies];

      const hasAuth = all.some((c) => AUTH_COOKIE_NAMES.has(c.name));
      if (!hasAuth) {
        this.status.lastRefreshAt = new Date().toISOString();
        this.status.lastResult = 'needs_login';
        this.status.message = 'Waiting for YouTube Studio sign-in or cookie import';
        return this.getStatus();
      }

      // 1. Trigger Google/YouTube background token rotation inside persist:yt-studio partition
      //    This keeps __Secure-1PSIDTS / __Secure-3PSIDTS / SIDCC alive without disrupting the UI
      try {
        await ses.fetch('https://studio.youtube.com/sw.js', {
          method: 'GET',
          credentials: 'include',
        });
      } catch {
        // non-fatal
      }

      try {
        await ses.fetch('https://accounts.google.com/RotateCookies', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'https://studio.youtube.com',
            Referer: 'https://studio.youtube.com/',
          },
          body: '[000,"-0"]',
        });
      } catch {
        // non-fatal
      }

      // Also perform lightweight silent in-page keep-alive if Studio view is loaded
      const wc = this.browser.getWebContents();
      if (wc && wc.getURL().includes('studio.youtube.com')) {
        await wc
          .executeJavaScript(
            `fetch('/youtubei/v1/account/account_menu?prettyPrint=false', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ context: { client: { clientName: 'WEB_CREATOR', clientVersion: '1.20261201.00.00' } } }) }).then(r => r.status).catch(() => 0)`
          )
          .catch(() => {});
      }

      // 2. Persist any session-only auth cookies (no expirationDate) for 30 days so app restarts never drop them
      const thirtyDaysFromNow = Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60;
      const freshYt = await ses.cookies.get({ domain: 'youtube.com' });
      const freshGoogle = await ses.cookies.get({ domain: 'google.com' });
      const merged = [...freshYt, ...freshGoogle];

      for (const c of merged) {
        if (AUTH_COOKIE_NAMES.has(c.name) && c.session && c.domain) {
          const host = c.domain.startsWith('.') ? c.domain.slice(1) : c.domain;
          const isSecure = Boolean(
            c.secure || c.name.startsWith('__Secure-') || c.name.startsWith('__Host-')
          );
          const details: Electron.CookiesSetDetails = {
            url: `${isSecure ? 'https' : 'http'}://${host}${c.path || '/'}`,
            name: c.name,
            value: c.value,
            path: c.path || '/',
            secure: isSecure,
            httpOnly: Boolean(c.httpOnly),
            sameSite: c.sameSite || 'unspecified',
            expirationDate: thirtyDaysFromNow,
          };
          if (!c.name.startsWith('__Host-')) details.domain = c.domain;
          await ses.cookies.set(details).catch(() => {});
        }
      }

      await ses.cookies.flushStore();

      // 3. Save fresh encrypted DPAPI snapshot for crash/restart resilience
      try {
        secureStore.setSecret('yt_studio_cookies_auto_snapshot', JSON.stringify(merged));
      } catch {
        // non-fatal
      }

      this.status.refreshCount += 1;
      this.status.lastRefreshAt = new Date().toISOString();
      this.status.lastResult = 'ok';
      this.status.message = `Session refreshed & persisted (${merged.length} cookies active)`;
      return this.getStatus();
    } catch (err) {
      this.status.lastRefreshAt = new Date().toISOString();
      this.status.lastResult = 'error';
      this.status.message = err instanceof Error ? err.message : String(err);
      return this.getStatus();
    } finally {
      this.isRefreshing = false;
    }
  }
}
