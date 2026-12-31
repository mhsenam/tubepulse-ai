import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CloudUpload,
  Cpu,
  ExternalLink,
  FolderOpen,
  Globe,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  X,
  AlertTriangle,
} from 'lucide-react';
import type {
  AiEngineStatus,
  AiModelOption,
  AppSettingsMap,
  GoogleDriveStatus,
  StudioSessionStatus,
} from '@shared/types';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';

interface DiagnosticsModalProps {
  open: boolean;
  onClose: () => void;
  studioStatus?: StudioSessionStatus;
  aiStatus?: AiEngineStatus;
  onRefreshStatus: () => void;
  onAppearanceChanged?: (themeMode: AppSettingsMap['themeMode'], fontScale: AppSettingsMap['fontScale']) => void;
}

export const DiagnosticsModal: React.FC<DiagnosticsModalProps> = ({
  open,
  onClose,
  studioStatus,
  aiStatus,
  onRefreshStatus,
  onAppearanceChanged,
}) => {
  const [settings, setSettings] = useState<AppSettingsMap | null>(null);
  const [models, setModels] = useState<AiModelOption[]>([
    { id: 'auto', label: 'Auto (Recommended Default)', provider: 'auto' },
  ]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [gdrive, setGdrive] = useState<GoogleDriveStatus | null>(null);
  const [gdriveToken, setGdriveToken] = useState('');
  const [backingUp, setBackingUp] = useState(false);
  const [backupNotice, setBackupNotice] = useState('');

  const loadModels = (forceRefresh = false) => {
    setLoadingModels(true);
    api.ai
      .listModels(forceRefresh)
      .then((list) => {
        if (list && list.length > 0) setModels(list);
      })
      .finally(() => setLoadingModels(false));
  };

  useEffect(() => {
    if (open) {
      api.settings.get().then(setSettings);
      api.gdrive.getStatus().then(setGdrive);
      loadModels(false);
      setApiKeyInput('');
      setGdriveToken('');
      setSavedNotice('');
      setBackupNotice('');
    }
  }, [open]);

  if (!open) return null;

  const handleSaveDriveToken = async () => {
    if (!gdriveToken.trim()) return;
    await api.gdrive.setToken(gdriveToken.trim());
    setGdriveToken('');
    setGdrive(await api.gdrive.getStatus());
    setBackupNotice('Google Drive OAuth token encrypted & saved via Windows DPAPI.');
  };

  const handlePickDriveFolder = async () => {
    const picked = await api.gdrive.pickFolder();
    if (picked) {
      setGdrive(await api.gdrive.getStatus());
      setBackupNotice(`Google Drive sync folder set: ${picked}`);
    }
  };

  const handleDriveBackupNow = async () => {
    setBackingUp(true);
    setBackupNotice('');
    try {
      const rec = await api.gdrive.backupNow('auto');
      setGdrive(await api.gdrive.getStatus());
      setBackupNotice(`Backed up cleanly: ${rec.fileName} (${rec.destination})`);
    } catch (err) {
      setBackupNotice(err instanceof Error ? err.message : String(err));
    } finally {
      setBackingUp(false);
    }
  };

  const handleSaveSettings = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      await api.settings.update({
        timezone: settings.timezone,
        captureWaitMs: settings.captureWaitMs,
        reportLanguage: settings.reportLanguage,
        preferredProvider: settings.preferredProvider,
        preferredModel: settings.preferredModel,
        themeMode: settings.themeMode,
        fontScale: settings.fontScale,
      });
      onAppearanceChanged?.(settings.themeMode, settings.fontScale);
      if (apiKeyInput.trim()) {
        await api.settings.setApiKey(apiKeyInput.trim());
        setApiKeyInput('');
      }
      const fresh = await api.settings.get();
      setSettings(fresh);
      onRefreshStatus();
      setSavedNotice('Settings saved & encrypted locally.');
      setTimeout(() => setSavedNotice(''), 3000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl glass-panel rounded-2xl border border-white/[0.12] overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#6366F1]" />
            <div>
              <h2 className="text-sm font-bold text-white">Engine Diagnostics & Settings</h2>
              <p className="text-[11px] text-zinc-400">
                Local Antigravity CLI, YouTube Studio Session, & Windows DPAPI Vault
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                onRefreshStatus();
                loadModels(true);
              }}
              className="p-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 cursor-pointer"
              title="Re-run diagnostics & refresh models"
            >
              <RefreshCw className={`w-4 h-4 ${loadingModels ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-white/[0.08] text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Status Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-200 flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-[#6366F1]" />
                  Antigravity AI Engine
                </span>
                {aiStatus?.ready ? (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#10B981]/15 text-[#10B981] flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Ready
                  </span>
                ) : (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#FF2E54]/15 text-[#FF2E54] flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> Offline
                  </span>
                )}
              </div>
              <div className="text-[11px] text-zinc-400 space-y-1">
                <div>
                  Provider:{' '}
                  <span className="font-mono-num text-zinc-200">{aiStatus?.provider || '—'}</span>
                </div>
                <div>
                  Model: <span className="font-mono-num text-zinc-200">{aiStatus?.model || '—'}</span>
                </div>
                {aiStatus?.binaryPath && (
                  <div className="truncate" title={aiStatus.binaryPath}>
                    Path: <span className="font-mono-num text-zinc-300">{aiStatus.binaryPath}</span>
                  </div>
                )}
                <p className="text-[11px] text-zinc-400 pt-1">{aiStatus?.details}</p>
              </div>
              {aiStatus?.detectedProviders && aiStatus.detectedProviders.length > 0 && (
                <div className="pt-2 border-t border-white/[0.06] flex flex-wrap gap-1.5">
                  {aiStatus.detectedProviders.map((p) => (
                    <span
                      key={p.id}
                      title={p.details}
                      className={`text-[10px] px-2 py-0.5 rounded-full border ${
                        p.available
                          ? 'bg-[#10B981]/12 border-[#10B981]/30 text-[#10B981]'
                          : 'bg-white/[0.03] border-white/[0.08] text-zinc-500'
                      }`}
                    >
                      {p.available ? '✓' : '○'} {p.name}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-200 flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#FF2E54]" />
                  Studio Session
                </span>
                {studioStatus?.loggedIn ? (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#10B981]/15 text-[#10B981] flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Signed In
                  </span>
                ) : (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400">
                    Not Signed In
                  </span>
                )}
              </div>
              <div className="text-[11px] text-zinc-400 space-y-1">
                <div>
                  Partition: <span className="font-mono-num text-zinc-200">persist:yt-studio</span>
                </div>
                <div>
                  Cookies:{' '}
                  <span className="font-mono-num text-zinc-200">
                    {studioStatus?.cookieCount ?? 0}
                  </span>
                </div>
                <div>
                  Channel:{' '}
                  <span className="text-zinc-200">
                    {studioStatus?.channelTitle || 'Open Studio Browser to detect'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* App Settings */}
          {settings && (
            <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-3">
              <h3 className="text-xs font-semibold text-zinc-200">Runtime & Report Preferences</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] text-zinc-400">Local Timezone (Schedule Audit)</span>
                  <input
                    value={settings.timezone}
                    onChange={(e) => setSettings({ ...settings, timezone: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/10 text-xs text-zinc-100 outline-none focus:border-[#6366F1]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-zinc-400">Capture Settle Delay (ms)</span>
                  <input
                    type="number"
                    min={800}
                    max={8000}
                    step={200}
                    value={settings.captureWaitMs}
                    onChange={(e) =>
                      setSettings({ ...settings, captureWaitMs: Number(e.target.value) || 2400 })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/10 text-xs font-mono-num text-zinc-100 outline-none focus:border-[#6366F1]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-zinc-400">AI Report Language</span>
                  <select
                    value={settings.reportLanguage}
                    onChange={(e) =>
                      setSettings({ ...settings, reportLanguage: e.target.value as 'fa' | 'en' })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#0d0d14] border border-white/10 text-xs text-zinc-100 outline-none focus:border-[#6366F1]"
                  >
                    <option value="fa">Persian / فارسی (RTL Default)</option>
                    <option value="en">English (LTR)</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-zinc-400">Default AI Engine</span>
                  <select
                    value={settings.preferredProvider || 'auto'}
                    onChange={(e) => {
                      const nextProv = e.target.value as AppSettingsMap['preferredProvider'];
                      setSettings({
                        ...settings,
                        preferredProvider: nextProv,
                        preferredModel: 'auto',
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-[#0d0d14] border border-white/10 text-xs text-zinc-100 outline-none focus:border-[#6366F1]"
                  >
                    <option value="auto">Auto (Antigravity → Claude → Codex → Gemini)</option>
                    <option value="antigravity_cli">Antigravity CLI (agy)</option>
                    <option value="claude_cli">Claude Code CLI (claude)</option>
                    <option value="codex_cli">OpenAI Codex CLI (codex)</option>
                    <option value="gemini_fallback">Gemini API / OAuth Fallback</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-zinc-400 flex items-center justify-between">
                    <span>Default Model</span>
                    {loadingModels && <span className="text-[10px] text-[#6366F1]">Loading...</span>}
                  </span>
                  <select
                    value={settings.preferredModel || 'auto'}
                    onChange={(e) => setSettings({ ...settings, preferredModel: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#0d0d14] border border-white/10 text-xs text-zinc-100 outline-none focus:border-[#6366F1]"
                  >
                    {models
                      .filter(
                        (m) =>
                          m.id === 'auto' ||
                          settings.preferredProvider === 'auto' ||
                          m.provider === settings.preferredProvider
                      )
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    {settings.preferredModel &&
                      !models.some((m) => m.id === settings.preferredModel) && (
                        <option value={settings.preferredModel}>{settings.preferredModel}</option>
                      )}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-zinc-400">Appearance Theme</span>
                  <select
                    value={settings.themeMode}
                    onChange={(e) => {
                      const next = e.target.value as AppSettingsMap['themeMode'];
                      setSettings({ ...settings, themeMode: next });
                      onAppearanceChanged?.(next, settings.fontScale);
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-[#0d0d14] border border-white/10 text-xs text-zinc-100 outline-none focus:border-[#6366F1]"
                  >
                    <option value="dark">Dark (Obsidian)</option>
                    <option value="light">Light (Alabaster)</option>
                    <option value="system">System (Windows Default)</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-zinc-400">Interface & Report Font Size</span>
                  <select
                    value={settings.fontScale}
                    onChange={(e) => {
                      const next = e.target.value as AppSettingsMap['fontScale'];
                      setSettings({ ...settings, fontScale: next });
                      onAppearanceChanged?.(settings.themeMode, next);
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-[#0d0d14] border border-white/10 text-xs text-zinc-100 outline-none focus:border-[#6366F1]"
                  >
                    <option value="sm">Small (Compact)</option>
                    <option value="md">Medium (Default)</option>
                    <option value="lg">Large (Comfortable)</option>
                    <option value="xl">Extra Large</option>
                  </select>
                </label>
              </div>

              <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
                <label className="flex items-center justify-between text-[11px] text-zinc-400">
                  <span className="flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[#10B981]" />
                    Optional Fallback GEMINI_API_KEY (Encrypted via Windows DPAPI)
                  </span>
                  {settings.hasGeminiApiKey && (
                    <span className="text-[#10B981] font-medium">Stored in DPAPI</span>
                  )}
                </label>
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={
                    settings.hasGeminiApiKey
                      ? '•••••••••••••••••••• (Enter new key to replace)'
                      : 'AIza... (Only needed if local agy CLI is unavailable)'
                  }
                  className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/10 text-xs font-mono-num text-zinc-100 outline-none focus:border-[#10B981]"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-[#10B981]">{savedNotice}</span>
                <button
                  onClick={handleSaveSettings}
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-[#6366F1] hover:bg-[#5558E6] disabled:opacity-50 text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Configuration'}
                </button>
              </div>
            </div>
          )}

          {/* Google Drive Cloud Backup */}
          <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-zinc-200 flex items-center gap-2">
                <CloudUpload className="w-4 h-4 text-[#10B981]" />
                Google Drive Cloud Backup (AI Reports & Neural Memory)
              </h3>
              <button
                onClick={handleDriveBackupNow}
                disabled={backingUp}
                className="px-3 py-1.5 rounded-lg bg-[#10B981] hover:brightness-110 disabled:opacity-50 text-[11px] font-semibold text-white cursor-pointer"
              >
                {backingUp ? 'Backing Up...' : 'Backup Now to Drive'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
              <div className="p-3 rounded-lg bg-black/30 border border-white/[0.07] space-y-1.5">
                <div className="font-semibold text-zinc-200">Option A: Google Drive Desktop Folder</div>
                <div className="text-zinc-400 font-mono-num truncate">
                  {gdrive?.desktopDrivePath || 'Not detected — select your My Drive folder'}
                </div>
                <button
                  onClick={handlePickDriveFolder}
                  className="px-2.5 py-1 rounded-md bg-white/[0.07] hover:bg-white/[0.12] text-zinc-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  Select Google Drive Folder
                </button>
              </div>

              <div className="p-3 rounded-lg bg-black/30 border border-white/[0.07] space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-zinc-200">Option B: Direct Drive Cloud API</span>
                  <button
                    onClick={() => api.gdrive.openOAuthHelp()}
                    className="text-[10px] text-[#818CF8] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    Get Token <ExternalLink className="w-3 h-3" />
                  </button>
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="password"
                    value={gdriveToken}
                    onChange={(e) => setGdriveToken(e.target.value)}
                    placeholder={
                      gdrive?.hasApiToken
                        ? '•••••• (Token saved in DPAPI)'
                        : 'Paste Google Drive OAuth Access Token'
                    }
                    className="flex-1 px-2.5 py-1 rounded-md bg-black/40 border border-white/10 text-[11px] font-mono-num text-zinc-100 outline-none"
                  />
                  <button
                    onClick={handleSaveDriveToken}
                    className="px-2.5 py-1 rounded-md bg-[#6366F1] text-white font-semibold cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>

            {backupNotice && (
              <div className="text-[11px] text-[#10B981] bg-[#10B981]/10 border border-[#10B981]/25 rounded-lg px-3 py-2">
                {backupNotice}
              </div>
            )}

            {gdrive?.backups && gdrive.backups.length > 0 && (
              <div className="space-y-1 max-h-24 overflow-y-auto pt-1">
                {gdrive.backups.slice(0, 4).map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between text-[10px] font-mono-num text-zinc-400 px-2 py-1 rounded bg-white/[0.02]"
                  >
                    <span className="truncate">{b.fileName}</span>
                    <span className="shrink-0 ml-2">{formatDateTime(b.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
