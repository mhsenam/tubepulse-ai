import Database from 'better-sqlite3';
import { drizzle, BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import * as schema from './schema';

let sqliteInstance: Database.Database | null = null;
let dbInstance: BetterSQLite3Database<typeof schema> | null = null;

export function getAppDataRoot(): string {
  const appData = process.env.APPDATA || app.getPath('appData');
  const root = path.join(appData, 'TubePulseAI');
  if (!fs.existsSync(root)) {
    fs.mkdirSync(root, { recursive: true });
  }
  return root;
}

export function getCapturesDir(runId?: number): string {
  const base = path.join(getAppDataRoot(), 'captures');
  const target = runId !== undefined ? path.join(base, String(runId)) : base;
  if (!fs.existsSync(target)) {
    fs.mkdirSync(target, { recursive: true });
  }
  return target;
}

function runAutoMigrations(sqlite: Database.Database): void {
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS channels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      yt_channel_handle TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      avatar_path TEXT,
      subscriber_count INTEGER NOT NULL DEFAULT 0,
      last_scanned_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_channels_handle ON channels(yt_channel_handle);

    CREATE TABLE IF NOT EXISTS capture_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      mode TEXT NOT NULL DEFAULT 'auto_scan',
      status TEXT NOT NULL DEFAULT 'running',
      started_at TEXT NOT NULL,
      completed_at TEXT,
      extracted_metrics_json TEXT NOT NULL DEFAULT '{}'
    );
    CREATE INDEX IF NOT EXISTS idx_capture_runs_channel ON capture_runs(channel_id);
    CREATE INDEX IF NOT EXISTS idx_capture_runs_started ON capture_runs(started_at);

    CREATE TABLE IF NOT EXISTS captured_screenshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id INTEGER NOT NULL REFERENCES capture_runs(id) ON DELETE CASCADE,
      page_type TEXT NOT NULL,
      page_url TEXT NOT NULL,
      file_path TEXT NOT NULL,
      dom_text_excerpt TEXT NOT NULL DEFAULT '',
      captured_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_screenshots_run ON captured_screenshots(run_id);

    CREATE TABLE IF NOT EXISTS videos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      is_short INTEGER NOT NULL DEFAULT 0,
      visibility TEXT NOT NULL DEFAULT 'public',
      published_or_scheduled_at TEXT,
      views INTEGER NOT NULL DEFAULT 0,
      ctr_pct REAL,
      avg_view_duration_sec INTEGER,
      impressions INTEGER,
      last_seen_run_id INTEGER REFERENCES capture_runs(id) ON DELETE SET NULL
    );
    CREATE INDEX IF NOT EXISTS idx_videos_channel ON videos(channel_id);
    CREATE INDEX IF NOT EXISTS idx_videos_visibility ON videos(visibility);

    CREATE TABLE IF NOT EXISTS schedule_audits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      run_id INTEGER NOT NULL REFERENCES capture_runs(id) ON DELETE CASCADE,
      optimal_windows_json TEXT NOT NULL DEFAULT '[]',
      detected_issues_json TEXT NOT NULL DEFAULT '[]',
      recommendations_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_schedule_audits_channel ON schedule_audits(channel_id);

    CREATE TABLE IF NOT EXISTS ai_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      run_id INTEGER NOT NULL REFERENCES capture_runs(id) ON DELETE CASCADE,
      health_score INTEGER NOT NULL DEFAULT 0,
      scores_breakdown_json TEXT NOT NULL DEFAULT '{}',
      summary_md TEXT NOT NULL DEFAULT '',
      strengths_json TEXT NOT NULL DEFAULT '[]',
      weaknesses_json TEXT NOT NULL DEFAULT '[]',
      action_plan_json TEXT NOT NULL DEFAULT '[]',
      model_used TEXT NOT NULL DEFAULT 'antigravity',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_ai_reports_channel ON ai_reports(channel_id);

    CREATE TABLE IF NOT EXISTS algorithm_briefings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      key_signals_json TEXT NOT NULL DEFAULT '[]',
      channel_gap_mapping_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_algo_briefings_created ON algorithm_briefings(created_at);

    CREATE TABLE IF NOT EXISTS growth_ideas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      title_variants_json TEXT NOT NULL DEFAULT '[]',
      thumbnail_concept TEXT NOT NULL DEFAULT '',
      hook_script TEXT NOT NULL DEFAULT '',
      sub_strategy TEXT NOT NULL DEFAULT '',
      impact_score INTEGER NOT NULL DEFAULT 8,
      effort_score INTEGER NOT NULL DEFAULT 5,
      status TEXT NOT NULL DEFAULT 'backlog',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_growth_ideas_channel ON growth_ideas(channel_id);
    CREATE INDEX IF NOT EXISTS idx_growth_ideas_status ON growth_ideas(status);

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS memory_neurons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      node_type TEXT NOT NULL,
      label TEXT NOT NULL,
      content TEXT NOT NULL,
      activation_weight REAL NOT NULL DEFAULT 1.0,
      access_count INTEGER NOT NULL DEFAULT 1,
      keywords_json TEXT NOT NULL DEFAULT '[]',
      source_ref TEXT,
      last_activated_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_neurons_channel ON memory_neurons(channel_id);
    CREATE INDEX IF NOT EXISTS idx_neurons_type ON memory_neurons(node_type);
    CREATE INDEX IF NOT EXISTS idx_neurons_source ON memory_neurons(source_ref);

    CREATE TABLE IF NOT EXISTS memory_synapses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_neuron_id INTEGER NOT NULL REFERENCES memory_neurons(id) ON DELETE CASCADE,
      to_neuron_id INTEGER NOT NULL REFERENCES memory_neurons(id) ON DELETE CASCADE,
      relation_type TEXT NOT NULL DEFAULT 'relates_to',
      weight REAL NOT NULL DEFAULT 0.65,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_synapses_from ON memory_synapses(from_neuron_id);
    CREATE INDEX IF NOT EXISTS idx_synapses_to ON memory_synapses(to_neuron_id);

    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL DEFAULT 1,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      activated_neuron_ids_json TEXT NOT NULL DEFAULT '[]',
      model_used TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_chat_session ON chat_messages(session_id);

    CREATE TABLE IF NOT EXISTS cloud_backups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      provider TEXT NOT NULL,
      destination TEXT NOT NULL,
      file_name TEXT NOT NULL,
      remote_url TEXT,
      status TEXT NOT NULL DEFAULT 'completed',
      created_at TEXT NOT NULL
    );
  `);

  // Seed default settings if absent
  const insertSetting = sqlite.prepare(
    'INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)'
  );
  insertSetting.run('timezone', 'America/New_York');
  insertSetting.run('captureWaitMs', '2400');
  insertSetting.run('reportLanguage', 'fa');
  insertSetting.run('preferredProvider', 'auto');
  insertSetting.run('preferredModel', 'auto');
  insertSetting.run('themeMode', 'dark');
  insertSetting.run('fontScale', 'md');
  insertSetting.run('keepAliveEnabled', 'true');
  insertSetting.run('keepAliveIntervalMin', '10');
}

export function initDatabase(): BetterSQLite3Database<typeof schema> {
  if (dbInstance) return dbInstance;
  const dbPath = path.join(getAppDataRoot(), 'tubepulse.db');
  sqliteInstance = new Database(dbPath);
  runAutoMigrations(sqliteInstance);
  dbInstance = drizzle(sqliteInstance, { schema });
  return dbInstance;
}

export function getDb(): BetterSQLite3Database<typeof schema> {
  if (!dbInstance) {
    return initDatabase();
  }
  return dbInstance;
}

export function closeDatabase(): void {
  if (sqliteInstance) {
    sqliteInstance.close();
    sqliteInstance = null;
    dbInstance = null;
  }
}
