import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cookie,
  Download,
  HeartPulse,
  RefreshCw,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { SessionKeepAliveStatus, StudioSessionStatus } from '@shared/types';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';

interface CookieDrawerProps {
  open: boolean;
  onClose: () => void;
  studioStatus?: StudioSessionStatus;
  onStatusUpdated: () => void;
}

export const CookieDrawer: React.FC<CookieDrawerProps> = ({
  open,
  onClose,
  studioStatus,
  onStatusUpdated,
}) => {
  const [payload, setPayload] = useState('');
  const [busy, setBusy] = useState(false);
  const [keepAlive, setKeepAlive] = useState<SessionKeepAliveStatus | null>(null);
  const [refreshingWorker, setRefreshingWorker] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (open) {
      api.sessionKeepAlive.getStatus().then(setKeepAlive);
    }
  }, [open]);

  if (!open) return null;

  const handleToggleKeepAlive = async () => {
    if (!keepAlive) return;
    const updated = await api.sessionKeepAlive.setEnabled(!keepAlive.enabled);
    setKeepAlive(updated);
  };

  const handleTriggerKeepAlive = async () => {
    setRefreshingWorker(true);
    try {
      const updated = await api.sessionKeepAlive.triggerNow();
      setKeepAlive(updated);
      onStatusUpdated();
    } finally {
      setRefreshingWorker(false);
    }
  };

  const handleImport = async () => {
    if (!payload.trim()) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await api.cookies.import(payload);
      setMessage({
        type: 'ok',
        text: `Imported ${res.imported} cookies into persist:yt-studio (${res.failed} skipped). Reloading Studio...`,
      });
      setPayload('');
      setTimeout(() => onStatusUpdated(), 1200);
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async () => {
    setBusy(true);
    try {
      const json = await api.cookies.export();
      await navigator.clipboard.writeText(json);
      setMessage({ type: 'ok', text: 'Current Studio cookies copied to clipboard as JSON.' });
    } catch (err) {
      setMessage({ type: 'err', text: String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleClear = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await api.cookies.clear();
      setMessage({ type: 'ok', text: 'Studio session & cookies cleared.' });
      setTimeout(() => onStatusUpdated(), 800);
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchChannel = async () => {
    await api.cookies.switchChannel();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex justify-end" onClick={onClose}>
      <div
        className="w-full max-w-md h-full glass-panel border-l border-white/[0.12] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <Cookie className="w-5 h-5 text-[#FF2E54]" />
            <div>
              <h2 className="text-sm font-bold text-white">Session & Cookie Manager</h2>
              <p className="text-[11px] text-zinc-400">Persistent partition: persist:yt-studio</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/[0.08] text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex-1 overflow-y-auto space-y-5">
          {/* Status */}
          <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-200">Authentication Status</span>
              <span
                className={`text-[11px] px-2 py-0.5 rounded-full font-medium flex items-center gap-1 ${
                  studioStatus?.loggedIn
                    ? 'bg-[#10B981]/15 text-[#10B981]'
                    : 'bg-amber-500/15 text-amber-400'
                }`}
              >
                <CheckCircle2 className="w-3 h-3" />
                {studioStatus?.loggedIn ? 'Logged In' : 'Sign-In Required / Expired'}
              </span>
            </div>
            <div className="text-[11px] text-zinc-400 font-mono-num">
              Active cookies: {studioStatus?.cookieCount ?? 0}
            </div>
            <div className="flex gap-2 pt-1">
              <button
                onClick={handleSwitchChannel}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-xs text-zinc-200 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                Switch Channel
              </button>
              <button
                onClick={onStatusUpdated}
                className="px-3 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-zinc-300 cursor-pointer"
                title="Refresh status"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Session Keep-Alive Worker */}
          <div className="p-4 rounded-xl bg-[#10B981]/8 border border-[#10B981]/25 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#10B981] flex items-center gap-1.5">
                <HeartPulse className="w-4 h-4" />
                Auto Session Keep-Alive Worker
              </span>
              <button
                onClick={handleToggleKeepAlive}
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${
                  keepAlive?.enabled
                    ? 'bg-[#10B981]/25 text-[#10B981]'
                    : 'bg-zinc-700/60 text-zinc-400'
                }`}
              >
                {keepAlive?.enabled ? 'ACTIVE' : 'PAUSED'}
              </button>
            </div>
            <p className="text-[11px] text-zinc-300 leading-relaxed">
              Automatically rotates Google/YouTube auth tokens every{' '}
              <span className="font-mono-num">{keepAlive?.intervalMinutes ?? 10}m</span> while the
              app is open, persists session cookies for 30 days, and maintains an encrypted DPAPI
              auto-restore snapshot.
            </p>
            <div className="flex items-center justify-between text-[10px] font-mono-num text-zinc-400">
              <span>Refreshes: {keepAlive?.refreshCount ?? 0}</span>
              <span>Last: {formatDateTime(keepAlive?.lastRefreshAt)}</span>
            </div>
            <button
              onClick={handleTriggerKeepAlive}
              disabled={refreshingWorker}
              className="w-full py-2 rounded-lg bg-[#10B981]/20 hover:bg-[#10B981]/30 border border-[#10B981]/30 text-xs font-semibold text-[#10B981] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingWorker ? 'animate-spin' : ''}`} />
              {refreshingWorker ? 'Refreshing Session...' : 'Refresh & Persist Cookies Now'}
            </button>
          </div>

          {/* Import */}
          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-zinc-200">
              Fast Login — Import Cookies (JSON or Netscape .txt)
            </label>
            <p className="text-[11px] text-zinc-400 leading-relaxed">
              Paste exported cookies from Chrome (EditThisCookie JSON or Netscape cookies.txt).
              Cookies are injected directly into <code className="text-zinc-200">persist:yt-studio</code>{' '}
              and backed up locally with Windows DPAPI encryption.
            </p>
            <textarea
              rows={9}
              value={payload}
              onChange={(e) => setPayload(e.target.value)}
              placeholder='[{"name": "SID", "value": "...", "domain": ".youtube.com", ...}]  or  # Netscape HTTP Cookie File'
              className="w-full p-3 rounded-xl bg-black/50 border border-white/10 text-[11px] font-mono-num text-zinc-200 placeholder-zinc-600 outline-none focus:border-[#FF2E54] resize-none"
            />
            <button
              onClick={handleImport}
              disabled={busy || !payload.trim()}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#FF2E54] hover:brightness-110 disabled:opacity-50 text-xs font-semibold text-white transition-all cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              {busy ? 'Importing...' : 'Import Cookies & Open Studio'}
            </button>
          </div>

          {message && (
            <div
              className={`p-3 rounded-xl text-xs border ${
                message.type === 'ok'
                  ? 'bg-[#10B981]/10 border-[#10B981]/30 text-[#10B981]'
                  : 'bg-[#FF2E54]/10 border-[#FF2E54]/30 text-[#FF2E54]'
              }`}
            >
              {message.text}
            </div>
          )}

          {/* Export / Clear */}
          <div className="pt-3 border-t border-white/[0.08] flex gap-2">
            <button
              onClick={handleExport}
              disabled={busy}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-xs text-zinc-300 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Copy JSON
            </button>
            <button
              onClick={handleClear}
              disabled={busy}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#FF2E54]/10 hover:bg-[#FF2E54]/20 text-xs text-[#FF2E54] border border-[#FF2E54]/20 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Session
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
