import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarClock,
  Clock,
  Loader2,
  Sparkles,
  ArrowRightLeft,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { useAiJobs } from '../context/AiJobsContext';

export const ScheduleAuditorPage: React.FC = () => {
  const { running: runningJobs, errors: jobErrors, runJob } = useAiJobs();
  const running = runningJobs.schedule;
  const error = jobErrors.schedule;

  const { data: audits = [] } = useQuery({
    queryKey: ['schedule-audits'],
    queryFn: () => api.db.getScheduleAudits(),
  });

  const { data: videos = [] } = useQuery({
    queryKey: ['videos'],
    queryFn: () => api.db.getVideos(),
  });

  const scheduledVideos = videos.filter((v) => v.visibility === 'scheduled');
  const latest = audits[0];

  const handleRunAudit = () => {
    runJob('schedule');
  };

  return (
    <div className="p-5 h-full overflow-y-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-extrabold text-white flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-[#10B981]" />
            Scheduled Uploads & Release Timing Auditor
          </h1>
          <p className="text-xs text-zinc-400">
            Cross-references your upcoming Studio queue against the purple Audience Activity Heatmap.
          </p>
        </div>

        <button
          onClick={handleRunAudit}
          disabled={running}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-110 disabled:opacity-50 text-xs font-semibold text-white flex items-center gap-2 shadow-lg shadow-[#10B981]/20 cursor-pointer"
        >
          {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {running ? 'Auditing Schedule...' : 'Run AI Schedule Audit'}
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-[#FF2E54]/10 border border-[#FF2E54]/30 text-xs text-[#FF2E54]">
          {error}
        </div>
      )}

      {/* Scheduled Queue Cadence Strip */}
      <div className="glass-card rounded-2xl p-4 space-y-3">
        <h2 className="text-xs font-bold text-white uppercase tracking-wider">
          Detected Upcoming Scheduled Queue ({scheduledVideos.length})
        </h2>
        {scheduledVideos.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {scheduledVideos.map((v) => (
              <div
                key={v.id}
                className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#6366F1]/20 text-[#818CF8]">
                    {v.isShort ? 'Short' : 'Long-Form'}
                  </span>
                  <span className="text-[10px] font-mono-num text-zinc-400">
                    {v.publishedOrScheduledAt || 'Pending date'}
                  </span>
                </div>
                <div className="text-xs font-semibold text-zinc-100 line-clamp-2">{v.title}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-xs text-zinc-500 py-4">
            No scheduled videos parsed yet — the AI will still inspect your Studio screenshots directly.
          </div>
        )}
      </div>

      {latest ? (
        <div className="space-y-5 rtl-content">
          <div className="text-[11px] text-zinc-400 font-mono-num" dir="ltr">
            Audit generated: {formatDateTime(latest.createdAt)} • Run #{latest.runId}
          </div>

          {/* Optimal Windows Grid */}
          <div className="glass-card rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#10B981] flex items-center gap-2">
              <Clock className="w-4 h-4" />
              بهترین پنجره‌های زمانی انتشار (بر اساس نقشه حرارتی مخاطبان)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {latest.optimalWindows.map((w, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.08] space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{w.day}</span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full ${
                        w.intensity === 'peak'
                          ? 'bg-[#FF2E54]/20 text-[#FF2E54]'
                          : w.intensity === 'high'
                          ? 'bg-[#6366F1]/20 text-[#A5B4FC]'
                          : 'bg-zinc-700/50 text-zinc-300'
                      }`}
                    >
                      {w.intensity === 'peak' ? 'اوج حضور' : w.intensity === 'high' ? 'بالا' : 'متوسط'}
                    </span>
                  </div>
                  <div className="text-xs font-mono-num text-[#10B981]">{w.timeRange}</div>
                  <p className="text-xs text-zinc-300">{w.reason}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Detected Conflicts */}
          <div className="glass-card rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#FF2E54] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              تداخل‌ها و خطاهای زمان‌بندی شناسایی‌شده
            </h2>
            <div className="space-y-2.5">
              {latest.detectedIssues.map((issue, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl bg-[#FF2E54]/7 border border-[#FF2E54]/20 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{issue.videoTitle}</span>
                    <span className="text-[11px] font-mono-num text-zinc-400">
                      {issue.scheduledAt}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-200">{issue.issue}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Concrete Rescheduling Recommendations */}
          <div className="glass-card rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#818CF8] flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4" />
              پیشنهادهای دقیق تغییر زمان انتشار
            </h2>
            <div className="space-y-3">
              {latest.recommendations.map((rec, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.08] space-y-2"
                >
                  <div className="text-xs font-bold text-white">{rec.videoTitle}</div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-lg bg-zinc-800 text-zinc-300">
                      فعلی: {rec.currentSlot}
                    </span>
                    <span className="text-zinc-500">←</span>
                    <span className="px-2.5 py-1 rounded-lg bg-[#10B981]/15 text-[#10B981] font-semibold">
                      پیشنهادی: {rec.recommendedSlot}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300">{rec.reasoning}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="glass-card rounded-2xl p-12 text-center space-y-3">
          <CalendarClock className="w-10 h-10 text-zinc-600 mx-auto" />
          <p className="text-xs text-zinc-400">
            Click "Run AI Schedule Audit" after scanning YouTube Studio to analyze your Audience
            Heatmap and upcoming release slots in Persian.
          </p>
        </div>
      )}
    </div>
  );
};
