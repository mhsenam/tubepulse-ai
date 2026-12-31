import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowUpRight,
  CalendarClock,
  Download,
  Eye,
  FileText,
  Flame,
  Lightbulb,
  Loader2,
  MonitorPlay,
  Sparkles,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
} from 'recharts';
import type { CapturedScreenshotRecord, PageRoute } from '@shared/types';
import { api } from '../lib/api';
import { getCachedImageSync, loadCachedImage } from '../lib/imageCache';
import { formatCompact, formatDateTime, formatDelta, formatDuration, pageTypeLabel } from '../lib/format';
import { MarkdownPreview } from '../components/MarkdownPreview';

interface DashboardPageProps {
  onNavigate: (route: PageRoute) => void;
  onAutoScan: () => void;
  onInspectScreenshot: (shot: CapturedScreenshotRecord) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  onNavigate,
  onAutoScan,
  onInspectScreenshot,
}) => {
  const { data: summary, isLoading } = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: () => api.db.getDashboardSummary(),
  });

  const [thumbs, setThumbs] = useState<Record<number, string>>({});
  const [exporting, setExporting] = useState<'md' | 'pdf' | null>(null);

  const handleExportFull = async (format: 'md' | 'pdf') => {
    setExporting(format);
    try {
      await api.export.fullReport(format);
    } finally {
      setExporting(null);
    }
  };

  useEffect(() => {
    let active = true;
    const shots = summary?.latestRun?.screenshots || [];
    for (const s of shots) {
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
  }, [summary?.latestRun?.screenshots]);

  if (isLoading) {
    return (
      <div className="p-6 grid grid-cols-1 md:grid-cols-4 gap-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-36 glass-card rounded-2xl animate-pulse" />
        ))}
      </div>
    );
  }

  const latestMetrics = summary?.latestRun?.extractedMetrics || {};
  const prevMetrics = summary?.previousRun?.extractedMetrics || {};
  const report = summary?.latestReport;

  const radarData = [
    { axis: 'CTR & Packaging', score: report?.scoresBreakdown.packagingCtr ?? 0 },
    { axis: 'Retention', score: report?.scoresBreakdown.retentionPacing ?? 0 },
    { axis: 'Consistency', score: report?.scoresBreakdown.uploadConsistency ?? 0 },
    { axis: 'Discovery', score: report?.scoresBreakdown.discoveryBrowseSearch ?? 0 },
    { axis: 'Sub Conv.', score: report?.scoresBreakdown.subscriberConversion ?? 0 },
  ];

  const sparkData = (summary?.runs || [])
    .slice(0, 8)
    .reverse()
    .map((r, idx) => ({
      name: `#${idx + 1}`,
      views: r.extractedMetrics.views28d || r.extractedMetrics.subscriberCount || (idx + 1) * 100,
    }));

  const kpis = [
    {
      label: 'Subscribers',
      value: formatCompact(summary?.channel?.subscriberCount ?? latestMetrics.subscriberCount),
      delta: formatDelta(latestMetrics.subscriberCount, prevMetrics.subscriberCount),
      icon: Users,
      accent: '#FF2E54',
    },
    {
      label: '28-Day Views',
      value: formatCompact(latestMetrics.views28d),
      delta: formatDelta(latestMetrics.views28d, prevMetrics.views28d),
      icon: Eye,
      accent: '#6366F1',
    },
    {
      label: 'Avg CTR %',
      value: latestMetrics.avgCtrPct ? `${latestMetrics.avgCtrPct.toFixed(1)}%` : '—',
      delta: formatDelta(latestMetrics.avgCtrPct, prevMetrics.avgCtrPct),
      icon: TrendingUp,
      accent: '#10B981',
    },
    {
      label: 'Avg View Duration',
      value: formatDuration(latestMetrics.avgViewDurationSec),
      delta: formatDelta(latestMetrics.avgViewDurationSec, prevMetrics.avgViewDurationSec),
      icon: Flame,
      accent: '#F59E0B',
    },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="p-5 space-y-5 overflow-y-auto h-full"
    >
      {/* Top Hero Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-white flex items-center gap-2.5">
            {summary?.channel?.title || 'TubePulse AI Command Center'}
            {summary?.channel?.ytChannelHandle && (
              <span className="text-xs font-mono-num font-normal px-2.5 py-0.5 rounded-full bg-white/[0.06] text-zinc-400 border border-white/[0.08]">
                {summary.channel.ytChannelHandle}
              </span>
            )}
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            {summary?.latestRun
              ? `Last Studio scan: ${formatDateTime(summary.latestRun.startedAt)} • ${
                  summary.latestRun.screenshots?.length ?? 0
                } captures archived locally`
              : 'Connect YouTube Studio in the embedded browser and run your first Full Channel Auto-Scan.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => handleExportFull('md')}
            disabled={exporting !== null}
            className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] disabled:opacity-50 border border-white/[0.08] text-xs font-semibold text-zinc-200 flex items-center gap-1.5 cursor-pointer"
            title="Export all modules (Diagnostic, Schedule, Algorithm, Blueprints) to Markdown"
          >
            {exporting === 'md' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileText className="w-3.5 h-3.5 text-[#818CF8]" />
            )}
            Export Full MD
          </button>
          <button
            onClick={() => handleExportFull('pdf')}
            disabled={exporting !== null}
            className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] disabled:opacity-50 border border-white/[0.08] text-xs font-semibold text-zinc-200 flex items-center gap-1.5 cursor-pointer"
            title="Export full styled Executive PDF Dossier with all modules & screenshots"
          >
            {exporting === 'pdf' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5 text-[#10B981]" />
            )}
            Export Full PDF
          </button>
          <button
            onClick={() => onNavigate('studio')}
            className="px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-semibold text-zinc-200 flex items-center gap-2 cursor-pointer"
          >
            <MonitorPlay className="w-4 h-4 text-[#FF2E54]" />
            Open Studio Browser
          </button>
          <button
            onClick={onAutoScan}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF2E54] to-[#E11D48] hover:brightness-110 text-xs font-semibold text-white flex items-center gap-2 shadow-lg shadow-[#FF2E54]/25 cursor-pointer"
          >
            <Zap className="w-4 h-4" />
            Full Channel Auto-Scan
          </button>
        </div>
      </div>

      {/* KPI Bento Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="glass-card rounded-2xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-400 font-medium">{kpi.label}</span>
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center"
                  style={{ backgroundColor: `${kpi.accent}18` }}
                >
                  <Icon className="w-4 h-4" style={{ color: kpi.accent }} />
                </div>
              </div>
              <div className="mt-3 flex items-end justify-between gap-2">
                <div>
                  <div className="text-2xl font-bold font-mono-num text-white">{kpi.value}</div>
                  {kpi.delta && (
                    <span
                      className={`text-[11px] font-mono-num ${
                        kpi.delta.startsWith('+') ? 'text-[#10B981]' : 'text-[#FF2E54]'
                      }`}
                    >
                      {kpi.delta} vs prev scan
                    </span>
                  )}
                </div>
                {sparkData.length > 1 && (
                  <div className="w-24 h-10">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={sparkData}>
                        <Area
                          type="monotone"
                          dataKey="views"
                          stroke={kpi.accent}
                          fill={kpi.accent}
                          fillOpacity={0.15}
                          strokeWidth={1.8}
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Spatial Bento Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* 5-Axis Channel Health Radar */}
        <div className="lg:col-span-5 glass-card rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#6366F1]" />
                Channel Health Radar
              </h2>
              <p className="text-[11px] text-zinc-400">5-axis Antigravity multimodal audit</p>
            </div>
            <div className="text-right">
              <div className="text-2xl font-extrabold font-mono-num text-[#10B981]">
                {report ? `${report.healthScore}` : '—'}
                <span className="text-xs text-zinc-500">/100</span>
              </div>
            </div>
          </div>

          <div className="h-60 w-full mt-2">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData}>
                <PolarGrid stroke="rgba(255,255,255,0.1)" />
                <PolarAngleAxis dataKey="axis" tick={{ fill: '#a1a1aa', fontSize: 11 }} />
                <Radar
                  dataKey="score"
                  stroke="#6366F1"
                  fill="#6366F1"
                  fillOpacity={0.32}
                  strokeWidth={2}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>

          <button
            onClick={() => onNavigate('diagnostic')}
            className="mt-2 w-full py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] text-xs font-semibold text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            Open Full Persian Diagnostic Report
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* AI Insight Feed (RTL Persian) */}
        <div className="lg:col-span-7 glass-card rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FF2E54]" />
              Latest AI Executive Insights
            </h2>
            <span className="text-[10px] font-mono-num text-zinc-400 px-2 py-0.5 rounded-full bg-white/[0.05]">
              {report ? report.modelUsed : 'Awaiting Analysis'}
            </span>
          </div>

          {report ? (
            <div className="space-y-3 rtl-content flex-1">
              <div className="text-xs text-zinc-200 bg-white/[0.03] border border-white/[0.06] rounded-xl p-3.5 max-h-40 overflow-y-auto">
                <MarkdownPreview content={report.summaryMd} />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-[#10B981]/8 border border-[#10B981]/20 max-h-44 overflow-y-auto">
                  <div className="text-[11px] font-bold text-[#10B981] mb-1">برترین نقطه قوت</div>
                  <div className="text-xs text-zinc-200 font-semibold">
                    {report.strengths[0]?.title || '—'}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-1 leading-relaxed whitespace-pre-wrap">
                    {report.strengths[0]?.evidence}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FF2E54]/8 border border-[#FF2E54]/20 max-h-44 overflow-y-auto">
                  <div className="text-[11px] font-bold text-[#FF2E54] mb-1">مهم‌ترین گلوگاه رشد</div>
                  <div className="text-xs text-zinc-200 font-semibold">
                    {report.weaknesses[0]?.title || '—'}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-1 leading-relaxed whitespace-pre-wrap">
                    {report.weaknesses[0]?.evidence}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 space-y-3">
              <Sparkles className="w-8 h-8 text-zinc-600" />
              <p className="text-xs text-zinc-400 max-w-sm">
                Run a Full Channel Auto-Scan in Studio Browser, then generate your Persian Deep
                Diagnostic, Schedule Audit, and Video Blueprints.
              </p>
              <button
                onClick={() => onNavigate('diagnostic')}
                className="px-4 py-2 rounded-xl bg-[#6366F1] hover:bg-[#5558E6] text-xs font-semibold text-white cursor-pointer"
              >
                Go to Deep Diagnostic
              </button>
            </div>
          )}

          <div className="mt-4 pt-3 border-t border-white/[0.06] flex items-center justify-between text-xs">
            <button
              onClick={() => onNavigate('ideas')}
              className="text-zinc-300 hover:text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
              <span>{summary?.ideasCount ?? 0} Video Blueprints in Vault</span>
            </button>
            <button
              onClick={() => onNavigate('schedule')}
              className="text-zinc-300 hover:text-white flex items-center gap-1.5 cursor-pointer"
            >
              <CalendarClock className="w-3.5 h-3.5 text-[#10B981]" />
              <span>{summary?.scheduledVideos.length ?? 0} Scheduled Uploads</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Row: Scheduled Strip + Latest Capture Filmstrip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 glass-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-white flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#10B981]" />
              Upcoming Scheduled Queue
            </h3>
            <button
              onClick={() => onNavigate('schedule')}
              className="text-[11px] text-[#6366F1] hover:underline cursor-pointer"
            >
              Audit Timing →
            </button>
          </div>
          {summary?.scheduledVideos && summary.scheduledVideos.length > 0 ? (
            <div className="space-y-2 max-h-44 overflow-y-auto">
              {summary.scheduledVideos.map((v) => (
                <div
                  key={v.id}
                  className="p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-zinc-100 truncate">{v.title}</div>
                    <div className="text-[10px] font-mono-num text-zinc-400">
                      {v.publishedOrScheduledAt || 'Scheduled'}
                    </div>
                  </div>
                  <span className="shrink-0 text-[10px] px-2 py-0.5 rounded-full bg-[#6366F1]/15 text-[#818CF8]">
                    {v.isShort ? 'Short' : 'Long'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-zinc-500 py-8 text-center">
              No scheduled uploads detected in latest scan.
            </div>
          )}
        </div>

        <div className="lg:col-span-7 glass-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-white">Latest Studio Capture Filmstrip</h3>
            <button
              onClick={() => onNavigate('vault')}
              className="text-[11px] text-[#6366F1] hover:underline cursor-pointer"
            >
              Open Capture Vault →
            </button>
          </div>
          {summary?.latestRun?.screenshots && summary.latestRun.screenshots.length > 0 ? (
            <div className="flex gap-3 overflow-x-auto pb-1">
              {summary.latestRun.screenshots.map((shot) => (
                <button
                  key={shot.id}
                  onClick={() => onInspectScreenshot(shot)}
                  className="shrink-0 w-44 rounded-xl overflow-hidden border border-white/10 hover:border-[#FF2E54]/60 bg-black/40 text-left transition-all cursor-pointer group"
                >
                  {thumbs[shot.id] ? (
                    <img
                      src={thumbs[shot.id]}
                      alt={shot.pageType}
                      className="w-44 h-24 object-cover group-hover:scale-105 transition-transform"
                    />
                  ) : (
                    <div className="w-44 h-24 bg-white/[0.04] animate-pulse" />
                  )}
                  <div className="p-2">
                    <div className="text-[11px] font-semibold text-zinc-200 truncate">
                      {pageTypeLabel(shot.pageType)}
                    </div>
                    <div className="text-[10px] font-mono-num text-zinc-500">
                      {formatDateTime(shot.capturedAt)}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="text-xs text-zinc-500 py-8 text-center">
              Captured Studio screenshots will appear here after your first scan.
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
};
