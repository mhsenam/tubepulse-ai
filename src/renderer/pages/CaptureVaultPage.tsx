import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  createColumnHelper,
} from '@tanstack/react-table';
import { Archive, Calendar, Camera, Eye, Layers } from 'lucide-react';
import type { CapturedScreenshotRecord, CaptureRunRecord, VideoRecord } from '@shared/types';
import { api } from '../lib/api';
import { getCachedImageSync, loadCachedImage } from '../lib/imageCache';
import { formatCompact, formatDateTime, formatDelta, pageTypeLabel } from '../lib/format';

interface CaptureVaultPageProps {
  onInspectScreenshot: (shot: CapturedScreenshotRecord) => void;
}

const columnHelper = createColumnHelper<VideoRecord>();

export const CaptureVaultPage: React.FC<CaptureVaultPageProps> = ({ onInspectScreenshot }) => {
  const { data: runs = [] } = useQuery({
    queryKey: ['capture-runs'],
    queryFn: () => api.db.getCaptureRuns(),
  });

  const { data: videos = [] } = useQuery({
    queryKey: ['videos'],
    queryFn: () => api.db.getVideos(),
  });

  const [selectedRunId, setSelectedRunId] = useState<number | null>(null);
  const [thumbs, setThumbs] = useState<Record<number, string>>({});

  const selectedRun: CaptureRunRecord | undefined = useMemo(
    () => runs.find((r) => r.id === selectedRunId) ?? runs[0],
    [runs, selectedRunId]
  );

  const prevRun: CaptureRunRecord | undefined = useMemo(() => {
    if (!selectedRun) return undefined;
    const idx = runs.findIndex((r) => r.id === selectedRun.id);
    return idx >= 0 ? runs[idx + 1] : undefined;
  }, [runs, selectedRun]);

  useEffect(() => {
    let active = true;
    for (const s of selectedRun?.screenshots || []) {
      const syncHit = getCachedImageSync(s.filePath);
      if (syncHit) {
        setThumbs((p) => (p[s.id] ? p : { ...p, [s.id]: syncHit }));
      } else {
        loadCachedImage(s.filePath).then((url) => {
          if (active && url) setThumbs((p) => (p[s.id] ? p : { ...p, [s.id]: url }));
        });
      }
    }
    return () => {
      active = false;
    };
  }, [selectedRun]);

  const columns = useMemo(
    () => [
      columnHelper.accessor('title', {
        header: 'Video Title',
        cell: (info) => <span className="font-medium text-zinc-100">{info.getValue()}</span>,
      }),
      columnHelper.accessor('isShort', {
        header: 'Format',
        cell: (info) => (
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-300">
            {info.getValue() ? 'Short' : 'Long'}
          </span>
        ),
      }),
      columnHelper.accessor('visibility', {
        header: 'Status',
        cell: (info) => {
          const v = info.getValue();
          const cls =
            v === 'scheduled'
              ? 'bg-[#6366F1]/20 text-[#818CF8]'
              : v === 'public'
              ? 'bg-[#10B981]/15 text-[#10B981]'
              : 'bg-zinc-700/40 text-zinc-300';
          return <span className={`text-[10px] px-2 py-0.5 rounded-full ${cls}`}>{v}</span>;
        },
      }),
      columnHelper.accessor('publishedOrScheduledAt', {
        header: 'Date / Slot',
        cell: (info) => (
          <span className="font-mono-num text-[11px] text-zinc-400">{info.getValue() || '—'}</span>
        ),
      }),
      columnHelper.accessor('views', {
        header: 'Views',
        cell: (info) => (
          <span className="font-mono-num text-xs text-zinc-200">
            {formatCompact(info.getValue())}
          </span>
        ),
      }),
    ],
    []
  );

  const table = useReactTable({
    data: videos,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className="p-5 h-full overflow-y-auto space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-extrabold text-white flex items-center gap-2">
            <Archive className="w-5 h-5 text-[#6366F1]" />
            Capture Vault & Local SQLite History
          </h1>
          <p className="text-xs text-zinc-400">
            Browse archived Studio scans offline, inspect metric deltas, and ask AI about any screenshot.
          </p>
        </div>
        <div className="text-xs font-mono-num text-zinc-400">
          {runs.length} runs archived in SQLite
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Run Selector List */}
        <div className="lg:col-span-4 glass-card rounded-2xl p-3 space-y-2 max-h-[460px] overflow-y-auto">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 px-2">
            Scan Timeline
          </div>
          {runs.length === 0 ? (
            <div className="text-xs text-zinc-500 p-6 text-center">No scans recorded yet.</div>
          ) : (
            runs.map((run) => {
              const active = run.id === selectedRun?.id;
              return (
                <button
                  key={run.id}
                  onClick={() => setSelectedRunId(run.id)}
                  className={`w-full p-3 rounded-xl text-left transition-all cursor-pointer border ${
                    active
                      ? 'bg-[#6366F1]/15 border-[#6366F1]/40 text-white'
                      : 'bg-white/[0.02] hover:bg-white/[0.05] border-white/[0.05] text-zinc-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-[#FF2E54]" />
                      Run #{run.id} ({run.mode === 'auto_scan' ? 'Auto-Scan' : 'Manual Snap'})
                    </span>
                    <span className="text-[10px] font-mono-num text-zinc-400">
                      {run.screenshots?.length ?? 0} imgs
                    </span>
                  </div>
                  <div className="text-[10px] font-mono-num text-zinc-400 mt-1 flex items-center gap-1.5">
                    <Calendar className="w-3 h-3" />
                    {formatDateTime(run.startedAt)}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Selected Run Screenshots & Delta Comparison */}
        <div className="lg:col-span-8 glass-card rounded-2xl p-4 space-y-4">
          {selectedRun ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.07]">
                <div>
                  <h2 className="text-sm font-bold text-white">
                    Run #{selectedRun.id} — {formatDateTime(selectedRun.startedAt)}
                  </h2>
                  <p className="text-[11px] text-zinc-400">
                    Click any screenshot to open Lightbox & ask Antigravity Vision AI directly.
                  </p>
                </div>
                <div className="flex gap-3 text-[11px] font-mono-num">
                  <div className="px-2.5 py-1 rounded-lg bg-white/[0.04]">
                    Subs: {formatCompact(selectedRun.extractedMetrics.subscriberCount)}
                    {formatDelta(
                      selectedRun.extractedMetrics.subscriberCount,
                      prevRun?.extractedMetrics.subscriberCount
                    ) && (
                      <span className="ml-1 text-[#10B981]">
                        (
                        {formatDelta(
                          selectedRun.extractedMetrics.subscriberCount,
                          prevRun?.extractedMetrics.subscriberCount
                        )}
                        )
                      </span>
                    )}
                  </div>
                  <div className="px-2.5 py-1 rounded-lg bg-white/[0.04]">
                    Views 28d: {formatCompact(selectedRun.extractedMetrics.views28d)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {(selectedRun.screenshots || []).map((shot) => (
                  <button
                    key={shot.id}
                    onClick={() => onInspectScreenshot(shot)}
                    className="rounded-xl overflow-hidden border border-white/10 hover:border-[#FF2E54]/60 bg-black/50 text-left transition-all cursor-pointer group"
                  >
                    <div className="relative">
                      {thumbs[shot.id] ? (
                        <img
                          src={thumbs[shot.id]}
                          alt={shot.pageType}
                          className="w-full h-32 object-cover group-hover:scale-105 transition-transform"
                        />
                      ) : (
                        <div className="w-full h-32 bg-white/[0.04] animate-pulse" />
                      )}
                      <span className="absolute top-2 right-2 p-1 rounded-md bg-black/70 text-zinc-200">
                        <Eye className="w-3.5 h-3.5" />
                      </span>
                    </div>
                    <div className="p-2.5">
                      <div className="text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
                        <Camera className="w-3.5 h-3.5 text-[#FF2E54]" />
                        {pageTypeLabel(shot.pageType)}
                      </div>
                      <div className="text-[10px] font-mono-num text-zinc-500 mt-0.5 truncate">
                        {shot.pageUrl}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="py-16 text-center text-xs text-zinc-500">
              Select a capture run to inspect screenshots.
            </div>
          )}
        </div>
      </div>

      {/* Extracted Videos Table (TanStack Table) */}
      <div className="glass-card rounded-2xl p-4 space-y-3">
        <h3 className="text-sm font-bold text-white">Extracted Channel Videos ({videos.length})</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id} className="border-b border-white/[0.08] text-[11px] text-zinc-400">
                  {hg.headers.map((h) => (
                    <th key={h.id} className="py-2.5 px-3 font-semibold">
                      {flexRender(h.column.columnDef.header, h.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-white/[0.05] text-xs">
              {table.getRowModel().rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-zinc-500">
                    No videos indexed yet. Run Full Channel Auto-Scan to capture Videos & Shorts.
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr key={row.id} className="hover:bg-white/[0.03]">
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="py-2.5 px-3">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
