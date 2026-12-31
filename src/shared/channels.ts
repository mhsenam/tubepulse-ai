export const IPC = {
  // Window controls
  WIN_MINIMIZE: 'win:minimize',
  WIN_MAXIMIZE: 'win:maximize',
  WIN_CLOSE: 'win:close',
  WIN_IS_MAXIMIZED: 'win:isMaximized',

  // Embedded Studio Browser
  STUDIO_SET_BOUNDS: 'studio:setBounds',
  STUDIO_SET_VISIBLE: 'studio:setVisible',
  STUDIO_NAVIGATE: 'studio:navigate',
  STUDIO_BACK: 'studio:back',
  STUDIO_FORWARD: 'studio:forward',
  STUDIO_RELOAD: 'studio:reload',
  STUDIO_STATUS: 'studio:status',
  STUDIO_URL_CHANGED: 'studio:urlChanged',

  // Cookie Manager & Session Keep-Alive
  COOKIES_IMPORT: 'cookies:import',
  COOKIES_EXPORT: 'cookies:export',
  COOKIES_CLEAR: 'cookies:clear',
  COOKIES_SWITCH_CHANNEL: 'cookies:switchChannel',
  SESSION_KEEPALIVE_STATUS: 'session:keepAliveStatus',
  SESSION_KEEPALIVE_TRIGGER: 'session:keepAliveTrigger',
  SESSION_KEEPALIVE_TOGGLE: 'session:keepAliveToggle',

  // Neural Memory & AI Channel Chat
  MEMORY_GET_STATS: 'memory:getStats',
  MEMORY_SYNC_NOW: 'memory:syncNow',
  MEMORY_ADD_FACT: 'memory:addFact',
  CHAT_GET_MESSAGES: 'chat:getMessages',
  CHAT_SEND_MESSAGE: 'chat:sendMessage',
  CHAT_CLEAR: 'chat:clear',

  // Google Drive Cloud Backup
  GDRIVE_STATUS: 'gdrive:status',
  GDRIVE_BACKUP_NOW: 'gdrive:backupNow',
  GDRIVE_SET_TOKEN: 'gdrive:setToken',
  GDRIVE_PICK_FOLDER: 'gdrive:pickFolder',
  GDRIVE_OPEN_OAUTH_HELP: 'gdrive:openOAuthHelp',

  // Capture Engine
  CAPTURE_START_AUTO_SCAN: 'capture:startAutoScan',
  CAPTURE_CANCEL_SCAN: 'capture:cancelScan',
  CAPTURE_MANUAL_SNAP: 'capture:manualSnap',
  CAPTURE_PROGRESS: 'capture:progress',
  CAPTURE_READ_IMAGE: 'capture:readImage',

  // AI Engine
  AI_STATUS: 'ai:status',
  AI_LIST_MODELS: 'ai:listModels',
  AI_STREAM: 'ai:stream',
  AI_RUN_DIAGNOSTIC: 'ai:runDiagnostic',
  AI_RUN_SCHEDULE_AUDIT: 'ai:runScheduleAudit',
  AI_RUN_ALGORITHM_BRIEFING: 'ai:runAlgorithmBriefing',
  AI_GENERATE_IDEAS: 'ai:generateIdeas',
  AI_ASK_SCREENSHOT: 'ai:askScreenshot',

  // Database queries & mutations
  DB_GET_CHANNELS: 'db:getChannels',
  DB_GET_DASHBOARD_SUMMARY: 'db:getDashboardSummary',
  DB_GET_CAPTURE_RUNS: 'db:getCaptureRuns',
  DB_GET_RUN_SCREENSHOTS: 'db:getRunScreenshots',
  DB_GET_VIDEOS: 'db:getVideos',
  DB_GET_SCHEDULE_AUDITS: 'db:getScheduleAudits',
  DB_GET_AI_REPORTS: 'db:getAiReports',
  DB_TOGGLE_ACTION_TASK: 'db:toggleActionTask',
  DB_GET_ALGORITHM_BRIEFINGS: 'db:getAlgorithmBriefings',
  DB_GET_GROWTH_IDEAS: 'db:getGrowthIdeas',
  DB_UPDATE_IDEA_STATUS: 'db:updateIdeaStatus',
  DB_DELETE_IDEA: 'db:deleteIdea',

  // Settings & Export
  SETTINGS_GET: 'settings:get',
  SETTINGS_UPDATE: 'settings:update',
  SETTINGS_SET_API_KEY: 'settings:setApiKey',
  EXPORT_MARKDOWN: 'export:markdown',
  EXPORT_PDF: 'export:pdf',
  EXPORT_FULL_REPORT: 'export:fullReport',
} as const;
