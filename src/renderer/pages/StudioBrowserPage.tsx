import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Cookie,
  Film,
  Globe,
  Loader2,
  RotateCw,
  XOctagon,
  Zap,
} from 'lucide-react';
import type { CapturedScreenshotRecord, ScanProgressEvent } from '@shared/types';
import { api } from '../lib/api';
import { pageTypeLabel } from '../lib/format';

interface StudioBrowserPageProps {
  suspended: boolean; // true when a modal/drawer overlays the view
  isScanning: boolean;
  scanProgress: ScanProgressEvent | null;
  recentShots: CapturedScreenshotRecord[];
  onOpenCookies: () => void;
  onManualSnap: () => void;
  onAutoScan: () => void;
  onCancelScan: () => void;
  onDismissScan: () => void;
  onOpenDashboard: () => void;
  onInspectScreenshot: (shot: CapturedScreenshotRecord) => void;
}

export const StudioBrowserPage: React.FC<StudioBrowserPageProps> = ({
  suspended,
  isScanning,
  scanProgress,
  recentShots,
  onOpenCookies,
  onManualSnap,
  onAutoScan,
  onCancelScan,
  onDismissScan,
  onOpenDashboard,
  onInspectScreenshot,
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [urlInput, setUrlInput] = useState('https://studio.youtube.com');
  const [showFilmstrip, setShowFilmstrip] = useState(false);

  useEffect(() => {
    const unsub = api.studio.onUrlChanged((u) => setUrlInput(u));
    return unsub;
  }, []);

  // Sync WebContentsView bounds & visibility with DOM host container
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const syncBounds = () => {
      const rect = el.getBoundingClientRect();
      api.studio.setBounds({
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height,
      });
    };

    if (suspended) {
      api.studio.setVisible(false);
      return;
    }

    syncBounds();
    api.studio.setVisible(true);

    const ro = new ResizeObserver(() => syncBounds());
    ro.observe(el);
    window.addEventListener('resize', syncBounds);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', syncBounds);
      api.studio.setVisible(false);
    };
  }, [suspended, showFilmstrip, scanProgress]);

  const handleGo = (e: React.FormEvent) => {
    e.preventDefault();
    if (urlInput.trim()) api.studio.navigate(urlInput.trim());
  };

  return (
    <div className="h-full flex flex-col p-3 gap-2.5 overflow-hidden">
      {/* Floating Glass HUD Bar */}
      <div className="glass-card rounded-2xl px-3 py-2 flex flex-wrap items-center gap-2 shrink-0">
        <div className="flex items-center gap-1">
          <button
            onClick={() => api.studio.back()}
            className="p-1.5 rounded-lg hover:bg-white/[0.08] text-zinc-300 cursor-pointer"
            title="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => api.studio.forward()}
            className="p-1.5 rounded-lg hover:bg-white/[0.08] text-zinc-300 cursor-pointer"
            title="Forward"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => api.studio.reload()}
            className="p-1.5 rounded-lg hover:bg-white/[0.08] text-zinc-300 cursor-pointer"
            title="Reload"
          >
            <RotateCw className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleGo} className="flex-1 min-w-[220px]">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/50 border border-white/[0.08] focus-within:border-[#6366F1]">
            <Globe className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
            <input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              className="w-full bg-transparent text-xs font-mono-num text-zinc-200 outline-none"
            />
          </div>
        </form>

        <div className="flex items-center gap-1.5">
          <button
            onClick={onOpenCookies}
            className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] text-xs font-medium text-zinc-200 flex items-center gap-1.5 cursor-pointer"
          >
            <Cookie className="w-3.5 h-3.5 text-amber-400" />
            Import Cookies
          </button>

          <button
            onClick={onManualSnap}
            disabled={isScanning}
            className="px-3 py-1.5 rounded-xl bg-[#6366F1]/20 hover:bg-[#6366F1]/30 border border-[#6366F1]/35 text-xs font-semibold text-[#A5B4FC] flex items-center gap-1.5 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            Snap Screen
          </button>

          <button
            onClick={onAutoScan}
            disabled={isScanning}
            className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#FF2E54] to-[#E11D48] hover:brightness-110 disabled:opacity-50 text-xs font-semibold text-white flex items-center gap-1.5 shadow-md shadow-[#FF2E54]/25 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            {isScanning ? 'Scanning...' : 'Full Auto-Scan'}
          </button>

          <button
            onClick={() => setShowFilmstrip((v) => !v)}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
              showFilmstrip
                ? 'bg-[#10B981]/20 text-[#10B981] border border-[#10B981]/30'
                : 'bg-white/[0.06] hover:bg-white/[0.1] text-zinc-300'
            }`}
            title="Toggle Capture Filmstrip"
          >
            <Film className="w-3.5 h-3.5" />
            <span className="font-mono-num">{recentShots.length}</span>
          </button>
        </div>
      </div>

      {/* Inline Non-Overlapping Scan Progress Banner (always visible above WebContentsView) */}
      {scanProgress && (
        <div className="glass-card rounded-2xl px-4 py-2.5 shrink-0 flex items-center justify-between gap-4 border border-[#6366F1]/30">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {scanProgress.stage === 'completed' ? (
              <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
            ) : scanProgress.stage === 'error' || scanProgress.stage === 'cancelled' ? (
              <XOctagon className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <Loader2 className="w-4 h-4 text-[#FF2E54] animate-spin shrink-0" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-white truncate">{scanProgress.label}</span>
                <span className="font-mono-num text-[11px] text-zinc-400 shrink-0">
                  {scanProgress.stepIndex}/{scanProgress.totalSteps}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden mt-1.5">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#FF2E54] via-[#6366F1] to-[#10B981] transition-all duration-300"
                  style={{
                    width: `${
                      scanProgress.totalSteps > 0
                        ? Math.round((scanProgress.stepIndex / scanProgress.totalSteps) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {scanProgress.stage === 'completed' ? (
              <>
                <button
                  onClick={() => {
                    onDismissScan();
                    onOpenDashboard();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#10B981] hover:brightness-110 text-xs font-semibold text-white cursor-pointer"
                >
                  Open Command Center →
                </button>
                <button
                  onClick={onDismissScan}
                  className="px-2.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs text-zinc-300 cursor-pointer"
                >
                  Dismiss
                </button>
              </>
            ) : scanProgress.stage === 'error' || scanProgress.stage === 'cancelled' ? (
              <button
                onClick={onDismissScan}
                className="px-2.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs text-zinc-300 cursor-pointer"
              >
                Dismiss
              </button>
            ) : (
              <button
                onClick={onCancelScan}
                className="px-3 py-1.5 rounded-xl bg-[#FF2E54]/15 hover:bg-[#FF2E54]/25 text-[#FF2E54] text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <XOctagon className="w-3.5 h-3.5" />
                Cancel
              </button>
            )}
          </div>
        </div>
      )}

      {/* Native WebContentsView Mount Container */}
      <div
        ref={hostRef}
        className="flex-1 rounded-2xl border border-white/[0.1] bg-[#0B0B10] relative overflow-hidden flex items-center justify-center"
      >
        {suspended && (
          <div className="text-xs text-zinc-500">
            Studio Browser view paused while overlay is open...
          </div>
        )}
      </div>

      {/* Collapsible Capture Filmstrip */}
      {showFilmstrip && (
        <div className="glass-card rounded-2xl p-2.5 shrink-0 flex items-center gap-2 overflow-x-auto">
          {recentShots.length === 0 ? (
            <div className="text-xs text-zinc-500 px-2 py-1">
              No screenshots captured yet. Click "Snap Screen" or "Full Auto-Scan".
            </div>
          ) : (
            recentShots.map((shot) => (
              <button
                key={shot.id}
                onClick={() => onInspectScreenshot(shot)}
                className="shrink-0 px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-xs text-zinc-200 flex items-center gap-2 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-[#FF2E54]" />
                <span>{pageTypeLabel(shot.pageType)}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
};
