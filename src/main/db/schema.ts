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

export const memoryNeurons = sqliteTable(
  'memory_neurons',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    channelId: integer('channel_id')
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    nodeType: text('node_type').notNull(),
    label: text('label').notNull(),
    content: text('content').notNull(),
    activationWeight: real('activation_weight').notNull().default(1.0),
    accessCount: integer('access_count').notNull().default(1),
    keywordsJson: text('keywords_json').notNull().default('[]'),
    sourceRef: text('source_ref'),
    lastActivatedAt: text('last_activated_at').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('idx_neurons_channel').on(table.channelId),
    index('idx_neurons_type').on(table.nodeType),
    index('idx_neurons_source').on(table.sourceRef),
  ]
);

export const memorySynapses = sqliteTable(
  'memory_synapses',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    fromNeuronId: integer('from_neuron_id')
      .notNull()
      .references(() => memoryNeurons.id, { onDelete: 'cascade' }),
    toNeuronId: integer('to_neuron_id')
      .notNull()
      .references(() => memoryNeurons.id, { onDelete: 'cascade' }),
    relationType: text('relation_type').notNull().default('relates_to'),
    weight: real('weight').notNull().default(0.65),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('idx_synapses_from').on(table.fromNeuronId),
    index('idx_synapses_to').on(table.toNeuronId),
  ]
);

export const chatMessages = sqliteTable(
  'chat_messages',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    sessionId: integer('session_id').notNull().default(1),
    role: text('role').notNull(),
    content: text('content').notNull(),
    activatedNeuronIdsJson: text('activated_neuron_ids_json').notNull().default('[]'),
    modelUsed: text('model_used'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('idx_chat_session').on(table.sessionId)]
);

export const cloudBackups = sqliteTable('cloud_backups', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  provider: text('provider').notNull(),
  destination: text('destination').notNull(),
  fileName: text('file_name').notNull(),
  remoteUrl: text('remote_url'),
  status: text('status').notNull().default('completed'),
  createdAt: text('created_at').notNull(),
});
