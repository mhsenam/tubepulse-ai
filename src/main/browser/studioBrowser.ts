import { BrowserWindow, WebContentsView, session } from 'electron';
import type { StudioBounds, StudioSessionStatus } from '@shared/types';
import { IPC } from '@shared/channels';

export const STUDIO_PARTITION = 'persist:yt-studio';
export const STUDIO_HOME_URL = 'https://studio.youtube.com';

// Clean, modern Chrome User-Agent matching the host OS without Electron or app tokens
const CLEAN_CHROME_UA =
  process.platform === 'darwin'
    ? 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36'
    : process.platform === 'linux'
    ? 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36'
    : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';

const CHROME_PLATFORM_HEADER =
  process.platform === 'darwin'
    ? '"macOS"'
    : process.platform === 'linux'
    ? '"Linux"'
    : '"Windows"';

export class StudioBrowserManager {
  private mainWindow: BrowserWindow;
  private view: WebContentsView | null = null;
  private visible = false;
  private lastBounds: StudioBounds = { x: 260, y: 100, width: 1000, height: 700 };

  constructor(mainWindow: BrowserWindow) {
    this.mainWindow = mainWindow;
    this.configurePartition();
    this.createView();
  }

  private configurePartition(): void {
    const ses = session.fromPartition(STUDIO_PARTITION);
    ses.setUserAgent(CLEAN_CHROME_UA);

    // Ensure clean Chrome headers on Google/YouTube requests
    ses.webRequest.onBeforeSendHeaders(
      { urls: ['*://*.google.com/*', '*://*.youtube.com/*', '*://*.googleapis.com/*'] },
      (details, callback) => {
        details.requestHeaders['User-Agent'] = CLEAN_CHROME_UA;
        details.requestHeaders['Sec-CH-UA'] =
          '"Chromium";v="134", "Not:A-Brand";v="24", "Google Chrome";v="134"';
        details.requestHeaders['Sec-CH-UA-Mobile'] = '?0';
        details.requestHeaders['Sec-CH-UA-Platform'] = CHROME_PLATFORM_HEADER;
        callback({ requestHeaders: details.requestHeaders });
      }
    );
  }

  private createView(): void {
    const ses = session.fromPartition(STUDIO_PARTITION);
    this.view = new WebContentsView({
      webPreferences: {
        session: ses,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
      },
    });

    const wc = this.view.webContents;
    wc.setUserAgent(CLEAN_CHROME_UA);

    // Remove navigator.webdriver fingerprint on every load
    wc.on('dom-ready', () => {
      wc.executeJavaScript(
        `try { Object.defineProperty(navigator, 'webdriver', { get: () => undefined }); } catch {}`
      ).catch(() => {});
    });

    // Handle Google OAuth popups in-view or clean child window with same partition
    wc.setWindowOpenHandler(({ url }) => {
      if (
        url.includes('accounts.google.com') ||
        url.includes('studio.youtube.com') ||
        url.includes('youtube.com')
      ) {
        wc.loadURL(url).catch(() => {});
        return { action: 'deny' };
      }
      return { action: 'allow' };
    });

    const emitUrl = (url: string) => {
      if (!this.mainWindow.isDestroyed()) {
        this.mainWindow.webContents.send(IPC.STUDIO_URL_CHANGED, url);
      }
    };

    wc.on('did-navigate', (_e, url) => emitUrl(url));
    wc.on('did-navigate-in-page', (_e, url) => emitUrl(url));

    // Load YouTube Studio immediately in background so session persists
    wc.loadURL(STUDIO_HOME_URL).catch(() => {});
  }

  public getWebContents() {
    return this.view?.webContents ?? null;
  }

  public getSession() {
    return session.fromPartition(STUDIO_PARTITION);
  }

  public setVisible(show: boolean): void {
    if (!this.view || this.mainWindow.isDestroyed()) return;
    if (show && !this.visible) {
      this.mainWindow.contentView.addChildView(this.view);
      this.view.setBounds(this.lastBounds);
      this.visible = true;
    } else if (!show && this.visible) {
      this.mainWindow.contentView.removeChildView(this.view);
      this.visible = false;
    }
  }

  public setBounds(bounds: StudioBounds): void {
    this.lastBounds = {
      x: Math.round(bounds.x),
      y: Math.round(bounds.y),
      width: Math.max(100, Math.round(bounds.width)),
      height: Math.max(100, Math.round(bounds.height)),
    };
    if (this.view && this.visible) {
      this.view.setBounds(this.lastBounds);
    }
  }

  public async navigate(url: string): Promise<void> {
    const wc = this.getWebContents();
    if (!wc) return;
    const normalized = url.startsWith('http') ? url : `https://${url}`;
    await wc.loadURL(normalized);
  }

  public goBack(): void {
    const wc = this.getWebContents();
    if (wc?.navigationHistory.canGoBack()) {
      wc.navigationHistory.goBack();
    }
  }

  public goForward(): void {
    const wc = this.getWebContents();
    if (wc?.navigationHistory.canGoForward()) {
      wc.navigationHistory.goForward();
    }
  }

  public reload(): void {
    this.getWebContents()?.reload();
  }

  public async getSessionStatus(): Promise<StudioSessionStatus> {
    const ses = this.getSession();
    const wc = this.getWebContents();
    const currentUrl = wc?.getURL() || STUDIO_HOME_URL;

    const ytCookies = await ses.cookies.get({ domain: 'youtube.com' });
    const googleCookies = await ses.cookies.get({ domain: 'google.com' });
    const allCookies = [...ytCookies, ...googleCookies];

    const hasAuthCookie = allCookies.some((c) =>
      ['SID', 'HSID', 'SSID', 'SAPISID', '__Secure-3PSID', '__Secure-1PSID'].includes(c.name)
    );

    const onStudio =
      currentUrl.includes('studio.youtube.com') && !currentUrl.includes('accounts.google.com');

    let channelTitle: string | undefined;
    let channelHandle: string | undefined;

    if (wc && onStudio) {
      try {
        const info = (await wc.executeJavaScript(`
          (() => {
            const nameEl = document.querySelector('#entity-name, .entity-name, ytcp-entity-page #channel-title');
            const urlMatch = location.pathname.match(/\\/channel\\/(UC[\\w-]+)/);
            return {
              title: nameEl ? nameEl.textContent?.trim() : '',
              channelId: urlMatch ? urlMatch[1] : ''
            };
          })()
        `)) as { title?: string; channelId?: string };
        if (info?.title) channelTitle = info.title;
        if (info?.channelId) channelHandle = info.channelId;
      } catch {
        // Page might still be loading
      }
    }

    return {
      loggedIn: hasAuthCookie && !currentUrl.includes('accounts.google.com/ServiceLogin'),
      currentUrl,
      channelHandle,
      channelTitle,
      cookieCount: allCookies.length,
      checkedAt: new Date().toISOString(),
    };
  }

  public destroy(): void {
    if (this.view && !this.mainWindow.isDestroyed() && this.visible) {
      this.mainWindow.contentView.removeChildView(this.view);
    }
    this.view = null;
  }
}
