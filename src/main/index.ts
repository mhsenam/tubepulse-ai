import { app, BrowserWindow, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { initDatabase, closeDatabase } from './db/index';
import { dbRepo } from './db/repository';
import { secureStore } from './security/secureStore';
import { StudioBrowserManager } from './browser/studioBrowser';
import { cookieManager } from './browser/cookieManager';
import { SessionKeepAliveWorker } from './browser/sessionKeepAlive';
import { CaptureEngine } from './browser/captureEngine';
import { neuralMemory } from './memory/neuralMemory';
import { googleDriveBackup } from './backup/googleDriveBackup';
import { AiProviderService } from './ai/aiProvider';
import {
  ALGORITHM_BRIEFING_JSON_SCHEMA,
  DIAGNOSTIC_JSON_SCHEMA,
  GROWTH_IDEAS_JSON_SCHEMA,
  SCHEDULE_AUDIT_JSON_SCHEMA,
} from './ai/schemas';
import {
  buildAlgorithmBriefingPrompt,
  buildDiagnosticPrompt,
  buildGrowthIdeasPrompt,
  buildQuickAskPrompt,
  buildScheduleAuditPrompt,
} from './ai/prompts';
import { exporter } from './export/exporter';
import { IPC } from '@shared/channels';
import type {
  AiReportRecord,
  AlgorithmBriefingRecord,
  AppSettingsMap,
  GrowthIdeaRecord,
  GrowthIdeaStatus,
  ScheduleAuditRecord,
  StudioBounds,
} from '@shared/types';

// Disable AutomationControlled flag so Google Login works cleanly inside embedded Chromium
app.commandLine.appendSwitch('disable-blink-features', 'AutomationControlled');

let mainWindow: BrowserWindow | null = null;
let studioBrowser: StudioBrowserManager | null = null;
let sessionKeepAlive: SessionKeepAliveWorker | null = null;
let captureEngine: CaptureEngine | null = null;
let aiProvider: AiProviderService | null = null;

function createMainWindow(): void {
  const iconCandidates = [
    path.join(process.resourcesPath, 'build', 'icon.ico'),
    path.join(__dirname, '../../build/icon.ico'),
    path.join(__dirname, '../../build/icon.png'),
  ];
  const windowIcon = iconCandidates.find((p) => fs.existsSync(p));

  mainWindow = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1120,
    minHeight: 720,
    frame: false,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'hidden',
    backgroundColor: process.platform === 'darwin' ? '#00000000' : '#06060A',
    vibrancy: process.platform === 'darwin' ? 'under-window' : undefined,
    visualEffectState: process.platform === 'darwin' ? 'active' : undefined,
    icon: windowIcon,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  // Auto-recover if Chromium renderer ever crashes (prevents black screen)
  mainWindow.webContents.on('render-process-gone', (_e, details) => {
    if (details.reason !== 'clean-exit' && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.reload();
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  studioBrowser = new StudioBrowserManager(mainWindow);
  sessionKeepAlive = new SessionKeepAliveWorker(studioBrowser);
  sessionKeepAlive.start();
  captureEngine = new CaptureEngine(studioBrowser, mainWindow);
  aiProvider = new AiProviderService(mainWindow);

  // Sync Neural Memory Graph on startup so AI Chat is immediately ready
  try {
    neuralMemory.syncChannelBrain();
  } catch {
    // non-fatal on fresh DB
  }

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    mainWindow.loadURL(devServerUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    sessionKeepAlive?.stop();
    sessionKeepAlive = null;
    studioBrowser?.destroy();
    studioBrowser = null;
    captureEngine = null;
    aiProvider = null;
    mainWindow = null;
  });
}

function getLatestRunContext(runId?: number) {
  const runs = dbRepo.getCaptureRuns(10);
  const targetRun = runId ? runs.find((r) => r.id === runId) : runs[0];
  if (!targetRun) {
    throw new Error(
      'No capture run found yet. Open Studio Browser and run "Full Auto-Scan" or "Snap Screen" first.'
    );
  }
  const screenshots = dbRepo.getRunScreenshots(targetRun.id);
  const videos = dbRepo.getVideos(targetRun.channelId);
  return { run: targetRun, screenshots, videos };
}

function registerIpcHandlers(): void {
  // Window controls
  ipcMain.handle(IPC.WIN_MINIMIZE, () => mainWindow?.minimize());
  ipcMain.handle(IPC.WIN_MAXIMIZE, () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
    return mainWindow.isMaximized();
  });
  ipcMain.handle(IPC.WIN_CLOSE, () => mainWindow?.close());
  ipcMain.handle(IPC.WIN_IS_MAXIMIZED, () => mainWindow?.isMaximized() ?? false);

  // Studio Browser controls
  ipcMain.handle(IPC.STUDIO_SET_BOUNDS, (_e, bounds: StudioBounds) => {
    studioBrowser?.setBounds(bounds);
  });
  ipcMain.handle(IPC.STUDIO_SET_VISIBLE, (_e, visible: boolean) => {
    studioBrowser?.setVisible(visible);
  });
  ipcMain.handle(IPC.STUDIO_NAVIGATE, (_e, url: string) => studioBrowser?.navigate(url));
  ipcMain.handle(IPC.STUDIO_BACK, () => studioBrowser?.goBack());
  ipcMain.handle(IPC.STUDIO_FORWARD, () => studioBrowser?.goForward());
  ipcMain.handle(IPC.STUDIO_RELOAD, () => studioBrowser?.reload());
  ipcMain.handle(IPC.STUDIO_STATUS, () => studioBrowser?.getSessionStatus());

  // Cookie Manager
  ipcMain.handle(IPC.COOKIES_IMPORT, (_e, payload: string) => {
    if (!studioBrowser) throw new Error('Studio browser unavailable');
    return cookieManager.importCookies(payload, studioBrowser);
  });
  ipcMain.handle(IPC.COOKIES_EXPORT, () => cookieManager.exportCookies());
  ipcMain.handle(IPC.COOKIES_CLEAR, () => {
    if (!studioBrowser) throw new Error('Studio browser unavailable');
    return cookieManager.clearSession(studioBrowser);
  });
  ipcMain.handle(IPC.COOKIES_SWITCH_CHANNEL, () => {
    if (!studioBrowser) throw new Error('Studio browser unavailable');
    return cookieManager.switchChannel(studioBrowser);
  });

  // Session Keep-Alive Worker
  ipcMain.handle(IPC.SESSION_KEEPALIVE_STATUS, () => sessionKeepAlive?.getStatus());
  ipcMain.handle(IPC.SESSION_KEEPALIVE_TRIGGER, () => sessionKeepAlive?.refreshNow());
  ipcMain.handle(IPC.SESSION_KEEPALIVE_TOGGLE, (_e, enabled: boolean) =>
    sessionKeepAlive?.setEnabled(Boolean(enabled))
  );

  // Neural Memory Brain & AI Channel Chat
  ipcMain.handle(IPC.MEMORY_GET_STATS, () => neuralMemory.getStats());
  ipcMain.handle(IPC.MEMORY_SYNC_NOW, () => neuralMemory.syncChannelBrain());
  ipcMain.handle(IPC.MEMORY_ADD_FACT, (_e, payload: { label: string; content: string }) =>
    neuralMemory.addUserFact(payload.label, payload.content)
  );
  ipcMain.handle(IPC.CHAT_GET_MESSAGES, () => neuralMemory.getChatMessages(60));
  ipcMain.handle(IPC.CHAT_CLEAR, () => {
    neuralMemory.clearChat();
    dbRepo.setSetting('chatAgyConversationId', '');
    return true;
  });
  ipcMain.handle(IPC.CHAT_SEND_MESSAGE, async (_e, userMessage: string) => {
    if (!aiProvider) throw new Error('AI provider unavailable');
    const cleanMsg = userMessage.trim();
    if (!cleanMsg) throw new Error('Message cannot be empty.');

    if (neuralMemory.getStats().totalNeurons === 0) {
      neuralMemory.syncChannelBrain();
    }

    const priorHistory = neuralMemory.getChatMessages(10);
    neuralMemory.saveChatMessage({ role: 'user', content: cleanMsg });

    const activationQuery = [
      cleanMsg,
      ...priorHistory.slice(-2).map((m) => m.content.slice(-300)),
    ].join(' ');

    const savedConvId = dbRepo.getSetting('chatAgyConversationId', '').trim();
    const isContinuing = Boolean(savedConvId && priorHistory.length > 0);

    // Compact, high-signal neural memory: fewer neurons when resuming cached conversation
    const activeNeurons = neuralMemory.activateSubgraph(activationQuery, isContinuing ? 5 : 9);
    const lang = (dbRepo.getSetting('reportLanguage', 'fa') as 'fa' | 'en') || 'fa';
    const tz = dbRepo.getSetting('timezone', 'America/New_York');

    const memoryBlock = activeNeurons
      .map(
        (n) =>
          `- [${n.nodeType} | ${n.label}]: ${n.content.replace(/\s+/g, ' ').slice(0, 260)}`
      )
      .join('\n');

    const toneRule =
      lang === 'fa'
        ? 'لحن: خیلی خودمونی، رفیقانه، باهوش، کوتاه و مستقیم به فارسی محاوره‌ای تمیز (با Markdown). سریع و بدون حاشیه جواب بده.'
        : 'Tone: Warm, smart, concise YouTube growth buddy using clean Markdown.';

    let prompt: string;
    if (isContinuing) {
      // Fast continuation prompt (reuses Antigravity conversation cache!)
      prompt = `${toneRule}
[Relevant Channel Memory]:
${memoryBlock}

[Creator]: ${cleanMsg}`;
    } else {
      const historyBlock = priorHistory
        .slice(-6)
        .map((m) => `[${m.role === 'user' ? 'Creator' : 'AI'}]: ${m.content.slice(-1200)}`)
        .join('\n');

      prompt = `You are TubePulse AI — the creator's smart, friendly YouTube growth buddy. Timezone: ${tz} (show NY ET + Tehran in parentheses).
${toneRule}

=== CREATOR MESSAGE ===
${cleanMsg}

=== RECENT CHAT ===
${historyBlock || '(New chat)'}

=== CHANNEL NEURAL MEMORY ===
${memoryBlock || 'No channel data scanned yet.'}`;
    }

    let result: { answer: string; modelUsed: string; conversationId?: string };
    try {
      result = await aiProvider.runMemoryChat({
        prompt,
        conversationId: isContinuing ? savedConvId : undefined,
        effort: 'low',
      });
    } catch {
      // If resuming old conversation failed, retry fresh with recent history
      dbRepo.setSetting('chatAgyConversationId', '');
      const fallbackHistory = priorHistory
        .slice(-6)
        .map((m) => `[${m.role === 'user' ? 'Creator' : 'AI'}]: ${m.content.slice(-1200)}`)
        .join('\n');
      result = await aiProvider.runMemoryChat({
        prompt: `${toneRule}\n\n=== CREATOR MESSAGE ===\n${cleanMsg}\n\n=== RECENT CHAT ===\n${fallbackHistory}\n\n=== CHANNEL NEURAL MEMORY ===\n${memoryBlock}`,
        effort: 'low',
      });
    }

    if (result.conversationId) {
      dbRepo.setSetting('chatAgyConversationId', result.conversationId);
    }

    const saved = neuralMemory.saveChatMessage({
      role: 'assistant',
      content: result.answer,
      activatedNeuronIds: activeNeurons.map((n) => n.id),
      modelUsed: result.modelUsed,
    });

    // Consolidate chat turn into Neural Memory Graph
    try {
      const channel = dbRepo.getPrimaryChannel();
      if (channel) {
        const turnNeuronId = neuralMemory.upsertNeuron({
          channelId: channel.id,
          nodeType: 'chat_fact',
          label: `Chat: ${cleanMsg.slice(0, 48)}`,
          content: `سوال: ${cleanMsg}\nپاسخ: ${result.answer.slice(0, 380)}`,
          sourceRef: `chat:${saved.id}`,
          weight: 1.4,
        });
        for (const n of activeNeurons.slice(0, 3)) {
          neuralMemory.connectSynapse(turnNeuronId, n.id, 'remembers', 0.8);
        }
      }
    } catch {
      // non-fatal
    }

    return saved;
  });

  // Google Drive Cloud Backup
  ipcMain.handle(IPC.GDRIVE_STATUS, () => googleDriveBackup.getStatus());
  ipcMain.handle(IPC.GDRIVE_BACKUP_NOW, (_e, mode?: 'auto' | 'api' | 'desktop') =>
    googleDriveBackup.backupNow(mode || 'auto')
  );
  ipcMain.handle(IPC.GDRIVE_SET_TOKEN, (_e, token: string) =>
    googleDriveBackup.setApiToken(token)
  );
  ipcMain.handle(IPC.GDRIVE_PICK_FOLDER, () => {
    if (!mainWindow) throw new Error('Main window unavailable');
    return googleDriveBackup.pickSyncFolder(mainWindow);
  });
  ipcMain.handle(IPC.GDRIVE_OPEN_OAUTH_HELP, () => {
    googleDriveBackup.openOAuthHelper();
    return true;
  });

  // Capture Engine
  ipcMain.handle(IPC.CAPTURE_START_AUTO_SCAN, async () => {
    if (!captureEngine) throw new Error('Capture engine unavailable');
    const res = await captureEngine.startFullAutoScan();
    try {
      neuralMemory.syncChannelBrain();
    } catch {
      // non-fatal
    }
    return res;
  });
  ipcMain.handle(IPC.CAPTURE_CANCEL_SCAN, () => {
    captureEngine?.cancelScan();
  });
  ipcMain.handle(IPC.CAPTURE_MANUAL_SNAP, () => {
    if (!captureEngine) throw new Error('Capture engine unavailable');
    return captureEngine.manualSnapCurrentPage();
  });
  ipcMain.handle(IPC.CAPTURE_READ_IMAGE, (_e, filePath: string) => {
    if (!filePath || !fs.existsSync(filePath)) return null;
    const b64 = fs.readFileSync(filePath).toString('base64');
    return `data:image/png;base64,${b64}`;
  });

  // AI Engine
  ipcMain.handle(IPC.AI_STATUS, () => aiProvider?.getStatus());
  ipcMain.handle(IPC.AI_LIST_MODELS, (_e, forceRefresh?: boolean) =>
    aiProvider?.listModels(Boolean(forceRefresh))
  );

  ipcMain.handle(IPC.AI_RUN_DIAGNOSTIC, async (_e, runId?: number) => {
    if (!aiProvider) throw new Error('AI provider unavailable');
    const { run, screenshots, videos } = getLatestRunContext(runId);
    const lang = (dbRepo.getSetting('reportLanguage', 'fa') as 'fa' | 'en') || 'fa';
    const prompt = buildDiagnosticPrompt(screenshots, videos, lang);

    const { data, modelUsed } = await aiProvider.runStructuredAnalysis<
      Omit<AiReportRecord, 'id' | 'channelId' | 'runId' | 'modelUsed' | 'createdAt'>
    >({
      taskType: 'diagnostic',
      prompt,
      schema: DIAGNOSTIC_JSON_SCHEMA,
      screenshots,
    });

    return dbRepo.saveAiReport({
      channelId: run.channelId,
      runId: run.id,
      healthScore: data.healthScore,
      scoresBreakdown: data.scoresBreakdown,
      summaryMd: data.summaryMd,
      strengths: data.strengths || [],
      weaknesses: data.weaknesses || [],
      actionPlan: (data.actionPlan || []).map((t, i) => ({
        ...t,
        id: t.id || `task_${Date.now()}_${i}`,
        completed: Boolean(t.completed),
      })),
      modelUsed,
    });
  });

  ipcMain.handle(IPC.AI_RUN_SCHEDULE_AUDIT, async (_e, runId?: number) => {
    if (!aiProvider) throw new Error('AI provider unavailable');
    const { run, screenshots, videos } = getLatestRunContext(runId);
    const lang = (dbRepo.getSetting('reportLanguage', 'fa') as 'fa' | 'en') || 'fa';
    const timezone = dbRepo.getSetting('timezone', 'America/New_York');
    const prompt = buildScheduleAuditPrompt(screenshots, videos, timezone, lang);

    const { data } = await aiProvider.runStructuredAnalysis<
      Omit<ScheduleAuditRecord, 'id' | 'channelId' | 'runId' | 'createdAt'>
    >({
      taskType: 'schedule',
      prompt,
      schema: SCHEDULE_AUDIT_JSON_SCHEMA,
      screenshots,
    });

    return dbRepo.saveScheduleAudit({
      channelId: run.channelId,
      runId: run.id,
      optimalWindows: data.optimalWindows || [],
      detectedIssues: data.detectedIssues || [],
      recommendations: data.recommendations || [],
    });
  });

  ipcMain.handle(IPC.AI_RUN_ALGORITHM_BRIEFING, async (_e, runId?: number) => {
    if (!aiProvider) throw new Error('AI provider unavailable');
    const { screenshots, videos } = getLatestRunContext(runId);
    const lang = (dbRepo.getSetting('reportLanguage', 'fa') as 'fa' | 'en') || 'fa';
    const prompt = buildAlgorithmBriefingPrompt(screenshots, videos, lang);

    const { data } = await aiProvider.runStructuredAnalysis<
      Omit<AlgorithmBriefingRecord, 'id' | 'createdAt'>
    >({
      taskType: 'algorithm',
      prompt,
      schema: ALGORITHM_BRIEFING_JSON_SCHEMA,
      screenshots,
    });

    return dbRepo.saveAlgorithmBriefing({
      title: data.title,
      keySignals: data.keySignals || [],
      channelGapMapping: data.channelGapMapping || [],
    });
  });

  ipcMain.handle(IPC.AI_GENERATE_IDEAS, async (_e, runId?: number) => {
    if (!aiProvider) throw new Error('AI provider unavailable');
    const { run, screenshots, videos } = getLatestRunContext(runId);
    const lang = (dbRepo.getSetting('reportLanguage', 'fa') as 'fa' | 'en') || 'fa';
    const prompt = buildGrowthIdeasPrompt(screenshots, videos, lang);

    const { data } = await aiProvider.runStructuredAnalysis<{
      ideas: Omit<GrowthIdeaRecord, 'id' | 'channelId' | 'createdAt'>[];
    }>({
      taskType: 'ideas',
      prompt,
      schema: GROWTH_IDEAS_JSON_SCHEMA,
      screenshots,
    });

    return dbRepo.saveGrowthIdeas(
      run.channelId,
      (data.ideas || []).map((i) => ({ ...i, status: 'backlog' as GrowthIdeaStatus }))
    );
  });

  ipcMain.handle(
    IPC.AI_ASK_SCREENSHOT,
    async (_e, payload: { screenshotId: number; runId: number; question: string }) => {
      if (!aiProvider) throw new Error('AI provider unavailable');
      const shots = dbRepo.getRunScreenshots(payload.runId);
      const shot = shots.find((s) => s.id === payload.screenshotId);
      if (!shot) throw new Error('Screenshot not found');
      const lang = (dbRepo.getSetting('reportLanguage', 'fa') as 'fa' | 'en') || 'fa';
      const prompt = buildQuickAskPrompt(shot, payload.question, lang);
      return aiProvider.runFreeformQuestion({ prompt, screenshot: shot });
    }
  );

  // Database Queries
  ipcMain.handle(IPC.DB_GET_CHANNELS, () => dbRepo.getChannels());
  ipcMain.handle(IPC.DB_GET_CAPTURE_RUNS, () => dbRepo.getCaptureRuns(30));
  ipcMain.handle(IPC.DB_GET_RUN_SCREENSHOTS, (_e, runId: number) => dbRepo.getRunScreenshots(runId));
  ipcMain.handle(IPC.DB_GET_VIDEOS, (_e, channelId?: number) => dbRepo.getVideos(channelId));
  ipcMain.handle(IPC.DB_GET_SCHEDULE_AUDITS, () => dbRepo.getScheduleAudits());
  ipcMain.handle(IPC.DB_GET_AI_REPORTS, () => dbRepo.getAiReports());
  ipcMain.handle(IPC.DB_TOGGLE_ACTION_TASK, (_e, reportId: number, taskId: string) =>
    dbRepo.toggleActionTask(reportId, taskId)
  );
  ipcMain.handle(IPC.DB_GET_ALGORITHM_BRIEFINGS, () => dbRepo.getAlgorithmBriefings());
  ipcMain.handle(IPC.DB_GET_GROWTH_IDEAS, () => dbRepo.getGrowthIdeas());
  ipcMain.handle(IPC.DB_UPDATE_IDEA_STATUS, (_e, ideaId: number, status: GrowthIdeaStatus) =>
    dbRepo.updateIdeaStatus(ideaId, status)
  );
  ipcMain.handle(IPC.DB_DELETE_IDEA, (_e, ideaId: number) => dbRepo.deleteIdea(ideaId));

  ipcMain.handle(IPC.DB_GET_DASHBOARD_SUMMARY, () => {
    const channel = dbRepo.getPrimaryChannel();
    const runs = dbRepo.getCaptureRuns(10);
    const reports = dbRepo.getAiReports();
    const videos = dbRepo.getVideos(channel?.id);
    const audits = dbRepo.getScheduleAudits();
    const ideas = dbRepo.getGrowthIdeas();
    return {
      channel,
      latestRun: runs[0] ?? null,
      previousRun: runs[1] ?? null,
      runs,
      latestReport: reports[0] ?? null,
      scheduledVideos: videos.filter((v) => v.visibility === 'scheduled'),
      recentVideos: videos.slice(0, 12),
      latestAudit: audits[0] ?? null,
      ideasCount: ideas.length,
    };
  });

  // Settings
  ipcMain.handle(IPC.SETTINGS_GET, (): AppSettingsMap => {
    return {
      timezone: dbRepo.getSetting('timezone', 'America/New_York'),
      captureWaitMs: Number(dbRepo.getSetting('captureWaitMs', '2400')) || 2400,
      reportLanguage: (dbRepo.getSetting('reportLanguage', 'fa') as 'fa' | 'en') || 'fa',
      preferredProvider:
        (dbRepo.getSetting('preferredProvider', 'auto') as AppSettingsMap['preferredProvider']) ||
        'auto',
      preferredModel: dbRepo.getSetting('preferredModel', 'auto'),
      themeMode: (dbRepo.getSetting('themeMode', 'dark') as AppSettingsMap['themeMode']) || 'dark',
      fontScale: (dbRepo.getSetting('fontScale', 'md') as AppSettingsMap['fontScale']) || 'md',
      hasGeminiApiKey: secureStore.hasSecret('gemini_api_key'),
    };
  });

  ipcMain.handle(IPC.SETTINGS_UPDATE, (_e, patch: Partial<AppSettingsMap>) => {
    if (patch.timezone !== undefined) dbRepo.setSetting('timezone', patch.timezone);
    if (patch.captureWaitMs !== undefined)
      dbRepo.setSetting('captureWaitMs', String(patch.captureWaitMs));
    if (patch.reportLanguage !== undefined) dbRepo.setSetting('reportLanguage', patch.reportLanguage);
    if (patch.preferredProvider !== undefined)
      dbRepo.setSetting('preferredProvider', patch.preferredProvider);
    if (patch.preferredModel !== undefined) dbRepo.setSetting('preferredModel', patch.preferredModel);
    if (patch.themeMode !== undefined) dbRepo.setSetting('themeMode', patch.themeMode);
    if (patch.fontScale !== undefined) dbRepo.setSetting('fontScale', patch.fontScale);
    return true;
  });

  ipcMain.handle(IPC.SETTINGS_SET_API_KEY, (_e, key: string) => {
    secureStore.setSecret('gemini_api_key', key.trim());
    return secureStore.hasSecret('gemini_api_key');
  });

  // Exporters
  ipcMain.handle(
    IPC.EXPORT_MARKDOWN,
    (_e, payload: { fileName: string; content: string }) => {
      if (!mainWindow) throw new Error('Main window unavailable');
      return exporter.exportMarkdown(mainWindow, payload.fileName, payload.content);
    }
  );

  ipcMain.handle(
    IPC.EXPORT_PDF,
    (_e, payload: { fileName: string; title: string; content: string; isRtl?: boolean }) => {
      if (!mainWindow) throw new Error('Main window unavailable');
      return exporter.exportPdf(
        mainWindow,
        payload.fileName,
        payload.title,
        payload.content,
        payload.isRtl ?? true
      );
    }
  );

  ipcMain.handle(IPC.EXPORT_FULL_REPORT, (_e, format: 'md' | 'pdf') => {
    if (!mainWindow) throw new Error('Main window unavailable');
    const channel = dbRepo.getPrimaryChannel();
    const runs = dbRepo.getCaptureRuns(5);
    const reports = dbRepo.getAiReports();
    const audits = dbRepo.getScheduleAudits();
    const briefings = dbRepo.getAlgorithmBriefings();
    const ideas = dbRepo.getGrowthIdeas();
    const videos = dbRepo.getVideos(channel?.id);

    return exporter.exportFullReport(mainWindow, format, {
      channel,
      latestRun: runs[0] ?? null,
      latestReport: reports[0] ?? null,
      latestAudit: audits[0] ?? null,
      latestBriefing: briefings[0] ?? null,
      ideas,
      scheduledVideos: videos.filter((v) => v.visibility === 'scheduled'),
    });
  });
}

app.whenReady().then(() => {
  initDatabase();
  registerIpcHandlers();
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  closeDatabase();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
