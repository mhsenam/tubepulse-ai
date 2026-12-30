import { sqliteTable, integer, text, real, index } from 'drizzle-orm/sqlite-core';

export const channels = sqliteTable(
  'channels',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    ytChannelHandle: text('yt_channel_handle').notNull().unique(),
    title: text('title').notNull(),
    avatarPath: text('avatar_path'),
    subscriberCount: integer('subscriber_count').notNull().default(0),
    lastScannedAt: text('last_scanned_at'),
  },
  (table) => [index('idx_channels_handle').on(table.ytChannelHandle)]
);

export const captureRuns = sqliteTable(
  'capture_runs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    channelId: integer('channel_id')
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    mode: text('mode').notNull().default('auto_scan'),
    status: text('status').notNull().default('running'),
    startedAt: text('started_at').notNull(),
    completedAt: text('completed_at'),
    extractedMetricsJson: text('extracted_metrics_json').notNull().default('{}'),
  },
  (table) => [
    index('idx_capture_runs_channel').on(table.channelId),
    index('idx_capture_runs_started').on(table.startedAt),
  ]
);

export const capturedScreenshots = sqliteTable(
  'captured_screenshots',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    runId: integer('run_id')
      .notNull()
      .references(() => captureRuns.id, { onDelete: 'cascade' }),
    pageType: text('page_type').notNull(),
    pageUrl: text('page_url').notNull(),
    filePath: text('file_path').notNull(),
    domTextExcerpt: text('dom_text_excerpt').notNull().default(''),
    capturedAt: text('captured_at').notNull(),
  },
  (table) => [index('idx_screenshots_run').on(table.runId)]
);

export const videos = sqliteTable(
  'videos',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    channelId: integer('channel_id')
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    isShort: integer('is_short', { mode: 'boolean' }).notNull().default(false),
    visibility: text('visibility').notNull().default('public'),
    publishedOrScheduledAt: text('published_or_scheduled_at'),
    views: integer('views').notNull().default(0),
    ctrPct: real('ctr_pct'),
    avgViewDurationSec: integer('avg_view_duration_sec'),
    impressions: integer('impressions'),
    lastSeenRunId: integer('last_seen_run_id').references(() => captureRuns.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [
    index('idx_videos_channel').on(table.channelId),
    index('idx_videos_visibility').on(table.visibility),
  ]
);

export const scheduleAudits = sqliteTable(
  'schedule_audits',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    channelId: integer('channel_id')
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    runId: integer('run_id')
      .notNull()
      .references(() => captureRuns.id, { onDelete: 'cascade' }),
    optimalWindowsJson: text('optimal_windows_json').notNull().default('[]'),
    detectedIssuesJson: text('detected_issues_json').notNull().default('[]'),
    recommendationsJson: text('recommendations_json').notNull().default('[]'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('idx_schedule_audits_channel').on(table.channelId)]
);

export const aiReports = sqliteTable(
  'ai_reports',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    channelId: integer('channel_id')
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    runId: integer('run_id')
      .notNull()
      .references(() => captureRuns.id, { onDelete: 'cascade' }),
    healthScore: integer('health_score').notNull().default(0),
    scoresBreakdownJson: text('scores_breakdown_json').notNull().default('{}'),
    summaryMd: text('summary_md').notNull().default(''),
    strengthsJson: text('strengths_json').notNull().default('[]'),
    weaknessesJson: text('weaknesses_json').notNull().default('[]'),
    actionPlanJson: text('action_plan_json').notNull().default('[]'),
    modelUsed: text('model_used').notNull().default('antigravity'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('idx_ai_reports_channel').on(table.channelId)]
);

export const algorithmBriefings = sqliteTable(
  'algorithm_briefings',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    title: text('title').notNull(),
    keySignalsJson: text('key_signals_json').notNull().default('[]'),
    channelGapMappingJson: text('channel_gap_mapping_json').notNull().default('[]'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('idx_algo_briefings_created').on(table.createdAt)]
);

export const growthIdeas = sqliteTable(
  'growth_ideas',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    channelId: integer('channel_id')
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    titleVariantsJson: text('title_variants_json').notNull().default('[]'),
    thumbnailConcept: text('thumbnail_concept').notNull().default(''),
    hookScript: text('hook_script').notNull().default(''),
    subStrategy: text('sub_strategy').notNull().default(''),
    impactScore: integer('impact_score').notNull().default(8),
    effortScore: integer('effort_score').notNull().default(5),
    status: text('status').notNull().default('backlog'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('idx_growth_ideas_channel').on(table.channelId),
    index('idx_growth_ideas_status').on(table.status),
  ]
);

export const appSettings = sqliteTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});
