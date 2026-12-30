import { BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { StudioBrowserManager, STUDIO_HOME_URL } from './studioBrowser';
import { getCapturesDir } from '../db/index';
import { dbRepo } from '../db/repository';
import { IPC } from '@shared/channels';
import type {
  CapturedScreenshotRecord,
  CapturePageType,
  CaptureRunRecord,
  ExtractedMetrics,
  ExtractedVideoItem,
  ScanProgressEvent,
} from '@shared/types';

interface ScanTarget {
  pageType: CapturePageType;
  label: string;
  buildUrl: (channelId: string) => string;
}

const AUTO_SCAN_TARGETS: ScanTarget[] = [
  {
    pageType: 'dashboard',
    label: 'Dashboard Overview',
    buildUrl: (cid) => (cid ? `https://studio.youtube.com/channel/${cid}` : STUDIO_HOME_URL),
  },
  {
    pageType: 'content_videos',
    label: 'Content → Videos & Scheduled',
    buildUrl: (cid) =>
      cid
        ? `https://studio.youtube.com/channel/${cid}/videos/upload`
        : 'https://studio.youtube.com/channel/UC/videos/upload',
  },
  {
    pageType: 'content_shorts',
    label: 'Content → Shorts',
    buildUrl: (cid) =>
      cid
        ? `https://studio.youtube.com/channel/${cid}/videos/short`
        : 'https://studio.youtube.com/channel/UC/videos/short',
  },
  {
    pageType: 'analytics_overview',
    label: 'Analytics → Overview (28d/90d)',
    buildUrl: (cid) =>
      cid
        ? `https://studio.youtube.com/channel/${cid}/analytics/hub_overview`
        : 'https://studio.youtube.com',
  },
  {
    pageType: 'analytics_content',
    label: 'Analytics → Content (CTR, AVD, Traffic)',
    buildUrl: (cid) =>
      cid
        ? `https://studio.youtube.com/channel/${cid}/analytics/hub_content`
        : 'https://studio.youtube.com',
  },
  {
    pageType: 'analytics_audience',
    label: 'Analytics → Audience & Viewer Heatmap',
    buildUrl: (cid) =>
      cid
        ? `https://studio.youtube.com/channel/${cid}/analytics/hub_audience`
        : 'https://studio.youtube.com',
  },
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class CaptureEngine {
  private browser: StudioBrowserManager;
  private mainWindow: BrowserWindow;
  private cancelRequested = false;
  private isScanning = false;

  constructor(browser: StudioBrowserManager, mainWindow: BrowserWindow) {
    this.browser = browser;
    this.mainWindow = mainWindow;
  }

  private emitProgress(event: ScanProgressEvent): void {
    if (!this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send(IPC.CAPTURE_PROGRESS, event);
    }
  }

  public cancelScan(): void {
    this.cancelRequested = true;
  }

  private async waitForSettle(extraDelayMs: number): Promise<void> {
    const wc = this.browser.getWebContents();
    if (!wc) return;

    // Wait for document ready + network quiet heuristic
    const start = Date.now();
    while (Date.now() - start < 9000) {
      if (this.cancelRequested) return;
      try {
        const ready = await wc.executeJavaScript(`
          document.readyState === 'complete' &&
          !document.querySelector('tp-yt-paper-spinner[active], ytcp-loading-spinner[active]')
        `);
        if (ready) break;
      } catch {
        // ignore transient navigation errors
      }
      await sleep(350);
    }
    // Human-like settle pause so charts/heatmaps finish rendering
    const jitter = Math.floor(Math.random() * 500);
    await sleep(extraDelayMs + jitter);
  }

  private async extractChannelIdentity(): Promise<{
    channelId: string;
    channelTitle: string;
    subscriberCount: number;
  }> {
    const wc = this.browser.getWebContents();
    if (!wc) return { channelId: '', channelTitle: 'YouTube Channel', subscriberCount: 0 };

    const url = wc.getURL();
    const urlMatch = url.match(/\/channel\/(UC[\w-]+)/);
    let channelId = urlMatch ? urlMatch[1] : '';

    try {
      const extracted = (await wc.executeJavaScript(`
        (() => {
          const titleEl = document.querySelector('#entity-name, .entity-name, ytcp-navigation-drawer #entity-name, .channel-name');
          const subEl = document.querySelector('.metric-value-big, ytcp-channel-analytics-summary .metric-value');
          const linkEl = document.querySelector('a[href*="/channel/UC"]');
          let cid = '';
          if (linkEl) {
            const m = linkEl.getAttribute('href')?.match(/\\/channel\\/(UC[\\w-]+)/);
            if (m) cid = m[1];
          }
          let title = titleEl ? titleEl.textContent?.trim() : '';
          if (!title) {
            const navText = document.body.innerText || '';
            const m = navText.match(/Your channel\\s*\\n+\\s*([^\\n]{2,60})/i);
            if (m) title = m[1].trim();
          }
          const rawSub = subEl ? (subEl.textContent || '').replace(/[^0-9.,KMk]/g, '') : '';
          return {
            title,
            cid,
            rawSub
          };
        })()
      `)) as { title?: string; cid?: string; rawSub?: string };

      if (!channelId && extracted?.cid) channelId = extracted.cid;
      const subscriberCount = parseCompactNumber(extracted?.rawSub || '0');
      return {
        channelId,
        channelTitle: extracted?.title || 'My YouTube Channel',
        subscriberCount,
      };
    } catch {
      return { channelId, channelTitle: 'My YouTube Channel', subscriberCount: 0 };
    }
  }

  private async extractPageDomAndMetrics(pageType: CapturePageType): Promise<{
    textExcerpt: string;
    metrics: Partial<ExtractedMetrics>;
    videos: ExtractedVideoItem[];
  }> {
    const wc = this.browser.getWebContents();
    if (!wc) return { textExcerpt: '', metrics: {}, videos: [] };

    try {
      const result = (await wc.executeJavaScript(`
        (() => {
          const pageType = ${JSON.stringify(pageType)};
          const mainEl = document.querySelector('ytcp-app, main, #main-container, body');
          const rawText = (mainEl ? mainEl.innerText : document.body.innerText || '')
            .replace(/\\n{3,}/g, '\\n\\n')
            .trim()
            .slice(0, 6500);

          const videos = [];
          if (pageType === 'content_videos' || pageType === 'content_shorts') {
            const rows = document.querySelectorAll('ytcp-video-row');
            rows.forEach((row) => {
              const titleEl = row.querySelector('#video-title, a#video-title');
              const visEl = row.querySelector('.visibility-label, ytcp-video-visibility-cell, .tablecell-visibility');
              const dateEl = row.querySelector('.tablecell-date, .date-cell');
              const viewsEl = row.querySelector('.tablecell-views, .views-cell');
              const title = titleEl ? titleEl.textContent?.trim() : '';
              if (!title) return;
              const visText = (visEl ? visEl.textContent : '').toLowerCase();
              let visibility = 'public';
              if (visText.includes('scheduled') || visText.includes('زمان')) visibility = 'scheduled';
              else if (visText.includes('unlisted')) visibility = 'unlisted';
              else if (visText.includes('private')) visibility = 'private';
              else if (visText.includes('draft')) visibility = 'draft';

              videos.push({
                title,
                isShort: pageType === 'content_shorts',
                visibility,
                publishedOrScheduledAt: dateEl ? dateEl.textContent?.trim().replace(/\\s+/g, ' ') : null,
                viewsRaw: viewsEl ? viewsEl.textContent?.trim() : '0',
              });
            });
          }

          // Extract key numeric cards from analytics or dashboard
          const metricCards = [];
          document.querySelectorAll('yta-key-metric-block, ytcp-metric-card, .metric-row').forEach((el) => {
            const t = (el.innerText || '').trim().replace(/\\s+/g, ' ');
            if (t && t.length < 180) metricCards.push(t);
          });

          return {
            textExcerpt: rawText,
            metricCards: metricCards.slice(0, 20),
            videos: videos.slice(0, 40),
          };
        })()
      `)) as {
        textExcerpt: string;
        metricCards: string[];
        videos: Array<{
          title: string;
          isShort: boolean;
          visibility: ExtractedVideoItem['visibility'];
          publishedOrScheduledAt: string | null;
          viewsRaw: string;
        }>;
      };

      const parsedVideos: ExtractedVideoItem[] = (result.videos || []).map((v) => ({
        title: v.title,
        isShort: v.isShort,
        visibility: v.visibility,
        publishedOrScheduledAt: v.publishedOrScheduledAt,
        views: parseCompactNumber(v.viewsRaw),
        ctrPct: null,
        avgViewDurationSec: null,
        impressions: null,
      }));

      const metrics: Partial<ExtractedMetrics> = {};
      const combinedText = `${result.metricCards.join(' | ')}\n${result.textExcerpt}`;

      const subMatch = combinedText.match(/(?:Current subscribers|Subscribers)\s*[:\n\t]?\s*([\d,.]+[KM]?)/i);
      if (subMatch) metrics.subscriberCount = parseCompactNumber(subMatch[1]);

      const viewsMatch = combinedText.match(/(?:^|\n|\|)\s*Views\s*[:\n\t]+\s*([\d,.]+[KM]?)/i);
      if (viewsMatch && (pageType === 'analytics_overview' || pageType === 'dashboard')) {
        metrics.views28d = parseCompactNumber(viewsMatch[1]);
      }

      const watchMatch = combinedText.match(/Watch time \(hours\)\s*[:\n\t]+\s*([\d,.]+[KM]?)/i);
      if (watchMatch) metrics.watchTimeHours28d = parseCompactNumber(watchMatch[1]);

      // Match CTR in Analytics Content / Reach ("Impressions click-through rate\n4.8%" or "Click-through rate 4.8%")
      const ctrMatch = combinedText.match(
        /(?:Impressions\s+click-through\s+rate|click-through\s+rate|CTR)[^\d%]{0,40}([\d.]+)\s*%/i
      );
      if (ctrMatch) metrics.avgCtrPct = Number(ctrMatch[1]);

      const impMatch = combinedText.match(/(?:^|\n|\|)\s*Impressions\s*[:\n\t]+\s*([\d,.]+[KM]?)/i);
      if (impMatch) metrics.impressions28d = parseCompactNumber(impMatch[1]);

      // Match Average view duration (mm:ss or h:mm:ss)
      const avdMatch = combinedText.match(
        /Average\s+view\s+duration[^\d]{0,40}(?:(\d+):)?(\d+):(\d{2})/i
      );
      if (avdMatch) {
        const hrs = avdMatch[1] ? Number(avdMatch[1]) : 0;
        const mins = Number(avdMatch[2]);
        const secs = Number(avdMatch[3]);
        metrics.avgViewDurationSec = hrs * 3600 + mins * 60 + secs;
      }

      const excerptWithCards =
        result.metricCards.length > 0
          ? `[KEY METRIC CARDS]\n${result.metricCards.join('\n')}\n\n[VISIBLE PAGE TEXT]\n${result.textExcerpt}`
          : result.textExcerpt;

      return {
        textExcerpt: excerptWithCards.slice(0, 7500),
        metrics,
        videos: parsedVideos,
      };
    } catch {
      return { textExcerpt: '', metrics: {}, videos: [] };
    }
  }

  public async startFullAutoScan(): Promise<CaptureRunRecord> {
    if (this.isScanning) {
      throw new Error('A scan is already running.');
    }
    const wc = this.browser.getWebContents();
    if (!wc) throw new Error('Embedded YouTube Studio browser is not initialized.');

    this.isScanning = true;
    this.cancelRequested = false;

    const waitMs = Number(dbRepo.getSetting('captureWaitMs', '2400')) || 2400;

    // Ensure we are on Studio first and wait for /channel/UC... redirect
    if (!wc.getURL().includes('studio.youtube.com/channel/UC')) {
      await wc.loadURL(STUDIO_HOME_URL).catch(() => {});
      await this.waitForSettle(waitMs);
    }

    let identity = await this.extractChannelIdentity();
    const channel = dbRepo.ensureChannel(
      identity.channelId || '@primary-studio',
      identity.channelTitle,
      identity.subscriberCount
    );

    const run = dbRepo.createCaptureRun(channel.id, 'auto_scan');
    const captureDir = getCapturesDir(run.id);
    const aggregatedMetrics: ExtractedMetrics = {
      channelTitle: channel.title,
      channelHandle: channel.ytChannelHandle,
      subscriberCount: channel.subscriberCount,
    };
    const allVideos: ExtractedVideoItem[] = [];
    const screenshots: CapturedScreenshotRecord[] = [];

    try {
      for (let i = 0; i < AUTO_SCAN_TARGETS.length; i++) {
        if (this.cancelRequested) {
          dbRepo.completeCaptureRun(run.id, 'cancelled', aggregatedMetrics);
          this.emitProgress({
            runId: run.id,
            stage: 'cancelled',
            stepIndex: i,
            totalSteps: AUTO_SCAN_TARGETS.length,
            label: 'Scan cancelled by user',
          });
          return { ...run, status: 'cancelled', extractedMetrics: aggregatedMetrics, screenshots };
        }

        const target = AUTO_SCAN_TARGETS[i];
        // Refresh channelId dynamically from current URL if it was empty initially
        if (!identity.channelId) {
          const fresh = await this.extractChannelIdentity();
          if (fresh.channelId) identity = fresh;
        }
        const targetUrl = target.buildUrl(identity.channelId);

        this.emitProgress({
          runId: run.id,
          stage: 'navigating',
          stepIndex: i + 1,
          totalSteps: AUTO_SCAN_TARGETS.length,
          pageType: target.pageType,
          label: `Navigating to ${target.label}...`,
        });

        try {
          await wc.loadURL(targetUrl);
        } catch {
          // Sometimes redirects interrupt loadURL; continue to settle
        }

        this.emitProgress({
          runId: run.id,
          stage: 'settling',
          stepIndex: i + 1,
          totalSteps: AUTO_SCAN_TARGETS.length,
          pageType: target.pageType,
          label: `Waiting for ${target.label} charts to settle...`,
        });

        await this.waitForSettle(waitMs);
        if (this.cancelRequested) continue;

        // On Analytics -> Content, click the "Videos" chip if present so Impressions, CTR%, and AVD cards are visible
        if (target.pageType === 'analytics_content') {
          try {
            const clicked = await wc.executeJavaScript(`
              (() => {
                const chips = Array.from(document.querySelectorAll('ytcp-chip, tp-yt-paper-tab, button, [role="tab"]'));
                const videosChip = chips.find((el) => /^\\s*Videos\\s*$/i.test(el.textContent || ''));
                if (videosChip) { videosChip.click(); return true; }
                return false;
              })()
            `);
            if (clicked) await this.waitForSettle(Math.min(waitMs, 1800));
          } catch {
            // ignore
          }
        }

        this.emitProgress({
          runId: run.id,
          stage: 'capturing',
          stepIndex: i + 1,
          totalSteps: AUTO_SCAN_TARGETS.length,
          pageType: target.pageType,
          label: `Capturing high-DPI screenshot of ${target.label}...`,
        });

        const nativeImg = await wc.capturePage();
        const fileName = `${String(i + 1).padStart(2, '0')}_${target.pageType}.png`;
        const filePath = path.join(captureDir, fileName);
        fs.writeFileSync(filePath, nativeImg.toPNG());

        this.emitProgress({
          runId: run.id,
          stage: 'extracting',
          stepIndex: i + 1,
          totalSteps: AUTO_SCAN_TARGETS.length,
          pageType: target.pageType,
          label: `Extracting DOM metrics from ${target.label}...`,
        });

        const domData = await this.extractPageDomAndMetrics(target.pageType);
        Object.assign(aggregatedMetrics, domData.metrics);
        if (domData.videos.length > 0) {
          allVideos.push(...domData.videos);
        }

        const shot = dbRepo.addScreenshot({
          runId: run.id,
          pageType: target.pageType,
          pageUrl: wc.getURL(),
          filePath,
          domTextExcerpt: domData.textExcerpt,
        });
        screenshots.push(shot);

        this.emitProgress({
          runId: run.id,
          stage: 'capturing',
          stepIndex: i + 1,
          totalSteps: AUTO_SCAN_TARGETS.length,
          pageType: target.pageType,
          label: `Captured ${target.label}`,
          latestScreenshot: shot,
        });
      }

      if (allVideos.length > 0) {
        aggregatedMetrics.scheduledCount = allVideos.filter((v) => v.visibility === 'scheduled').length;
        dbRepo.upsertVideos(channel.id, run.id, allVideos);
      }

      if (aggregatedMetrics.subscriberCount) {
        dbRepo.ensureChannel(
          channel.ytChannelHandle,
          aggregatedMetrics.channelTitle || channel.title,
          aggregatedMetrics.subscriberCount
        );
      }

      dbRepo.completeCaptureRun(run.id, 'completed', aggregatedMetrics);

      this.emitProgress({
        runId: run.id,
        stage: 'completed',
        stepIndex: AUTO_SCAN_TARGETS.length,
        totalSteps: AUTO_SCAN_TARGETS.length,
        label: `Full Channel Auto-Scan completed (${screenshots.length} screens captured)`,
      });

      return {
        ...run,
        status: 'completed',
        completedAt: new Date().toISOString(),
        extractedMetrics: aggregatedMetrics,
        screenshots,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      dbRepo.completeCaptureRun(run.id, 'failed', aggregatedMetrics);
      this.emitProgress({
        runId: run.id,
        stage: 'error',
        stepIndex: screenshots.length,
        totalSteps: AUTO_SCAN_TARGETS.length,
        label: 'Auto-Scan encountered an error',
        error: msg,
      });
      throw err;
    } finally {
      this.isScanning = false;
    }
  }

  public async manualSnapCurrentPage(): Promise<{
    run: CaptureRunRecord;
    screenshot: CapturedScreenshotRecord;
  }> {
    const wc = this.browser.getWebContents();
    if (!wc) throw new Error('Embedded YouTube Studio browser is not initialized.');

    const identity = await this.extractChannelIdentity();
    const channel = dbRepo.ensureChannel(
      identity.channelId || '@primary-studio',
      identity.channelTitle,
      identity.subscriberCount
    );

    const run = dbRepo.createCaptureRun(channel.id, 'manual_snap');
    const captureDir = getCapturesDir(run.id);

    const nativeImg = await wc.capturePage();
    const filePath = path.join(captureDir, `manual_snap_${Date.now()}.png`);
    fs.writeFileSync(filePath, nativeImg.toPNG());

    const domData = await this.extractPageDomAndMetrics('manual_snap');
    const screenshot = dbRepo.addScreenshot({
      runId: run.id,
      pageType: 'manual_snap',
      pageUrl: wc.getURL(),
      filePath,
      domTextExcerpt: domData.textExcerpt,
    });

    dbRepo.completeCaptureRun(run.id, 'completed', {
      channelTitle: channel.title,
      channelHandle: channel.ytChannelHandle,
      ...domData.metrics,
    });

    return {
      run: {
        ...run,
        status: 'completed',
        completedAt: new Date().toISOString(),
        screenshots: [screenshot],
      },
      screenshot,
    };
  }
}

function parseCompactNumber(raw: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/,/g, '').trim().toUpperCase();
  const match = cleaned.match(/([\d.]+)\s*([KMB])?/);
  if (!match) return 0;
  const num = Number(match[1]);
  if (!Number.isFinite(num)) return 0;
  const suffix = match[2];
  if (suffix === 'K') return Math.round(num * 1_000);
  if (suffix === 'M') return Math.round(num * 1_000_000);
  if (suffix === 'B') return Math.round(num * 1_000_000_000);
  return Math.round(num);
}
