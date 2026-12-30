import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Compass, Loader2, Radar as RadarIcon, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { useAiJobs } from '../context/AiJobsContext';

export const AlgorithmRadarPage: React.FC = () => {
  const { running: runningJobs, errors: jobErrors, runJob } = useAiJobs();
  const running = runningJobs.algorithm;
  const error = jobErrors.algorithm;

  const { data: briefings = [] } = useQuery({
    queryKey: ['algorithm-briefings'],
    queryFn: () => api.db.getAlgorithmBriefings(),
  });

  const latest = briefings[0];

  const handleGenerate = () => {
    runJob('algorithm');
  };

  return (
    <div className="p-5 h-full overflow-y-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-extrabold text-white flex items-center gap-2">
            <Compass className="w-5 h-5 text-[#6366F1]" />
            2026/2027 YouTube Algorithm Radar
          </h1>
          <p className="text-xs text-zinc-400">
            Maps current YouTube recommendation signals directly to gaps detected in your Studio captures.
          </p>
        </div>
        <button
          onClick={handleGenerate}
          disabled={running}
          className="px-4 py-2 rounded-xl bg-[#6366F1] hover:bg-[#5558E6] disabled:opacity-50 text-xs font-semibold text-white flex items-center gap-2 shadow-lg shadow-[#6366F1]/25 cursor-pointer"
        >
          {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {running ? 'Synthesizing Signals...' : 'Generate 2026/2027 Briefing'}
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-[#FF2E54]/10 border border-[#FF2E54]/30 text-xs text-[#FF2E54]">
          {error}
        </div>
      )}

      {latest ? (
        <div className="space-y-5 rtl-content">
          <div className="glass-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-white">{latest.title}</h2>
            <span className="text-[11px] font-mono-num text-zinc-400" dir="ltr">
              {formatDateTime(latest.createdAt)}
            </span>
          </div>

          {/* Core Signals */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-[#818CF8]">سیگنال‌های کلیدی الگوریتم ۲۰۲۶/۲۰۲۷</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {latest.keySignals.map((sig, idx) => (
                <div key={idx} className="glass-card rounded-2xl p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{sig.signalName}</span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full ${
                        sig.weight === 'critical'
                          ? 'bg-[#FF2E54]/20 text-[#FF2E54]'
                          : sig.weight === 'high'
                          ? 'bg-[#6366F1]/20 text-[#A5B4FC]'
                          : 'bg-[#10B981]/20 text-[#10B981]'
                      }`}
                    >
                      {sig.weight === 'critical'
                        ? 'حیاتی'
                        : sig.weight === 'high'
                        ? 'مهم'
                        : 'نوظهور'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300">{sig.explanation}</p>
                  <div className="text-[11px] text-[#10B981] pt-1 border-t border-white/[0.06]">
                    معیار هدف: {sig.benchmark}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Channel Gap Mapping */}
          <div className="glass-card rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <RadarIcon className="w-4 h-4 text-[#FF2E54]" />
              انطباق الگوریتم با شکاف‌های واقعی کانال شما
            </h3>
            <div className="space-y-3">
              {latest.channelGapMapping.map((gap, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.08] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{gap.signalName}</span>
                    <span
                      className={`text-[10px] px-2.5 py-0.5 rounded-full font-semibold ${
                        gap.channelStatus === 'strong'
                          ? 'bg-[#10B981]/15 text-[#10B981]'
                          : gap.channelStatus === 'needs_work'
                          ? 'bg-amber-500/15 text-amber-400'
                          : 'bg-[#FF2E54]/15 text-[#FF2E54]'
                      }`}
                    >
                      {gap.channelStatus === 'strong'
                        ? 'وضعیت قوی'
                        : gap.channelStatus === 'needs_work'
                        ? 'نیازمند بهبود'
                        : 'شکاف بحرانی'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400">
                    <strong className="text-zinc-200">شواهد استودیو:</strong> {gap.observedEvidence}
                  </p>
                  <p className="text-xs text-zinc-200 bg-[#6366F1]/10 border border-[#6366F1]/20 rounded-lg p-2.5">
                    <strong className="text-[#A5B4FC]">راه‌حل تاکتیکی:</strong> {gap.tacticalFix}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="glass-card rounded-2xl p-12 text-center space-y-3">
          <Compass className="w-10 h-10 text-zinc-600 mx-auto" />
          <p className="text-xs text-zinc-400">
            Generate your first 2026/2027 Algorithm Briefing mapped to your latest Studio captures.
          </p>
        </div>
      )}
    </div>
  );
};
