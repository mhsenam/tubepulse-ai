import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Brain,
  Check,
  Copy,
  Download,
  FileText,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api';
import { MarkdownPreview } from '../components/MarkdownPreview';
import { formatDateTime } from '../lib/format';
import { useAiJobs } from '../context/AiJobsContext';

const QUICK_PROMPTS = [
  'بر اساس کل دیتای کانالم، مهم‌ترین کاری که این هفته باید انجام بدم چیه؟',
  'چرا نرخ کلیک (CTR) یا بازدید ویدیوهای اخیرم افت کرده؟',
  'بهترین زمان انتشار ویدیوهای زمان‌بندی‌شده‌ام به وقت نیویورک و تهران کی هست؟',
  'یک ایده ویدیوی وایرال با تیتر و قلاب ۳۰ ثانیه اول برای کانالم پیشنهاد بده.',
];

const NODE_COLORS: Record<string, string> = {
  channel_identity: '#FF2E54',
  metric_trend: '#6366F1',
  strength: '#10B981',
  weakness: '#F43F5E',
  video: '#38BDF8',
  schedule_rule: '#F59E0B',
  algorithm_signal: '#A855F7',
  idea: '#EC4899',
  chat_fact: '#14B8A6',
};

const NeuralThinkingBubble: React.FC = () => (
  <motion.div
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    className="flex justify-start"
  >
    <div className="glass-card rounded-2xl px-4 py-3.5 max-w-md border border-[#6366F1]/35 space-y-2.5">
      <div className="flex items-center gap-3">
        <div className="relative w-8 h-8 flex items-center justify-center shrink-0">
          <motion.span
            animate={{ scale: [1, 1.55, 1], opacity: [0.45, 0, 0.45] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute inset-0 rounded-full bg-gradient-to-tr from-[#FF2E54] via-[#6366F1] to-[#10B981]"
          />
          <motion.div
            animate={{ rotate: [0, 8, -8, 0] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
            className="relative w-7 h-7 rounded-full bg-gradient-to-br from-[#FF2E54] via-[#6366F1] to-[#10B981] flex items-center justify-center shadow-lg shadow-[#6366F1]/30"
          >
            <Brain className="w-3.5 h-3.5 text-white" />
          </motion.div>
        </div>

        <div className="rtl-content space-y-0.5">
          <div className="text-xs font-bold text-white flex items-center gap-2">
            <span>دارم فکر می‌کنم و حافظه عصبی کانالت رو وصل می‌کنم</span>
            <span className="inline-flex items-center gap-1" dir="ltr">
              {[0, 1, 2].map((i) => (
                <motion.span
                  key={i}
                  animate={{ y: [0, -4, 0], opacity: [0.35, 1, 0.35] }}
                  transition={{
                    duration: 0.9,
                    repeat: Infinity,
                    delay: i * 0.18,
                    ease: 'easeInOut',
                  }}
                  className="w-1.5 h-1.5 rounded-full bg-[#818CF8]"
                />
              ))}
            </span>
          </div>
          <div className="text-[10px] text-zinc-400">
            مرور مکالمه قبلی + فعال‌سازی نورون‌های مرتبط کانال...
          </div>
        </div>
      </div>

      {/* Animated Synaptic Pulse Bar */}
      <div className="h-1 w-full rounded-full bg-white/[0.07] overflow-hidden">
        <motion.div
          animate={{ x: ['-100%', '220%'] }}
          transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
          className="h-full w-1/2 rounded-full bg-gradient-to-r from-transparent via-[#6366F1] to-[#10B981]"
        />
      </div>
    </div>
  </motion.div>
);

export const ChannelChatPage: React.FC = () => {
  const qc = useQueryClient();
  const { chatSending: sending, chatStreamText, chatError: error, sendChatMessage } = useAiJobs();

  const [input, setInput] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [factLabel, setFactLabel] = useState('');
  const [factContent, setFactContent] = useState('');
  const [addingFact, setAddingFact] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const { data: messages = [] } = useQuery({
    queryKey: ['chat-messages'],
    queryFn: () => api.chat.getMessages(),
  });

  const { data: brain } = useQuery({
    queryKey: ['neural-memory'],
    queryFn: () => api.memory.getStats(),
  });

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || sending) return;
    if (!overrideText) setInput('');
    // Optimistically refresh shortly after send so user bubble appears immediately
    const promise = sendChatMessage(text);
    setTimeout(() => qc.invalidateQueries({ queryKey: ['chat-messages'] }), 120);
    await promise;
  };

  const handleCopy = async (id: number, content: string) => {
    await navigator.clipboard.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2000);
  };

  const handleExportMd = async (id: number, content: string) => {
    await api.export.markdown({
      fileName: `tubepulse-chat-reply-${id}.md`,
      content,
    });
  };

  const handleExportPdf = async (id: number, content: string) => {
    await api.export.pdf({
      fileName: `tubepulse-chat-reply-${id}.pdf`,
      title: 'پاسخ استراتژیست هوش مصنوعی TubePulse AI',
      content,
      isRtl: true,
    });
  };

  const handleSyncBrain = async () => {
    setSyncing(true);
    try {
      await api.memory.syncNow();
      await qc.invalidateQueries({ queryKey: ['neural-memory'] });
    } finally {
      setSyncing(false);
    }
  };

  const handleAddFact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!factContent.trim() || addingFact) return;
    setAddingFact(true);
    try {
      await api.memory.addFact({
        label: factLabel.trim() || 'Creator Goal / Preference',
        content: factContent.trim(),
      });
      setFactLabel('');
      setFactContent('');
      await qc.invalidateQueries({ queryKey: ['neural-memory'] });
    } finally {
      setAddingFact(false);
    }
  };

  const handleClearChat = async () => {
    await api.chat.clear();
    await qc.invalidateQueries({ queryKey: ['chat-messages'] });
  };

  const graphNodes = (brain?.topNeurons || []).slice(0, 14);
  const nodePos = new Map<number, { x: number; y: number; color: string; label: string }>();
  graphNodes.forEach((n, idx) => {
    if (idx === 0) {
      nodePos.set(n.id, { x: 150, y: 105, color: NODE_COLORS[n.nodeType] || '#6366F1', label: n.label });
    } else {
      const angle = ((idx - 1) / Math.max(1, graphNodes.length - 1)) * Math.PI * 2;
      const radius = idx % 2 === 0 ? 78 : 54;
      nodePos.set(n.id, {
        x: 150 + Math.cos(angle) * radius,
        y: 105 + Math.sin(angle) * radius,
        color: NODE_COLORS[n.nodeType] || '#6366F1',
        label: n.label,
      });
    }
  });

  return (
    <div className="p-4 h-full grid grid-cols-1 lg:grid-cols-12 gap-4 overflow-hidden">
      {/* Main AI Channel Chat Column */}
      <div className="lg:col-span-8 glass-card rounded-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#FF2E54] to-[#6366F1] flex items-center justify-center shadow-md shadow-[#6366F1]/25">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold text-white">AI Channel Strategist Chat</h1>
              <p className="text-[11px] text-zinc-400">
                Powered by 2-Hop Synaptic Neural Memory ({brain?.totalNeurons ?? 0} neurons •{' '}
                {brain?.totalSynapses ?? 0} synapses)
              </p>
            </div>
          </div>

          <button
            onClick={handleClearChat}
            className="px-2.5 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-xs text-zinc-400 hover:text-zinc-100 flex items-center gap-1.5 cursor-pointer"
            title="Clear chat history"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </button>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 && !sending && (
            <div className="py-10 text-center space-y-4">
              <Brain className="w-10 h-10 text-[#6366F1] mx-auto opacity-80" />
              <div className="space-y-1">
                <div className="text-sm font-bold text-white rtl-content text-center">
                  هر سوالی درباره کانال یوتیوبت داری بپرس!
                </div>
                <p className="text-xs text-zinc-400 max-w-md mx-auto rtl-content text-center">
                  حافظه عصبی تمام اسکن‌ها، ویدیوها، گزارش‌ها و مکالمات قبلی ما رو به هم وصل کرده تا
                  مثل یک رفیق متخصص و دقیق کمکت کنم.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-w-2xl mx-auto pt-2">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    onClick={() => handleSend(q)}
                    className="p-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-xs text-zinc-200 rtl-content transition-colors cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl p-4 text-xs ${
                  m.role === 'user'
                    ? 'bg-gradient-to-br from-[#6366F1] to-[#4F46E5] text-white rtl-content shadow-md shadow-[#6366F1]/20'
                    : 'bg-white/[0.04] border border-white/[0.09] text-zinc-100'
                }`}
              >
                {m.role === 'assistant' ? (
                  <>
                    <MarkdownPreview content={m.content} />
                    <div className="mt-3 pt-2.5 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-2 text-[10px]">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleCopy(m.id, m.content)}
                          className="px-2 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 flex items-center gap-1 transition-colors cursor-pointer"
                          title="Copy reply"
                        >
                          {copiedId === m.id ? (
                            <>
                              <Check className="w-3 h-3 text-[#10B981]" />
                              <span className="text-[#10B981]">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                        <button
                          onClick={() => handleExportMd(m.id, m.content)}
                          className="px-2 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 flex items-center gap-1 transition-colors cursor-pointer"
                          title="Export reply as Markdown"
                        >
                          <FileText className="w-3 h-3 text-[#818CF8]" />
                          <span>MD</span>
                        </button>
                        <button
                          onClick={() => handleExportPdf(m.id, m.content)}
                          className="px-2 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 flex items-center gap-1 transition-colors cursor-pointer"
                          title="Export reply as PDF"
                        >
                          <Download className="w-3 h-3 text-[#10B981]" />
                          <span>PDF</span>
                        </button>
                      </div>
                      <span className="font-mono-num text-zinc-400">
                        ⚡ {m.activatedNeuronIds.length} neurons • {formatDateTime(m.createdAt)}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="whitespace-pre-wrap">{m.content}</div>
                )}
              </div>
            </div>
          ))}

          {sending &&
            (chatStreamText ? (
              <div className="flex justify-start">
                <div className="max-w-[88%] rounded-2xl p-4 text-xs bg-white/[0.04] border border-[#6366F1]/30 text-zinc-100">
                  <MarkdownPreview content={chatStreamText} />
                </div>
              </div>
            ) : (
              <NeuralThinkingBubble />
            ))}

          {error && (
            <div className="p-3 rounded-xl bg-[#FF2E54]/10 border border-[#FF2E54]/30 text-xs text-[#FF2E54]">
              {error}
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3 border-t border-white/[0.08] flex gap-2 shrink-0"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={sending}
            placeholder="سوال خود را درباره کانال، ویدیوها، الگوریتم یا استراتژی رشد بنویسید..."
            className="flex-1 px-4 py-2.5 rounded-xl bg-black/40 border border-white/10 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-[#6366F1] rtl-content"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#FF2E54] to-[#6366F1] hover:brightness-110 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            Send
          </button>
        </form>
      </div>

      {/* Right Column: Neural Memory Brain Inspector */}
      <div className="lg:col-span-4 flex flex-col gap-4 overflow-y-auto">
        <div className="glass-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Brain className="w-4 h-4 text-[#FF2E54]" />
              <h2 className="text-xs font-bold text-white">Synaptic Neural Memory</h2>
            </div>
            <button
              onClick={handleSyncBrain}
              disabled={syncing}
              className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[11px] text-zinc-200 flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
              Sync Brain
            </button>
          </div>

          <div className="rounded-xl bg-black/35 border border-white/[0.07] p-2">
            <svg viewBox="0 0 300 210" className="w-full h-44">
              {(brain?.synapses || []).map((syn) => {
                const a = nodePos.get(syn.fromNeuronId);
                const b = nodePos.get(syn.toNeuronId);
                if (!a || !b) return null;
                return (
                  <line
                    key={syn.id}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke="rgba(129, 140, 248, 0.32)"
                    strokeWidth={Math.max(1, syn.weight * 2)}
                  />
                );
              })}
              {Array.from(nodePos.entries()).map(([id, pos], idx) => (
                <g key={id}>
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r={idx === 0 ? 11 : 6.5}
                    fill={pos.color}
                    fillOpacity={0.9}
                  >
                    <title>{pos.label}</title>
                  </circle>
                </g>
              ))}
            </svg>
            <div className="flex justify-between text-[10px] font-mono-num text-zinc-400 px-1">
              <span>{brain?.totalNeurons ?? 0} Neurons</span>
              <span>{brain?.totalSynapses ?? 0} Synapses</span>
            </div>
          </div>

          <div className="space-y-1.5 max-h-44 overflow-y-auto">
            {(brain?.topNeurons || []).slice(0, 8).map((n) => (
              <div
                key={n.id}
                className="px-2.5 py-1.5 rounded-lg bg-white/[0.03] border border-white/[0.06] flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: NODE_COLORS[n.nodeType] || '#6366F1' }}
                  />
                  <span className="text-[11px] text-zinc-200 truncate">{n.label}</span>
                </div>
                <span className="text-[10px] font-mono-num text-zinc-500 shrink-0">
                  w:{n.activationWeight.toFixed(1)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <form onSubmit={handleAddFact} className="glass-card rounded-2xl p-4 space-y-2.5">
          <div className="text-xs font-bold text-white flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5 text-[#10B981]" />
            Teach Channel Brain a Fact
          </div>
          <input
            value={factLabel}
            onChange={(e) => setFactLabel(e.target.value)}
            placeholder="عنوان (مثلاً: هدف ماه آینده یا سبک مخاطب)"
            className="w-full px-3 py-1.5 rounded-lg bg-black/40 border border-white/10 text-xs text-zinc-100 outline-none focus:border-[#10B981] rtl-content"
          />
          <textarea
            rows={2}
            value={factContent}
            onChange={(e) => setFactContent(e.target.value)}
            placeholder="مثلاً: هدفم رسیدن به ۱۰۰۰ سابسکرایبر با تمرکز روی مستندهای کوتاه هوش مصنوعی به زبان انگلیسی است."
            className="w-full px-3 py-1.5 rounded-lg bg-black/40 border border-white/10 text-xs text-zinc-100 outline-none focus:border-[#10B981] resize-none rtl-content"
          />
          <button
            type="submit"
            disabled={addingFact || !factContent.trim()}
            className="w-full py-2 rounded-xl bg-[#10B981] hover:brightness-110 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
          >
            {addingFact ? 'Storing Neuron...' : 'Store in Neural Memory'}
          </button>
        </form>
      </div>
    </div>
  );
};
