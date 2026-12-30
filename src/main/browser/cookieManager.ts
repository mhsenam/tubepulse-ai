import { session, CookiesSetDetails } from 'electron';
import { STUDIO_PARTITION, STUDIO_HOME_URL, StudioBrowserManager } from './studioBrowser';
import { secureStore } from '../security/secureStore';

interface RawJsonCookie {
  name: string;
  value: string;
  domain?: string;
  path?: string;
  secure?: boolean;
  httpOnly?: boolean;
  expirationDate?: number;
  expires?: number;
  sameSite?: string;
}

function mapSameSite(val?: string): CookiesSetDetails['sameSite'] {
  if (!val) return 'unspecified';
  const lower = val.toLowerCase();
  if (lower === 'no_restriction' || lower === 'none') return 'no_restriction';
  if (lower === 'lax') return 'lax';
  if (lower === 'strict') return 'strict';
  return 'unspecified';
}

function parseNetscapeCookies(raw: string): RawJsonCookie[] {
  const result: RawJsonCookie[] = [];
  const lines = raw.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || (trimmed.startsWith('#') && !trimmed.startsWith('#HttpOnly_'))) {
      continue;
    }
    const httpOnly = trimmed.startsWith('#HttpOnly_');
    const clean = httpOnly ? trimmed.slice('#HttpOnly_'.length) : trimmed;
    const parts = clean.split('\t');
    if (parts.length < 7) continue;

    const [domain, _includeSub, cookiePath, secureStr, expStr, name, ...valueParts] = parts;
    const value = valueParts.join('\t');
    const expNum = Number(expStr);

    result.push({
      domain,
      path: cookiePath || '/',
      secure: secureStr.toUpperCase() === 'TRUE',
      httpOnly,
      expirationDate: Number.isFinite(expNum) && expNum > 0 ? expNum : undefined,
      name,
      value,
    });
  }
  return result;
}

export function parseCookiePayload(payload: string): RawJsonCookie[] {
  const trimmed = payload.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) return parsed as RawJsonCookie[];
    if (Array.isArray(parsed.cookies)) return parsed.cookies as RawJsonCookie[];
    throw new Error('JSON must be an array of cookie objects or { cookies: [...] }');
  }
  return parseNetscapeCookies(trimmed);
}

export const cookieManager = {
  async importCookies(
    payload: string,
    browser: StudioBrowserManager
  ): Promise<{ imported: number; failed: number }> {
    const ses = session.fromPartition(STUDIO_PARTITION);
    const parsed = parseCookiePayload(payload);
    if (parsed.length === 0) {
      throw new Error('No valid cookies found in payload. Provide JSON or Netscape .txt format.');
    }

    let imported = 0;
    let failed = 0;

    for (const c of parsed) {
      if (!c.name) continue;
      const domain = (c.domain || '.youtube.com').trim();
      const host = domain.startsWith('.') ? domain.slice(1) : domain;
      const isSecure = Boolean(c.secure || c.name.startsWith('__Secure-') || c.name.startsWith('__Host-'));
      const url = `${isSecure ? 'https' : 'http'}://${host}${c.path || '/'}`;

      const details: CookiesSetDetails = {
        url,
        name: c.name,
        value: c.value ?? '',
        path: c.path || '/',
        secure: isSecure,
        httpOnly: Boolean(c.httpOnly),
        sameSite: mapSameSite(c.sameSite),
      };

      // __Host- cookies must not specify domain
      if (!c.name.startsWith('__Host-')) {
        details.domain = domain;
      }

      const exp = c.expirationDate ?? c.expires;
      if (exp && Number.isFinite(exp) && exp > Date.now() / 1000) {
        details.expirationDate = exp;
      }

      try {
        await ses.cookies.set(details);
        imported++;
      } catch {
        failed++;
      }
    }

    await ses.cookies.flushStore();

    // Save encrypted backup via Windows DPAPI
    try {
      secureStore.setSecret('yt_studio_cookies_backup', payload);
    } catch {
      // Non-fatal
    }

    await browser.navigate(STUDIO_HOME_URL);
    return { imported, failed };
  },

  async exportCookies(): Promise<string> {
    const ses = session.fromPartition(STUDIO_PARTITION);
    const yt = await ses.cookies.get({ domain: 'youtube.com' });
    const google = await ses.cookies.get({ domain: 'google.com' });
    return JSON.stringify([...yt, ...google], null, 2);
  },

  async clearSession(browser: StudioBrowserManager): Promise<void> {
    const ses = session.fromPartition(STUDIO_PARTITION);
    await ses.clearStorageData();
    await ses.clearCache();
    secureStore.setSecret('yt_studio_cookies_backup', '');
    await browser.navigate(STUDIO_HOME_URL);
  },

  async switchChannel(browser: StudioBrowserManager): Promise<void> {
    await browser.navigate('https://www.youtube.com/channel_switcher?next=https%3A%2F%2Fstudio.youtube.com');
  },
};
