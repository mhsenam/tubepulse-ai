export type PageRoute =
  | 'dashboard'
  | 'chat'
  | 'studio'
  | 'vault'
  | 'schedule'
  | 'diagnostic'
  | 'algorithm'
  | 'ideas';

export type CapturePageType =
  | 'dashboard'
  | 'content_videos'
  | 'content_shorts'
  | 'analytics_overview'
  | 'analytics_content'
  | 'analytics_audience'
  | 'manual_snap';

export interface StudioBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface StudioSessionStatus {
  loggedIn: boolean;
  currentUrl: string;
  channelHandle?: string;
  channelTitle?: string;
  cookieCount: number;
  checkedAt: string;
}

export type AiProviderKind =
  | 'antigravity_cli'
  | 'claude_cli'
  | 'codex_cli'
  | 'google_adc'
  | 'gemini_oauth'
  | 'gemini_api_key'
  | 'none';

export type PreferredProviderSetting =
  | 'auto'
  | 'antigravity_cli'
  | 'claude_cli'
  | 'codex_cli'
  | 'gemini_fallback';

export interface DetectedProviderInfo {
  id: 'antigravity_cli' | 'claude_cli' | 'codex_cli' | 'gemini_fallback';
  name: string;
  available: boolean;
  binaryPath?: string;
  version?: string;
  details: string;
}

export interface AiModelOption {
  id: string;
  label: string;
  provider: PreferredProviderSetting;
}

export interface AiEngineStatus {
  ready: boolean;
  provider: AiProviderKind;
  binaryPath?: string;
  model: string;
  authenticated: boolean;
  details: string;
  detectedProviders: DetectedProviderInfo[];
  checkedAt: string;
}

export interface ChannelRecord {
  id: number;
  ytChannelHandle: string;
  title: string;
  avatarPath: string | null;
  subscriberCount: number;
  lastScannedAt: string | null;
}

export interface ExtractedMetrics {
  channelTitle?: string;
  channelHandle?: string;
  subscriberCount?: number;
  views28d?: number;
  watchTimeHours28d?: number;
  avgCtrPct?: number;
  avgViewDurationSec?: number;
  impressions28d?: number;
  returningViewers?: number;
  newViewers?: number;
  scheduledCount?: number;
  videos?: ExtractedVideoItem[];
}

export interface ExtractedVideoItem {
  title: string;
  isShort: boolean;
  visibility: 'public' | 'scheduled' | 'unlisted' | 'private' | 'draft';
  publishedOrScheduledAt: string | null;
  views: number;
  ctrPct: number | null;
  avgViewDurationSec: number | null;
  impressions: number | null;
}

export interface CaptureRunRecord {
  id: number;
  channelId: number;
  mode: 'auto_scan' | 'manual_snap';
  status: 'running' | 'completed' | 'cancelled' | 'failed';
  startedAt: string;
  completedAt: string | null;
  extractedMetrics: ExtractedMetrics;
  screenshots?: CapturedScreenshotRecord[];
}

export interface CapturedScreenshotRecord {
  id: number;
  runId: number;
  pageType: CapturePageType;
  pageUrl: string;
  filePath: string;
  domTextExcerpt: string;
  capturedAt: string;
}

export interface VideoRecord {
  id: number;
  channelId: number;
  title: string;
  isShort: boolean;
  visibility: string;
  publishedOrScheduledAt: string | null;
  views: number;
  ctrPct: number | null;
  avgViewDurationSec: number | null;
  impressions: number | null;
  lastSeenRunId: number | null;
}

export interface OptimalWindow {
  day: string;
  timeRange: string;
  intensity: 'peak' | 'high' | 'medium';
  reason: string;
}

export interface ScheduleIssue {
  videoTitle: string;
  scheduledAt: string;
  severity: 'critical' | 'warning' | 'info';
  issue: string;
}

export interface ScheduleRecommendation {
  videoTitle: string;
  currentSlot: string;
  recommendedSlot: string;
  reasoning: string;
}

export interface ScheduleAuditRecord {
  id: number;
  channelId: number;
  runId: number;
  optimalWindows: OptimalWindow[];
  detectedIssues: ScheduleIssue[];
  recommendations: ScheduleRecommendation[];
  createdAt: string;
}

export interface ScoresBreakdown {
  packagingCtr: number;
  retentionPacing: number;
  uploadConsistency: number;
  discoveryBrowseSearch: number;
  subscriberConversion: number;
}

export interface DiagnosticItem {
  title: string;
  evidence: string;
  impact: 'high' | 'medium' | 'low';
}

export interface ActionPlanTask {
  id: string;
  phase: 'quick_wins' | 'structural_fixes' | 'long_term_bets';
  title: string;
  description: string;
  expectedImpact: string;
  completed: boolean;
}

export interface AiReportRecord {
  id: number;
  channelId: number;
  runId: number;
  healthScore: number;
  scoresBreakdown: ScoresBreakdown;
  summaryMd: string;
  strengths: DiagnosticItem[];
  weaknesses: DiagnosticItem[];
  actionPlan: ActionPlanTask[];
  modelUsed: string;
  createdAt: string;
}

export interface AlgorithmSignal {
  signalName: string;
  weight: 'critical' | 'high' | 'emerging';
  explanation: string;
  benchmark: string;
}

export interface ChannelGapMapping {
  signalName: string;
  channelStatus: 'strong' | 'needs_work' | 'critical_gap';
  observedEvidence: string;
  tacticalFix: string;
}

export interface AlgorithmBriefingRecord {
  id: number;
  title: string;
  keySignals: AlgorithmSignal[];
  channelGapMapping: ChannelGapMapping[];
  createdAt: string;
}

export type GrowthIdeaStatus = 'backlog' | 'scripting' | 'filming' | 'scheduled' | 'published';

export interface TitleVariant {
  title: string;
  curiosityGap: string;
  estimatedCtrBoost: string;
}

export interface GrowthIdeaRecord {
  id: number;
  channelId: number;
  titleVariants: TitleVariant[];
  thumbnailConcept: string;
  hookScript: string;
  subStrategy: string;
  impactScore: number;
  effortScore: number;
  status: GrowthIdeaStatus;
  createdAt: string;
}

export interface ScanProgressEvent {
  runId: number;
  stage: 'navigating' | 'settling' | 'capturing' | 'extracting' | 'completed' | 'cancelled' | 'error';
  stepIndex: number;
  totalSteps: number;
  pageType?: CapturePageType;
  label: string;
  latestScreenshot?: CapturedScreenshotRecord;
  error?: string;
}

export interface AiStreamEvent {
  taskType: 'diagnostic' | 'schedule' | 'algorithm' | 'ideas' | 'quick_ask' | 'chat';
  status: 'starting' | 'running' | 'completed' | 'error';
  message: string;
  chunk?: string;
}

export type ThemeMode = 'dark' | 'light' | 'system';
export type FontScale = 'sm' | 'md' | 'lg' | 'xl';

export interface SessionKeepAliveStatus {
  enabled: boolean;
  running: boolean;
  intervalMinutes: number;
  lastRefreshAt: string | null;
  lastResult: 'ok' | 'needs_login' | 'error' | 'idle';
  refreshCount: number;
  message: string;
}

export type NeuronType =
  | 'channel_identity'
  | 'video'
  | 'metric_trend'
  | 'strength'
  | 'weakness'
  | 'schedule_rule'
  | 'algorithm_signal'
  | 'idea'
  | 'chat_fact'
  | 'screenshot_insight';

export interface MemoryNeuronRecord {
  id: number;
  channelId: number;
  nodeType: NeuronType;
  label: string;
  content: string;
  activationWeight: number;
  accessCount: number;
  keywords: string[];
  sourceRef: string | null;
  lastActivatedAt: string;
  createdAt: string;
}

export interface MemorySynapseRecord {
  id: number;
  fromNeuronId: number;
  toNeuronId: number;
  relationType: string;
  weight: number;
}

export interface NeuralMemoryStats {
  totalNeurons: number;
  totalSynapses: number;
  byType: Record<string, number>;
  topNeurons: MemoryNeuronRecord[];
  synapses: MemorySynapseRecord[];
  lastSyncedAt: string | null;
}

export interface ChatMessageRecord {
  id: number;
  sessionId: number;
  role: 'user' | 'assistant';
  content: string;
  activatedNeuronIds: number[];
  modelUsed: string | null;
  createdAt: string;
}

export interface CloudBackupRecord {
  id: number;
  provider: 'google_drive_api' | 'google_drive_desktop';
  destination: string;
  fileName: string;
  remoteUrl: string | null;
  status: 'completed' | 'failed';
  createdAt: string;
}

export interface GoogleDriveStatus {
  desktopDrivePath: string | null;
  hasApiToken: boolean;
  autoBackupEnabled: boolean;
  lastBackupAt: string | null;
  backups: CloudBackupRecord[];
}

export interface AppSettingsMap {
  timezone: string;
  captureWaitMs: number;
  reportLanguage: 'fa' | 'en';
  preferredProvider: PreferredProviderSetting;
  preferredModel: string;
  themeMode: ThemeMode;
  fontScale: FontScale;
  hasGeminiApiKey: boolean;
}
