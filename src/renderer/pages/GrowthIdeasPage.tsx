import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Download,
  FileText,
  Lightbulb,
  Loader2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { GrowthIdeaRecord, GrowthIdeaStatus } from '@shared/types';
import { api } from '../lib/api';
import { MarkdownPreview } from '../components/MarkdownPreview';
import { useAiJobs } from '../context/AiJobsContext';

const STATUS_OPTIONS: Array<{ value: GrowthIdeaStatus; label: string }> = [
  { value: 'backlog', label: 'ایده (Backlog)' },
  { value: 'scripting', label: 'سناریونویسی' },
  { value: 'filming', label: 'فیلم‌برداری' },
  { value: 'scheduled', label: 'زمان‌بندی‌شده' },
  { value: 'published', label: 'منتشرشده' },
];

function ideasToMarkdown(ideas: GrowthIdeaRecord[]): string {
  return ideas
    .map((idea, idx) => {
      const titles = idea.titleVariants
        .map((t, i) => `  ${i + 1}. **${t.title}** (${t.estimatedCtrBoost}) — ${t.curiosityGap}`)
        .join('\n');
      return `## بلوپرینت #${idx + 1} (اثرگذاری: ${idea.impactScore}/10 | زحمت تولید: ${idea.effortScore}/10)

### ۳ پیشنهاد تیتر پربازدید
${titles}

### کانسپت تامبنیل
${idea.thumbnailConcept}

### اسکریپت قلاب ۳۰ ثانیه اول (Hook)
${idea.hookScript}

### مکانیزم تبدیل بیننده به سابسکرایبر
${idea.subStrategy}
`;
    })
    .join('\n---\n\n');
}

export const GrowthIdeasPage: React.FC = () => {
  const qc = useQueryClient();
  const { running: runningJobs, errors: jobErrors, runJob } = useAiJobs();
  const running = runningJobs.ideas;
  const error = jobErrors.ideas;
  const [filterStatus, setFilterStatus] = useState<string>('all');

  const { data: ideas = [] } = useQuery({
    queryKey: ['growth-ideas'],
    queryFn: () => api.db.getGrowthIdeas(),
  });

  const filtered =
    filterStatus === 'all' ? ideas : ideas.filter((i) => i.status === filterStatus);

  const handleGenerate = () => {
    runJob('ideas');
  };

  const handleStatusChange = async (id: number, status: GrowthIdeaStatus) => {
    await api.db.updateIdeaStatus(id, status);
    await qc.invalidateQueries({ queryKey: ['growth-ideas'] });
  };

  const handleDelete = async (id: number) => {
    await api.db.deleteIdea(id);
    await qc.invalidateQueries({ queryKey: ['growth-ideas'] });
    await qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
  };

  const handleExportMd = async () => {
    if (filtered.length === 0) return;
    await api.export.markdown({
      fileName: 'tubepulse-video-blueprints.md',
      content: `# بلوپرینت‌های رشد کانال یوتیوب (TubePulse AI)\n\n${ideasToMarkdown(filtered)}`,
    });
  };

  const handleExportPdf = async () => {
    if (filtered.length === 0) return;
    await api.export.pdf({
      fileName: 'tubepulse-video-blueprints.pdf',
      title: 'بلوپرینت‌های رشد و ایده‌های ویدیویی',
      content: ideasToMarkdown(filtered),
      isRtl: true,
    });
  };

  return (
    <div className="p-5 h-full overflow-y-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-extrabold text-white flex items-center gap-2">
            <Lightbulb className="w-5 h-5 text-amber-400" />
            High-Growth Video Blueprints & Idea Vault
          </h1>
          <p className="text-xs text-zinc-400">
            3 high-CTR title variants, thumbnail composition, 30s hook scripts, and subscriber conversion levers.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {filtered.length > 0 && (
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
            onClick={handleGenerate}
            disabled={running}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-[#FF2E54] hover:brightness-110 disabled:opacity-50 text-xs font-semibold text-white flex items-center gap-2 shadow-lg shadow-amber-500/20 cursor-pointer"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {running ? 'Generating Blueprints...' : 'Generate 5 Video Blueprints'}
          </button>
        </div>
      </div>

      {/* Kanban Filter Bar */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setFilterStatus('all')}
          className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer ${
            filterStatus === 'all'
              ? 'bg-white/[0.12] text-white'
              : 'bg-white/[0.04] text-zinc-400 hover:text-white'
          }`}
        >
          All ({ideas.length})
        </button>
        {STATUS_OPTIONS.map((s) => (
          <button
            key={s.value}
            onClick={() => setFilterStatus(s.value)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer ${
              filterStatus === s.value
                ? 'bg-[#6366F1]/25 text-[#A5B4FC] border border-[#6366F1]/40'
                : 'bg-white/[0.04] text-zinc-400 hover:text-white'
            }`}
          >
            {s.label} ({ideas.filter((i) => i.status === s.value).length})
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-[#FF2E54]/10 border border-[#FF2E54]/30 text-xs text-[#FF2E54]">
          {error}
        </div>
      )}

      {filtered.length > 0 ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 rtl-content">
          {filtered.map((idea) => (
            <div key={idea.id} className="glass-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.07]">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono-num px-2.5 py-0.5 rounded-full bg-[#10B981]/15 text-[#10B981]">
                    اثرگذاری {idea.impactScore}/10
                  </span>
                  <span className="text-[11px] font-mono-num px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-400">
                    تلاش {idea.effortScore}/10
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={idea.status}
                    onChange={(e) => handleStatusChange(idea.id, e.target.value as GrowthIdeaStatus)}
                    className="px-2.5 py-1 rounded-lg bg-[#0d0d14] border border-white/10 text-[11px] text-zinc-200 outline-none"
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => handleDelete(idea.id)}
                    className="p-1.5 rounded-lg hover:bg-[#FF2E54]/20 text-zinc-400 hover:text-[#FF2E54] cursor-pointer"
                    title="Delete Blueprint"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* 3 Title Variants */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold text-[#FF2E54]">۳ پیشنهاد تیتر با CTR بالا</div>
                {idea.titleVariants.map((tv, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">{tv.title}</span>
                      <span className="text-[10px] font-mono-num text-[#10B981] shrink-0">
                        {tv.estimatedCtrBoost}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-400">{tv.curiosityGap}</div>
                  </div>
                ))}
              </div>

              {/* Thumbnail & Hook */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-1">
                  <div className="text-[11px] font-bold text-[#818CF8]">کانسپت تامبنیل</div>
                  <div className="text-xs text-zinc-300">
                    <MarkdownPreview content={idea.thumbnailConcept} />
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-1">
                  <div className="text-[11px] font-bold text-[#10B981]">مکانیزم جذب سابسکرایبر</div>
                  <div className="text-xs text-zinc-300">
                    <MarkdownPreview content={idea.subStrategy} />
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-black/40 border border-white/[0.07] space-y-1">
                <div className="text-[11px] font-bold text-amber-400">
                  اسکریپت قلاب ۳۰ ثانیه اول (First 30s Hook)
                </div>
                <div className="text-xs text-zinc-200">
                  <MarkdownPreview content={idea.hookScript} />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="glass-card rounded-2xl p-12 text-center space-y-3">
          <Lightbulb className="w-10 h-10 text-zinc-600 mx-auto" />
          <p className="text-xs text-zinc-400">
            Click "Generate 5 Video Blueprints" to synthesize high-CTR Persian video concepts from your channel data.
          </p>
        </div>
      )}
    </div>
  );
};
