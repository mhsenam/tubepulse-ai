import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  CheckSquare,
  Download,
  FileText,
  Loader2,
  Sparkles,
  Square,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
} from 'recharts';
import type { ActionPlanTask, AiReportRecord } from '@shared/types';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { MarkdownPreview } from '../components/MarkdownPreview';
import { useAiJobs } from '../context/AiJobsContext';

function reportToMarkdown(r: AiReportRecord): string {
  const strengths = r.strengths
    .map((s) => `- **${s.title}** (${s.impact}): ${s.evidence}`)
    .join('\n');
  const weaknesses = r.weaknesses
    .map((w) => `- **${w.title}** (${w.impact}): ${w.evidence}`)
    .join('\n');
  const plan = r.actionPlan
    .map((t) => `- [${t.completed ? 'x' : ' '}] **${t.title}** (${t.phase}): ${t.description}`)
    .join('\n');

  return `# گزارش عارضه‌یابی جامع کانال یوتیوب (TubePulse AI)

**امتیاز سلامت کانال:** ${r.healthScore}/100  
**مدل هوش مصنوعی:** ${r.modelUsed}  
**تاریخ:** ${r.createdAt}

## تشخیص مدیریتی
${r.summaryMd}

## نقاط قوت و الگوهای برنده
${strengths}

## نقاط ضعف و گلوگاه‌های ریزش
${weaknesses}

## برنامه اقدام ۳۰ روزه
${plan}
`;
}

export const DiagnosticPage: React.FC = () => {
  const qc = useQueryClient();
  const { running: runningJobs, errors: jobErrors, runJob } = useAiJobs();
  const running = runningJobs.diagnostic;
  const error = jobErrors.diagnostic;
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const { data: reports = [] } = useQuery({
    queryKey: ['ai-reports'],
    queryFn: () => api.db.getAiReports(),
  });

  const activeReport = reports.find((r) => r.id === selectedId) ?? reports[0];

  const handleRunDiagnostic = () => {
    setSelectedId(null);
    runJob('diagnostic');
  };

  const handleToggleTask = async (taskId: string) => {
    if (!activeReport) return;
    await api.db.toggleActionTask(activeReport.id, taskId);
    await qc.invalidateQueries({ queryKey: ['ai-reports'] });
    await qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
  };

  const handleExportMd = async () => {
    if (!activeReport) return;
    await api.export.markdown({
      fileName: `tubepulse-diagnostic-run-${activeReport.runId}.md`,
      content: reportToMarkdown(activeReport),
    });
  };

  const handleExportPdf = async () => {
    if (!activeReport) return;
    await api.export.pdf({
      fileName: `tubepulse-diagnostic-run-${activeReport.runId}.pdf`,
      title: 'گزارش عارضه‌یابی کانال یوتیوب',
      content: reportToMarkdown(activeReport),
      isRtl: true,
    });
  };

  const radarData = activeReport
    ? [
        { axis: 'CTR & Packaging', score: activeReport.scoresBreakdown.packagingCtr },
        { axis: 'Retention', score: activeReport.scoresBreakdown.retentionPacing },
        { axis: 'Consistency', score: activeReport.scoresBreakdown.uploadConsistency },
        { axis: 'Discovery', score: activeReport.scoresBreakdown.discoveryBrowseSearch },
        { axis: 'Sub Conv.', score: activeReport.scoresBreakdown.subscriberConversion },
      ]
    : [];

  const phases: Array<{ key: ActionPlanTask['phase']; label: string; color: string }> = [
    { key: 'quick_wins', label: 'بردهای سریع (این هفته)', color: 'text-[#10B981]' },
    { key: 'structural_fixes', label: 'اصلاحات ساختاری (۲ هفته آینده)', color: 'text-[#818CF8]' },
    { key: 'long_term_bets', label: 'سرمایه‌گذاری‌های بلندمدت (۳۰ روز)', color: 'text-[#FF2E54]' },
  ];

  return (
    <div className="p-5 h-full overflow-y-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-extrabold text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-[#FF2E54]" />
            Deep Channel Diagnostic & 30-Day Action Plan
          </h1>
          <p className="text-xs text-zinc-400">
            Multimodal Antigravity Vision AI audit of your Studio screenshots in Persian (RTL).
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeReport && (
            <>
              <button
                onClick={handleExportMd}
                className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] text-xs font-medium text-zinc-200 flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                Export MD
              </button>
              <button
                onClick={handleExportPdf}
                className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] text-xs font-medium text-zinc-200 flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export PDF
              </button>
            </>
          )}
          <button
            onClick={handleRunDiagnostic}
            disabled={running}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF2E54] to-[#6366F1] hover:brightness-110 disabled:opacity-50 text-xs font-semibold text-white flex items-center gap-2 shadow-lg shadow-[#FF2E54]/20 cursor-pointer"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {running ? 'Running Vision Audit...' : 'Generate Deep Diagnostic'}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-[#FF2E54]/10 border border-[#FF2E54]/30 text-xs text-[#FF2E54]">
          {error}
        </div>
      )}

      {activeReport ? (
        <div className="space-y-5">
          {/* Top Radar + Executive Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 glass-card rounded-2xl p-5 flex flex-col items-center justify-between">
              <div className="w-full flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-400">Overall Health Score</span>
                <span className="text-3xl font-extrabold font-mono-num text-[#10B981]">
                  {activeReport.healthScore}
                  <span className="text-xs text-zinc-500">/100</span>
                </span>
              </div>
              <div className="w-full h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarData}>
                    <PolarGrid stroke="rgba(255,255,255,0.12)" />
                    <PolarAngleAxis dataKey="axis" tick={{ fill: '#d4d4d8', fontSize: 11 }} />
                    <Radar
                      dataKey="score"
                      stroke="#FF2E54"
                      fill="#FF2E54"
                      fillOpacity={0.28}
                      strokeWidth={2}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
              <div className="w-full text-[10px] font-mono-num text-zinc-500 flex justify-between">
                <span>Model: {activeReport.modelUsed}</span>
                <span>{formatDateTime(activeReport.createdAt)}</span>
              </div>
            </div>

            <div className="lg:col-span-7 glass-card rounded-2xl p-5 rtl-content space-y-3">
              <h2 className="text-sm font-bold text-white">تشخیص جامع مدیریتی کانال</h2>
              <div className="text-xs text-zinc-200 leading-7">
                <MarkdownPreview content={activeReport.summaryMd} />
              </div>
            </div>
          </div>

          {/* Strengths & Weaknesses */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 rtl-content">
            <div className="glass-card rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#10B981] flex items-center gap-2">
                <TrendingUp className="w-4 h-4" />
                نقاط قوت و الگوهای برنده
              </h3>
              <div className="space-y-2.5">
                {activeReport.strengths.map((s, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl bg-[#10B981]/8 border border-[#10B981]/20 space-y-1"
                  >
                    <div className="text-xs font-bold text-white">{s.title}</div>
                    <p className="text-xs text-zinc-300">{s.evidence}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-card rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#FF2E54] flex items-center gap-2">
                <TrendingDown className="w-4 h-4" />
                نقاط ضعف و نشتی‌های رشد
              </h3>
              <div className="space-y-2.5">
                {activeReport.weaknesses.map((w, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl bg-[#FF2E54]/8 border border-[#FF2E54]/20 space-y-1"
                  >
                    <div className="text-xs font-bold text-white">{w.title}</div>
                    <p className="text-xs text-zinc-300">{w.evidence}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Interactive 30-Day Action Plan */}
          <div className="glass-card rounded-2xl p-5 rtl-content space-y-4">
            <h3 className="text-sm font-bold text-white">برنامه اقدام اولویت‌بندی‌شده ۳۰ روزه</h3>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {phases.map((phase) => {
                const tasks = activeReport.actionPlan.filter((t) => t.phase === phase.key);
                return (
                  <div
                    key={phase.key}
                    className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-3"
                  >
                    <div className={`text-xs font-bold ${phase.color}`}>{phase.label}</div>
                    <div className="space-y-2.5">
                      {tasks.map((task) => (
                        <button
                          key={task.id}
                          onClick={() => handleToggleTask(task.id)}
                          className={`w-full p-3 rounded-xl border text-right transition-all cursor-pointer flex items-start gap-2.5 ${
                            task.completed
                              ? 'bg-[#10B981]/10 border-[#10B981]/25 opacity-70'
                              : 'bg-black/30 border-white/[0.07] hover:border-white/20'
                          }`}
                        >
                          {task.completed ? (
                            <CheckSquare className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                          ) : (
                            <Square className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
                          )}
                          <div className="space-y-1">
                            <div
                              className={`text-xs font-semibold ${
                                task.completed ? 'line-through text-zinc-400' : 'text-zinc-100'
                              }`}
                            >
                              {task.title}
                            </div>
                            <p className="text-[11px] text-zinc-400">{task.description}</p>
                            <div className="text-[10px] text-[#818CF8]">
                              اثر مورد انتظار: {task.expectedImpact}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="glass-card rounded-2xl p-12 text-center space-y-3">
          <Activity className="w-10 h-10 text-zinc-600 mx-auto" />
          <p className="text-xs text-zinc-400">
            No diagnostic reports yet. Scan YouTube Studio first, then click "Generate Deep Diagnostic".
          </p>
        </div>
      )}
    </div>
  );
};
