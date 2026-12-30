import React, { useEffect, useState } from 'react';
import { Loader2, Send, Sparkles, X } from 'lucide-react';
import type { CapturedScreenshotRecord } from '@shared/types';
import { api } from '../lib/api';
import { formatDateTime, pageTypeLabel } from '../lib/format';
import { MarkdownPreview } from './MarkdownPreview';

interface LightboxModalProps {
  screenshot: CapturedScreenshotRecord | null;
  onClose: () => void;
}

export const LightboxModal: React.FC<LightboxModalProps> = ({ screenshot, onClose }) => {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (!screenshot) {
      setImageUrl(null);
      setAnswer('');
      setQuestion('');
      return;
    }
    api.capture.readImage(screenshot.filePath).then(setImageUrl);
  }, [screenshot]);

  if (!screenshot) return null;

  const handleAsk = async () => {
    if (!question.trim() || asking) return;
    setAsking(true);
    try {
      const res = await api.ai.askScreenshot({
        screenshotId: screenshot.id,
        runId: screenshot.runId,
        question: question.trim(),
      });
      setAnswer(res.answer);
    } catch (err) {
      setAnswer(`Error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setAsking(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl h-[86vh] glass-panel rounded-2xl border border-white/[0.12] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.08]">
          <div>
            <h3 className="text-sm font-bold text-white">{pageTypeLabel(screenshot.pageType)}</h3>
            <p className="text-[11px] text-zinc-400 font-mono-num">
              {formatDateTime(screenshot.capturedAt)} • {screenshot.pageUrl}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/[0.1] text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 overflow-hidden">
          <div className="lg:col-span-2 bg-black/60 p-4 flex items-center justify-center overflow-auto">
            {imageUrl ? (
              <img
                src={imageUrl}
                alt={screenshot.pageType}
                className="max-w-full max-h-full rounded-xl border border-white/10 shadow-2xl"
              />
            ) : (
              <div className="text-xs text-zinc-500">Loading screenshot...</div>
            )}
          </div>

          <div className="border-l border-white/[0.08] p-4 flex flex-col gap-3 overflow-y-auto">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#6366F1]">
              <Sparkles className="w-4 h-4" />
              Ask Antigravity AI about this Screen
            </div>
            <div className="flex gap-2">
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAsk()}
                placeholder="مثلاً: چرا نرخ کلیک یا ریزش مخاطب این نمودار بالاست؟"
                className="flex-1 px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-xs text-zinc-100 outline-none focus:border-[#6366F1] rtl-content"
              />
              <button
                onClick={handleAsk}
                disabled={asking || !question.trim()}
                className="px-3 py-2 rounded-xl bg-[#6366F1] hover:bg-[#5558E6] disabled:opacity-50 text-white cursor-pointer"
              >
                {asking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </div>

            {answer && (
              <div className="p-3.5 rounded-xl bg-[#6366F1]/10 border border-[#6366F1]/25 text-xs text-zinc-100">
                <MarkdownPreview content={answer} />
              </div>
            )}

            <div className="pt-2 border-t border-white/[0.07]">
              <div className="text-[11px] font-semibold text-zinc-400 mb-1.5">
                Extracted DOM Text Excerpt
              </div>
              <pre className="text-[10px] font-mono-num text-zinc-400 whitespace-pre-wrap bg-black/40 p-3 rounded-xl border border-white/[0.06] max-h-64 overflow-y-auto">
                {screenshot.domTextExcerpt || 'No DOM text extracted.'}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
