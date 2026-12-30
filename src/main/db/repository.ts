import { desc, eq, and } from 'drizzle-orm';
import { getDb } from './index';
import {
  channels,
  captureRuns,
  capturedScreenshots,
  videos,
  scheduleAudits,
  aiReports,
  algorithmBriefings,
  growthIdeas,
  appSettings,
} from './schema';
import type {
  ActionPlanTask,
  AiReportRecord,
  AlgorithmBriefingRecord,
  CapturedScreenshotRecord,
  CapturePageType,
  CaptureRunRecord,
  ChannelRecord,
  ExtractedMetrics,
  ExtractedVideoItem,
  GrowthIdeaRecord,
  GrowthIdeaStatus,
  ScheduleAuditRecord,
  VideoRecord,
} from '@shared/types';

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const dbRepo = {
  // Channels
  ensureChannel(handle: string, title: string, subscriberCount = 0): ChannelRecord {
    const db = getDb();
    const cleanHandle = handle.trim() || '@primary-channel';
    const existing = db
      .select()
      .from(channels)
      .where(eq(channels.ytChannelHandle, cleanHandle))
      .get();

    const now = new Date().toISOString();
    if (existing) {
      db.update(channels)
        .set({
          title: title || existing.title,
          subscriberCount: subscriberCount > 0 ? subscriberCount : existing.subscriberCount,
          lastScannedAt: now,
        })
        .where(eq(channels.id, existing.id))
        .run();
      return {
        ...existing,
        title: title || existing.title,
        subscriberCount: subscriberCount > 0 ? subscriberCount : existing.subscriberCount,
        lastScannedAt: now,
      };
    }

    const inserted = db
      .insert(channels)
      .values({
        ytChannelHandle: cleanHandle,
        title: title || 'YouTube Channel',
        subscriberCount,
        lastScannedAt: now,
      })
      .returning()
      .get();

    return inserted;
  },

  getChannels(): ChannelRecord[] {
    const db = getDb();
    return db.select().from(channels).orderBy(desc(channels.lastScannedAt)).all();
  },

  getPrimaryChannel(): ChannelRecord | null {
    const list = this.getChannels();
    return list[0] ?? null;
  },

  // Capture Runs
  createCaptureRun(channelId: number, mode: 'auto_scan' | 'manual_snap'): CaptureRunRecord {
    const db = getDb();
    const row = db
      .insert(captureRuns)
      .values({
        channelId,
        mode,
        status: 'running',
        startedAt: new Date().toISOString(),
        extractedMetricsJson: '{}',
      })
      .returning()
      .get();

    return {
      id: row.id,
      channelId: row.channelId,
      mode: row.mode as 'auto_scan' | 'manual_snap',
      status: row.status as CaptureRunRecord['status'],
      startedAt: row.startedAt,
      completedAt: row.completedAt,
      extractedMetrics: {},
    };
  },

  completeCaptureRun(
    runId: number,
    status: 'completed' | 'cancelled' | 'failed',
    metrics: ExtractedMetrics
  ): void {
    const db = getDb();
    db.update(captureRuns)
      .set({
        status,
        completedAt: new Date().toISOString(),
        extractedMetricsJson: JSON.stringify(metrics),
      })
      .where(eq(captureRuns.id, runId))
      .run();
  },

  addScreenshot(input: {
    runId: number;
    pageType: CapturePageType;
    pageUrl: string;
    filePath: string;
    domTextExcerpt: string;
  }): CapturedScreenshotRecord {
    const db = getDb();
    const row = db
      .insert(capturedScreenshots)
      .values({
        runId: input.runId,
        pageType: input.pageType,
        pageUrl: input.pageUrl,
        filePath: input.filePath,
        domTextExcerpt: input.domTextExcerpt,
        capturedAt: new Date().toISOString(),
      })
      .returning()
      .get();

    return {
      ...row,
      pageType: row.pageType as CapturePageType,
    };
  },

  getCaptureRuns(limit = 30): CaptureRunRecord[] {
    const db = getDb();
    const runs = db.select().from(captureRuns).orderBy(desc(captureRuns.startedAt)).limit(limit).all();
    return runs.map((r) => ({
      id: r.id,
      channelId: r.channelId,
      mode: r.mode as 'auto_scan' | 'manual_snap',
      status: r.status as CaptureRunRecord['status'],
      startedAt: r.startedAt,
      completedAt: r.completedAt,
      extractedMetrics: safeJsonParse<ExtractedMetrics>(r.extractedMetricsJson, {}),
      screenshots: this.getRunScreenshots(r.id),
    }));
  },

  getRunScreenshots(runId: number): CapturedScreenshotRecord[] {
    const db = getDb();
    const rows = db
      .select()
      .from(capturedScreenshots)
      .where(eq(capturedScreenshots.runId, runId))
      .all();
    return rows.map((r) => ({
      ...r,
      pageType: r.pageType as CapturePageType,
    }));
  },

  // Videos
  upsertVideos(channelId: number, runId: number, items: ExtractedVideoItem[]): void {
    const db = getDb();
    for (const item of items) {
      if (!item.title?.trim()) continue;
      const existing = db
        .select()
        .from(videos)
        .where(and(eq(videos.channelId, channelId), eq(videos.title, item.title.trim())))
        .get();

      if (existing) {
        db.update(videos)
          .set({
            isShort: item.isShort,
            visibility: item.visibility,
            publishedOrScheduledAt: item.publishedOrScheduledAt ?? existing.publishedOrScheduledAt,
            views: item.views || existing.views,
            ctrPct: item.ctrPct ?? existing.ctrPct,
            avgViewDurationSec: item.avgViewDurationSec ?? existing.avgViewDurationSec,
            impressions: item.impressions ?? existing.impressions,
            lastSeenRunId: runId,
          })
          .where(eq(videos.id, existing.id))
          .run();
      } else {
        db.insert(videos)
          .values({
            channelId,
            title: item.title.trim(),
            isShort: item.isShort,
            visibility: item.visibility,
            publishedOrScheduledAt: item.publishedOrScheduledAt,
            views: item.views || 0,
            ctrPct: item.ctrPct,
            avgViewDurationSec: item.avgViewDurationSec,
            impressions: item.impressions,
            lastSeenRunId: runId,
          })
          .run();
      }
    }
  },

  getVideos(channelId?: number): VideoRecord[] {
    const db = getDb();
    if (channelId) {
      return db
        .select()
        .from(videos)
        .where(eq(videos.channelId, channelId))
        .orderBy(desc(videos.id))
        .all();
    }
    return db.select().from(videos).orderBy(desc(videos.id)).all();
  },

  // Schedule Audits
  saveScheduleAudit(input: Omit<ScheduleAuditRecord, 'id' | 'createdAt'>): ScheduleAuditRecord {
    const db = getDb();
    const row = db
      .insert(scheduleAudits)
      .values({
        channelId: input.channelId,
        runId: input.runId,
        optimalWindowsJson: JSON.stringify(input.optimalWindows),
        detectedIssuesJson: JSON.stringify(input.detectedIssues),
        recommendationsJson: JSON.stringify(input.recommendations),
        createdAt: new Date().toISOString(),
      })
      .returning()
      .get();

    return {
      id: row.id,
      channelId: row.channelId,
      runId: row.runId,
      optimalWindows: input.optimalWindows,
      detectedIssues: input.detectedIssues,
      recommendations: input.recommendations,
      createdAt: row.createdAt,
    };
  },

  getScheduleAudits(): ScheduleAuditRecord[] {
    const db = getDb();
    const rows = db.select().from(scheduleAudits).orderBy(desc(scheduleAudits.createdAt)).all();
    return rows.map((r) => ({
      id: r.id,
      channelId: r.channelId,
      runId: r.runId,
      optimalWindows: safeJsonParse(r.optimalWindowsJson, []),
      detectedIssues: safeJsonParse(r.detectedIssuesJson, []),
      recommendations: safeJsonParse(r.recommendationsJson, []),
      createdAt: r.createdAt,
    }));
  },

  // AI Diagnostic Reports
  saveAiReport(input: Omit<AiReportRecord, 'id' | 'createdAt'>): AiReportRecord {
    const db = getDb();
    const row = db
      .insert(aiReports)
      .values({
        channelId: input.channelId,
        runId: input.runId,
        healthScore: input.healthScore,
        scoresBreakdownJson: JSON.stringify(input.scoresBreakdown),
        summaryMd: input.summaryMd,
        strengthsJson: JSON.stringify(input.strengths),
        weaknessesJson: JSON.stringify(input.weaknesses),
        actionPlanJson: JSON.stringify(input.actionPlan),
        modelUsed: input.modelUsed,
        createdAt: new Date().toISOString(),
      })
      .returning()
      .get();

    return {
      id: row.id,
      channelId: row.channelId,
      runId: row.runId,
      healthScore: row.healthScore,
      scoresBreakdown: input.scoresBreakdown,
      summaryMd: row.summaryMd,
      strengths: input.strengths,
      weaknesses: input.weaknesses,
      actionPlan: input.actionPlan,
      modelUsed: row.modelUsed,
      createdAt: row.createdAt,
    };
  },

  getAiReports(): AiReportRecord[] {
    const db = getDb();
    const rows = db.select().from(aiReports).orderBy(desc(aiReports.createdAt)).all();
    return rows.map((r) => ({
      id: r.id,
      channelId: r.channelId,
      runId: r.runId,
      healthScore: r.healthScore,
      scoresBreakdown: safeJsonParse(r.scoresBreakdownJson, {
        packagingCtr: 0,
        retentionPacing: 0,
        uploadConsistency: 0,
        discoveryBrowseSearch: 0,
        subscriberConversion: 0,
      }),
      summaryMd: r.summaryMd,
      strengths: safeJsonParse(r.strengthsJson, []),
      weaknesses: safeJsonParse(r.weaknessesJson, []),
      actionPlan: safeJsonParse<ActionPlanTask[]>(r.actionPlanJson, []),
      modelUsed: r.modelUsed,
      createdAt: r.createdAt,
    }));
  },

  toggleActionTask(reportId: number, taskId: string): AiReportRecord | null {
    const db = getDb();
    const row = db.select().from(aiReports).where(eq(aiReports.id, reportId)).get();
    if (!row) return null;
    const tasks = safeJsonParse<ActionPlanTask[]>(row.actionPlanJson, []);
    const updated = tasks.map((t) => (t.id === taskId ? { ...t, completed: !t.completed } : t));
    db.update(aiReports)
      .set({ actionPlanJson: JSON.stringify(updated) })
      .where(eq(aiReports.id, reportId))
      .run();
    return this.getAiReports().find((r) => r.id === reportId) ?? null;
  },

  // Algorithm Briefings
  saveAlgorithmBriefing(
    input: Omit<AlgorithmBriefingRecord, 'id' | 'createdAt'>
  ): AlgorithmBriefingRecord {
    const db = getDb();
    const row = db
      .insert(algorithmBriefings)
      .values({
        title: input.title,
        keySignalsJson: JSON.stringify(input.keySignals),
        channelGapMappingJson: JSON.stringify(input.channelGapMapping),
        createdAt: new Date().toISOString(),
      })
      .returning()
      .get();

    return {
      id: row.id,
      title: row.title,
      keySignals: input.keySignals,
      channelGapMapping: input.channelGapMapping,
      createdAt: row.createdAt,
    };
  },

  getAlgorithmBriefings(): AlgorithmBriefingRecord[] {
    const db = getDb();
    const rows = db
      .select()
      .from(algorithmBriefings)
      .orderBy(desc(algorithmBriefings.createdAt))
      .all();
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      keySignals: safeJsonParse(r.keySignalsJson, []),
      channelGapMapping: safeJsonParse(r.channelGapMappingJson, []),
      createdAt: r.createdAt,
    }));
  },

  // Growth Ideas
  saveGrowthIdeas(
    channelId: number,
    ideas: Omit<GrowthIdeaRecord, 'id' | 'channelId' | 'createdAt'>[]
  ): GrowthIdeaRecord[] {
    const db = getDb();
    const created: GrowthIdeaRecord[] = [];
    for (const idea of ideas) {
      const row = db
        .insert(growthIdeas)
        .values({
          channelId,
          titleVariantsJson: JSON.stringify(idea.titleVariants),
          thumbnailConcept: idea.thumbnailConcept,
          hookScript: idea.hookScript,
          subStrategy: idea.subStrategy,
          impactScore: idea.impactScore,
          effortScore: idea.effortScore,
          status: idea.status || 'backlog',
          createdAt: new Date().toISOString(),
        })
        .returning()
        .get();
      created.push({
        id: row.id,
        channelId: row.channelId,
        titleVariants: idea.titleVariants,
        thumbnailConcept: row.thumbnailConcept,
        hookScript: row.hookScript,
        subStrategy: row.subStrategy,
        impactScore: row.impactScore,
        effortScore: row.effortScore,
        status: row.status as GrowthIdeaStatus,
        createdAt: row.createdAt,
      });
    }
    return created;
  },

  getGrowthIdeas(): GrowthIdeaRecord[] {
    const db = getDb();
    const rows = db.select().from(growthIdeas).orderBy(desc(growthIdeas.createdAt)).all();
    return rows.map((r) => ({
      id: r.id,
      channelId: r.channelId,
      titleVariants: safeJsonParse(r.titleVariantsJson, []),
      thumbnailConcept: r.thumbnailConcept,
      hookScript: r.hookScript,
      subStrategy: r.subStrategy,
      impactScore: r.impactScore,
      effortScore: r.effortScore,
      status: r.status as GrowthIdeaStatus,
      createdAt: r.createdAt,
    }));
  },

  updateIdeaStatus(ideaId: number, status: GrowthIdeaStatus): void {
    const db = getDb();
    db.update(growthIdeas).set({ status }).where(eq(growthIdeas.id, ideaId)).run();
  },

  deleteIdea(ideaId: number): void {
    const db = getDb();
    db.delete(growthIdeas).where(eq(growthIdeas.id, ideaId)).run();
  },

  // Settings
  getSetting(key: string, fallback = ''): string {
    const db = getDb();
    const row = db.select().from(appSettings).where(eq(appSettings.key, key)).get();
    return row?.value ?? fallback;
  },

  setSetting(key: string, value: string): void {
    const db = getDb();
    db.insert(appSettings)
      .values({ key, value })
      .onConflictDoUpdate({ target: appSettings.key, set: { value } })
      .run();
  },
};
