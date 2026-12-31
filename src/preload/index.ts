import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '@shared/channels';
import type {
  AiEngineStatus,
  AiModelOption,
  AiReportRecord,
  AiStreamEvent,
  AlgorithmBriefingRecord,
  AppSettingsMap,
  CapturedScreenshotRecord,
  CaptureRunRecord,
  ChannelRecord,
  ChatMessageRecord,
  CloudBackupRecord,
  GoogleDriveStatus,
  GrowthIdeaRecord,
  GrowthIdeaStatus,
  MemoryNeuronRecord,
  NeuralMemoryStats,
  ScanProgressEvent,
  ScheduleAuditRecord,
  SessionKeepAliveStatus,
  StudioBounds,
  StudioSessionStatus,
  VideoRecord,
} from '@shared/types';

export interface DashboardSummary {
  channel: ChannelRecord | null;
  latestRun: CaptureRunRecord | null;
  previousRun: CaptureRunRecord | null;
  runs: CaptureRunRecord[];
  latestReport: AiReportRecord | null;
  scheduledVideos: VideoRecord[];
  recentVideos: VideoRecord[];
  latestAudit: ScheduleAuditRecord | null;
  ideasCount: number;
}

export interface TubePulseApi {
  window: {
    minimize: () => Promise<void>;
    maximize: () => Promise<boolean>;
    close: () => Promise<void>;
    isMaximized: () => Promise<boolean>;
  };
  studio: {
    setBounds: (bounds: StudioBounds) => Promise<void>;
    setVisible: (visible: boolean) => Promise<void>;
    navigate: (url: string) => Promise<void>;
    back: () => Promise<void>;
    forward: () => Promise<void>;
    reload: () => Promise<void>;
    getStatus: () => Promise<StudioSessionStatus>;
    onUrlChanged: (cb: (url: string) => void) => () => void;
  };
  cookies: {
    import: (payload: string) => Promise<{ imported: number; failed: number }>;
    export: () => Promise<string>;
    clear: () => Promise<void>;
    switchChannel: () => Promise<void>;
  };
  sessionKeepAlive: {
    getStatus: () => Promise<SessionKeepAliveStatus>;
    triggerNow: () => Promise<SessionKeepAliveStatus>;
    setEnabled: (enabled: boolean) => Promise<SessionKeepAliveStatus>;
  };
  memory: {
    getStats: () => Promise<NeuralMemoryStats>;
    syncNow: () => Promise<NeuralMemoryStats>;
    addFact: (payload: { label: string; content: string }) => Promise<MemoryNeuronRecord>;
  };
  chat: {
    getMessages: () => Promise<ChatMessageRecord[]>;
    sendMessage: (message: string) => Promise<ChatMessageRecord>;
    clear: () => Promise<boolean>;
  };
  gdrive: {
    getStatus: () => Promise<GoogleDriveStatus>;
    backupNow: (mode?: 'auto' | 'api' | 'desktop') => Promise<CloudBackupRecord>;
    setToken: (token: string) => Promise<boolean>;
    pickFolder: () => Promise<string | null>;
    openOAuthHelp: () => Promise<boolean>;
  };
  capture: {
    startAutoScan: () => Promise<CaptureRunRecord>;
    cancelScan: () => Promise<void>;
    manualSnap: () => Promise<{ run: CaptureRunRecord; screenshot: CapturedScreenshotRecord }>;
    readImage: (filePath: string) => Promise<string | null>;
    onProgress: (cb: (event: ScanProgressEvent) => void) => () => void;
  };
  ai: {
    getStatus: () => Promise<AiEngineStatus>;
    listModels: (forceRefresh?: boolean) => Promise<AiModelOption[]>;
    runDiagnostic: (runId?: number) => Promise<AiReportRecord>;
    runScheduleAudit: (runId?: number) => Promise<ScheduleAuditRecord>;
    runAlgorithmBriefing: (runId?: number) => Promise<AlgorithmBriefingRecord>;
    generateIdeas: (runId?: number) => Promise<GrowthIdeaRecord[]>;
    askScreenshot: (payload: {
      screenshotId: number;
      runId: number;
      question: string;
    }) => Promise<{ answer: string; modelUsed: string }>;
    onStream: (cb: (event: AiStreamEvent) => void) => () => void;
  };
  db: {
    getChannels: () => Promise<ChannelRecord[]>;
    getDashboardSummary: () => Promise<DashboardSummary>;
    getCaptureRuns: () => Promise<CaptureRunRecord[]>;
    getRunScreenshots: (runId: number) => Promise<CapturedScreenshotRecord[]>;
    getVideos: (channelId?: number) => Promise<VideoRecord[]>;
    getScheduleAudits: () => Promise<ScheduleAuditRecord[]>;
    getAiReports: () => Promise<AiReportRecord[]>;
    toggleActionTask: (reportId: number, taskId: string) => Promise<AiReportRecord | null>;
    getAlgorithmBriefings: () => Promise<AlgorithmBriefingRecord[]>;
    getGrowthIdeas: () => Promise<GrowthIdeaRecord[]>;
    updateIdeaStatus: (ideaId: number, status: GrowthIdeaStatus) => Promise<void>;
    deleteIdea: (ideaId: number) => Promise<void>;
  };
  settings: {
    get: () => Promise<AppSettingsMap>;
    update: (patch: Partial<AppSettingsMap>) => Promise<boolean>;
    setApiKey: (key: string) => Promise<boolean>;
  };
  export: {
    markdown: (payload: {
      fileName: string;
      content: string;
    }) => Promise<{ saved: boolean; filePath?: string }>;
    pdf: (payload: {
      fileName: string;
      title: string;
      content: string;
      isRtl?: boolean;
    }) => Promise<{ saved: boolean; filePath?: string }>;
    fullReport: (format: 'md' | 'pdf') => Promise<{ saved: boolean; filePath?: string }>;
  };
}

const api: TubePulseApi = {
  window: {
    minimize: () => ipcRenderer.invoke(IPC.WIN_MINIMIZE),
    maximize: () => ipcRenderer.invoke(IPC.WIN_MAXIMIZE),
    close: () => ipcRenderer.invoke(IPC.WIN_CLOSE),
    isMaximized: () => ipcRenderer.invoke(IPC.WIN_IS_MAXIMIZED),
  },
  studio: {
    setBounds: (bounds) => ipcRenderer.invoke(IPC.STUDIO_SET_BOUNDS, bounds),
    setVisible: (visible) => ipcRenderer.invoke(IPC.STUDIO_SET_VISIBLE, visible),
    navigate: (url) => ipcRenderer.invoke(IPC.STUDIO_NAVIGATE, url),
    back: () => ipcRenderer.invoke(IPC.STUDIO_BACK),
    forward: () => ipcRenderer.invoke(IPC.STUDIO_FORWARD),
    reload: () => ipcRenderer.invoke(IPC.STUDIO_RELOAD),
    getStatus: () => ipcRenderer.invoke(IPC.STUDIO_STATUS),
    onUrlChanged: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, url: string) => cb(url);
      ipcRenderer.on(IPC.STUDIO_URL_CHANGED, listener);
      return () => ipcRenderer.removeListener(IPC.STUDIO_URL_CHANGED, listener);
    },
  },
  cookies: {
    import: (payload) => ipcRenderer.invoke(IPC.COOKIES_IMPORT, payload),
    export: () => ipcRenderer.invoke(IPC.COOKIES_EXPORT),
    clear: () => ipcRenderer.invoke(IPC.COOKIES_CLEAR),
    switchChannel: () => ipcRenderer.invoke(IPC.COOKIES_SWITCH_CHANNEL),
  },
  sessionKeepAlive: {
    getStatus: () => ipcRenderer.invoke(IPC.SESSION_KEEPALIVE_STATUS),
    triggerNow: () => ipcRenderer.invoke(IPC.SESSION_KEEPALIVE_TRIGGER),
    setEnabled: (enabled) => ipcRenderer.invoke(IPC.SESSION_KEEPALIVE_TOGGLE, enabled),
  },
  memory: {
    getStats: () => ipcRenderer.invoke(IPC.MEMORY_GET_STATS),
    syncNow: () => ipcRenderer.invoke(IPC.MEMORY_SYNC_NOW),
    addFact: (payload) => ipcRenderer.invoke(IPC.MEMORY_ADD_FACT, payload),
  },
  chat: {
    getMessages: () => ipcRenderer.invoke(IPC.CHAT_GET_MESSAGES),
    sendMessage: (message) => ipcRenderer.invoke(IPC.CHAT_SEND_MESSAGE, message),
    clear: () => ipcRenderer.invoke(IPC.CHAT_CLEAR),
  },
  gdrive: {
    getStatus: () => ipcRenderer.invoke(IPC.GDRIVE_STATUS),
    backupNow: (mode) => ipcRenderer.invoke(IPC.GDRIVE_BACKUP_NOW, mode),
    setToken: (token) => ipcRenderer.invoke(IPC.GDRIVE_SET_TOKEN, token),
    pickFolder: () => ipcRenderer.invoke(IPC.GDRIVE_PICK_FOLDER),
    openOAuthHelp: () => ipcRenderer.invoke(IPC.GDRIVE_OPEN_OAUTH_HELP),
  },
  capture: {
    startAutoScan: () => ipcRenderer.invoke(IPC.CAPTURE_START_AUTO_SCAN),
    cancelScan: () => ipcRenderer.invoke(IPC.CAPTURE_CANCEL_SCAN),
    manualSnap: () => ipcRenderer.invoke(IPC.CAPTURE_MANUAL_SNAP),
    readImage: (filePath) => ipcRenderer.invoke(IPC.CAPTURE_READ_IMAGE, filePath),
    onProgress: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, ev: ScanProgressEvent) => cb(ev);
      ipcRenderer.on(IPC.CAPTURE_PROGRESS, listener);
      return () => ipcRenderer.removeListener(IPC.CAPTURE_PROGRESS, listener);
    },
  },
  ai: {
    getStatus: () => ipcRenderer.invoke(IPC.AI_STATUS),
    listModels: (forceRefresh) => ipcRenderer.invoke(IPC.AI_LIST_MODELS, forceRefresh),
    runDiagnostic: (runId) => ipcRenderer.invoke(IPC.AI_RUN_DIAGNOSTIC, runId),
    runScheduleAudit: (runId) => ipcRenderer.invoke(IPC.AI_RUN_SCHEDULE_AUDIT, runId),
    runAlgorithmBriefing: (runId) => ipcRenderer.invoke(IPC.AI_RUN_ALGORITHM_BRIEFING, runId),
    generateIdeas: (runId) => ipcRenderer.invoke(IPC.AI_GENERATE_IDEAS, runId),
    askScreenshot: (payload) => ipcRenderer.invoke(IPC.AI_ASK_SCREENSHOT, payload),
    onStream: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, ev: AiStreamEvent) => cb(ev);
      ipcRenderer.on(IPC.AI_STREAM, listener);
      return () => ipcRenderer.removeListener(IPC.AI_STREAM, listener);
    },
  },
  db: {
    getChannels: () => ipcRenderer.invoke(IPC.DB_GET_CHANNELS),
    getDashboardSummary: () => ipcRenderer.invoke(IPC.DB_GET_DASHBOARD_SUMMARY),
    getCaptureRuns: () => ipcRenderer.invoke(IPC.DB_GET_CAPTURE_RUNS),
    getRunScreenshots: (runId) => ipcRenderer.invoke(IPC.DB_GET_RUN_SCREENSHOTS, runId),
    getVideos: (channelId) => ipcRenderer.invoke(IPC.DB_GET_VIDEOS, channelId),
    getScheduleAudits: () => ipcRenderer.invoke(IPC.DB_GET_SCHEDULE_AUDITS),
    getAiReports: () => ipcRenderer.invoke(IPC.DB_GET_AI_REPORTS),
    toggleActionTask: (reportId, taskId) =>
      ipcRenderer.invoke(IPC.DB_TOGGLE_ACTION_TASK, reportId, taskId),
    getAlgorithmBriefings: () => ipcRenderer.invoke(IPC.DB_GET_ALGORITHM_BRIEFINGS),
    getGrowthIdeas: () => ipcRenderer.invoke(IPC.DB_GET_GROWTH_IDEAS),
    updateIdeaStatus: (ideaId, status) =>
      ipcRenderer.invoke(IPC.DB_UPDATE_IDEA_STATUS, ideaId, status),
    deleteIdea: (ideaId) => ipcRenderer.invoke(IPC.DB_DELETE_IDEA, ideaId),
  },
  settings: {
    get: () => ipcRenderer.invoke(IPC.SETTINGS_GET),
    update: (patch) => ipcRenderer.invoke(IPC.SETTINGS_UPDATE, patch),
    setApiKey: (key) => ipcRenderer.invoke(IPC.SETTINGS_SET_API_KEY, key),
  },
  export: {
    markdown: (payload) => ipcRenderer.invoke(IPC.EXPORT_MARKDOWN, payload),
    pdf: (payload) => ipcRenderer.invoke(IPC.EXPORT_PDF, payload),
    fullReport: (format) => ipcRenderer.invoke(IPC.EXPORT_FULL_REPORT, format),
  },
};

contextBridge.exposeInMainWorld('tubepulse', api);
