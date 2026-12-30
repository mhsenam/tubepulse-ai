import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, XOctagon } from 'lucide-react';
import type { CapturedScreenshotRecord, ScanProgressEvent } from '@shared/types';
import { api } from '../lib/api';
import { pageTypeLabel } from '../lib/format';

interface ScanProgressHudProps {
  progress: ScanProgressEvent | null;
  thumbnails: CapturedScreenshotRecord[];
  onCancel: () => void;
  onDismiss: () => void;
}

export const ScanProgressHud: React.FC<ScanProgressHudProps> = ({
  progress,
  thumbnails,
  onCancel,
  onDismiss,
}) => {
  const [thumbData, setThumbData] = useState<Record<number, string>>({});

  useEffect(() => {
    thumbnails.forEach((shot) => {
      if (!thumbData[shot.id]) {
        api.capture.readImage(shot.filePath).then((dataUrl) => {
          if (dataUrl) {
            setThumbData((prev) => ({ ...prev, [shot.id]: dataUrl }));
          }
        });
      }
    });
  }, [thumbnails, thumbData]);

  if (!progress) return null;

  const isDone =
    progress.stage === 'completed' || progress.stage === 'cancelled' || progress.stage === 'error';
  const pct =
    progress.totalSteps > 0 ? Math.round((progress.stepIndex / progress.totalSteps) * 100) : 0;

  return (
    <div className="fixed bottom-4 right-4 z-40 w-[420px] max-w-[calc(100vw-2rem)] glass-panel rounded-2xl p-4 border border-white/[0.12] shadow-2xl space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {isDone ? (
            <CheckCircle2
              className={`w-4 h-4 shrink-0 ${
                progress.stage === 'completed' ? 'text-[#10B981]' : 'text-amber-400'
              }`}
            />
          ) : (
            <Loader2 className="w-4 h-4 shrink-0 text-[#FF2E54] animate-spin" />
          )}
          <div className="truncate">
            <div className="text-xs font-semibold text-white truncate">{progress.label}</div>
            <div className="text-[10px] font-mono-num text-zinc-400">
              Step {progress.stepIndex} / {progress.totalSteps} • {pct}%
            </div>
          </div>
        </div>

        {!isDone ? (
          <button
            onClick={onCancel}
            className="px-2.5 py-1 rounded-lg bg-[#FF2E54]/15 hover:bg-[#FF2E54]/25 text-[#FF2E54] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
          >
            <XOctagon className="w-3.5 h-3.5" />
            Cancel
          </button>
        ) : (
          <button
            onClick={onDismiss}
            className="px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-zinc-200 text-[11px] cursor-pointer"
          >
            Dismiss
          </button>
        )}
      </div>

      {/* Progress Bar */}
      <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#FF2E54] via-[#6366F1] to-[#10B981] transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Live Thumbnail Filmstrip */}
      {thumbnails.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {thumbnails.map((shot) => (
            <div
              key={shot.id}
              className="shrink-0 w-24 rounded-lg overflow-hidden border border-white/10 bg-black/40"
            >
              {thumbData[shot.id] ? (
                <img
                  src={thumbData[shot.id]}
                  alt={shot.pageType}
                  className="w-24 h-14 object-cover"
                />
              ) : (
                <div className="w-24 h-14 bg-white/[0.04] animate-pulse" />
              )}
              <div className="px-1.5 py-0.5 text-[9px] text-zinc-300 truncate">
                {pageTypeLabel(shot.pageType)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
