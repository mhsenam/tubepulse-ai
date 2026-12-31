import { desc, eq, and } from 'drizzle-orm';
import { getDb } from '../db/index';
import { memoryNeurons, memorySynapses, chatMessages } from '../db/schema';
import { dbRepo } from '../db/repository';
import type {
  ChatMessageRecord,
  MemoryNeuronRecord,
  MemorySynapseRecord,
  NeuralMemoryStats,
  NeuronType,
} from '@shared/types';

function tokenize(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  return Array.from(new Set(cleaned)).slice(0, 40);
}

function safeJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const neuralMemory = {
  upsertNeuron(input: {
    channelId: number;
    nodeType: NeuronType;
    label: string;
    content: string;
    sourceRef: string;
    weight?: number;
  }): number {
    const db = getDb();
    const now = new Date().toISOString();
    const keywords = tokenize(`${input.label} ${input.content}`);

    const existing = db
      .select()
      .from(memoryNeurons)
      .where(
        and(
          eq(memoryNeurons.channelId, input.channelId),
          eq(memoryNeurons.sourceRef, input.sourceRef)
        )
      )
      .get();

    if (existing) {
      db.update(memoryNeurons)
        .set({
          label: input.label,
          content: input.content,
          keywordsJson: JSON.stringify(keywords),
          activationWeight: Math.min(5, Math.max(existing.activationWeight, input.weight ?? 1.2)),
          lastActivatedAt: now,
        })
        .where(eq(memoryNeurons.id, existing.id))
        .run();
      return existing.id;
    }

    const row = db
      .insert(memoryNeurons)
      .values({
        channelId: input.channelId,
        nodeType: input.nodeType,
        label: input.label,
        content: input.content,
        activationWeight: input.weight ?? 1.0,
        accessCount: 1,
        keywordsJson: JSON.stringify(keywords),
        sourceRef: input.sourceRef,
        lastActivatedAt: now,
        createdAt: now,
      })
      .returning()
      .get();

    return row.id;
  },

  connectSynapse(fromId: number, toId: number, relationType: string, weight = 0.7): void {
    if (fromId === toId) return;
    const db = getDb();
    const existing = db
      .select()
      .from(memorySynapses)
      .where(
        and(eq(memorySynapses.fromNeuronId, fromId), eq(memorySynapses.toNeuronId, toId))
      )
      .get();

    if (existing) {
      // Hebbian reinforcement
      const boosted = Math.min(1.0, Number((existing.weight + 0.05).toFixed(3)));
      db.update(memorySynapses)
        .set({ weight: boosted, relationType })
        .where(eq(memorySynapses.id, existing.id))
        .run();
      return;
    }

    db.insert(memorySynapses)
      .values({
        fromNeuronId: fromId,
        toNeuronId: toId,
        relationType,
        weight,
        createdAt: new Date().toISOString(),
      })
      .run();
  },

  /**
   * Synchronizes all channel data (scans, videos, diagnostics, schedule audits,
   * algorithm briefings, and video blueprints) into the Neural Memory Graph.
   */
  syncChannelBrain(): NeuralMemoryStats {
    const channel = dbRepo.getPrimaryChannel();
    if (!channel) {
      return this.getStats();
    }

    const runs = dbRepo.getCaptureRuns(10);
    const latestRun = runs[0];
    const videos = dbRepo.getVideos(channel.id);
    const reports = dbRepo.getAiReports();
    const audits = dbRepo.getScheduleAudits();
    const briefings = dbRepo.getAlgorithmBriefings();
    const ideas = dbRepo.getGrowthIdeas();

    // 1. Core Channel Identity Hub Neuron
    const m = latestRun?.extractedMetrics || {};
    const channelNeuronId = this.upsertNeuron({
      channelId: channel.id,
      nodeType: 'channel_identity',
      label: `Channel: ${channel.title}`,
      content: `کانال ${channel.title} (${channel.ytChannelHandle}) | سابسکرایبر: ${
        channel.subscriberCount
      } | بازدید ۲۸ روزه: ${m.views28d ?? 'نامشخص'} | واچ‌تایم: ${
        m.watchTimeHours28d ?? 'نامشخص'
      } ساعت | میانگین CTR: ${m.avgCtrPct ?? 'نامشخص'}% | میانگین زمان تماشا (AVD): ${
        m.avgViewDurationSec ?? 'نامشخص'
      } ثانیه | ویدیوهای زمان‌بندی‌شده: ${m.scheduledCount ?? 0}`,
      sourceRef: `channel:${channel.id}`,
      weight: 2.5,
    });

    // 2. Video Neurons (connected to channel hub)
    const videoNeuronIds: Array<{ id: number; title: string }> = [];
    for (const v of videos.slice(0, 35)) {
      const nid = this.upsertNeuron({
        channelId: channel.id,
        nodeType: 'video',
        label: `${v.isShort ? '[Short]' : '[Long]'} ${v.title}`,
        content: `ویدیو "${v.title}" | نوع: ${v.isShort ? 'Shorts' : 'Long-form'} | وضعیت: ${
          v.visibility
        } | تاریخ/زمان‌بندی: ${v.publishedOrScheduledAt || 'نامشخص'} | بازدید: ${v.views} | CTR: ${
          v.ctrPct ?? '—'
        }% | AVD: ${v.avgViewDurationSec ?? '—'}s`,
        sourceRef: `video:${v.id}`,
        weight: v.visibility === 'scheduled' ? 1.6 : 1.1,
      });
      this.connectSynapse(channelNeuronId, nid, 'owns_video', 0.7);
      videoNeuronIds.push({ id: nid, title: v.title.toLowerCase() });
    }

    // 3. Diagnostic Report Neurons (summary, strengths, weaknesses, action plan)
    const latestReport = reports[0];
    if (latestReport) {
      const diagHubId = this.upsertNeuron({
        channelId: channel.id,
        nodeType: 'metric_trend',
        label: `Health Score ${latestReport.healthScore}/100`,
        content: `امتیاز سلامت کانال: ${latestReport.healthScore}/100 | CTR/Packaging: ${latestReport.scoresBreakdown.packagingCtr} | Retention: ${latestReport.scoresBreakdown.retentionPacing} | Consistency: ${latestReport.scoresBreakdown.uploadConsistency} | Discovery: ${latestReport.scoresBreakdown.discoveryBrowseSearch} | SubConv: ${latestReport.scoresBreakdown.subscriberConversion}\nخلاصه: ${latestReport.summaryMd}`,
        sourceRef: `report:${latestReport.id}:summary`,
        weight: 2.2,
      });
      this.connectSynapse(channelNeuronId, diagHubId, 'diagnosed_as', 0.92);

      latestReport.strengths.forEach((s, idx) => {
        const sid = this.upsertNeuron({
          channelId: channel.id,
          nodeType: 'strength',
          label: s.title,
          content: `نقطه قوت (${s.impact}): ${s.title} — ${s.evidence}`,
          sourceRef: `report:${latestReport.id}:str:${idx}`,
          weight: 1.7,
        });
        this.connectSynapse(diagHubId, sid, 'boosts', 0.85);
        // Link to any mentioned video
        for (const v of videoNeuronIds) {
          if (v.title.length > 6 && s.evidence.toLowerCase().includes(v.title.slice(0, 14))) {
            this.connectSynapse(sid, v.id, 'evidenced_by', 0.9);
          }
        }
      });

      latestReport.weaknesses.forEach((w, idx) => {
        const wid = this.upsertNeuron({
          channelId: channel.id,
          nodeType: 'weakness',
          label: w.title,
          content: `نقطه ضعف (${w.impact}): ${w.title} — ${w.evidence}`,
          sourceRef: `report:${latestReport.id}:weak:${idx}`,
          weight: 1.8,
        });
        this.connectSynapse(diagHubId, wid, 'hurts', 0.88);
        for (const v of videoNeuronIds) {
          if (v.title.length > 6 && w.evidence.toLowerCase().includes(v.title.slice(0, 14))) {
            this.connectSynapse(wid, v.id, 'evidenced_by', 0.9);
          }
        }
      });
    }

    // 4. Schedule Audit Neurons
    const latestAudit = audits[0];
    if (latestAudit) {
      const schedId = this.upsertNeuron({
        channelId: channel.id,
        nodeType: 'schedule_rule',
        label: 'Optimal Release Windows & Schedule Audit',
        content: `بهترین زمان‌های انتشار:\n${latestAudit.optimalWindows
          .map((w) => `- ${w.day} ${w.timeRange} (${w.intensity}): ${w.reason}`)
          .join('\n')}\nپیشنهادهای تغییر زمان:\n${latestAudit.recommendations
          .map((r) => `- ${r.videoTitle}: ${r.currentSlot} -> ${r.recommendedSlot} (${r.reasoning})`)
          .join('\n')}`,
        sourceRef: `audit:${latestAudit.id}`,
        weight: 1.8,
      });
      this.connectSynapse(channelNeuronId, schedId, 'recommends', 0.82);
    }

    // 5. Algorithm Briefing Neurons
    const latestBriefing = briefings[0];
    if (latestBriefing) {
      latestBriefing.channelGapMapping.forEach((g, idx) => {
        const aid = this.upsertNeuron({
          channelId: channel.id,
          nodeType: 'algorithm_signal',
          label: `Algo: ${g.signalName}`,
          content: `سیگنال الگوریتم ${g.signalName} (وضعیت کانال: ${g.channelStatus}) | شواهد: ${g.observedEvidence} | راه‌حل: ${g.tacticalFix}`,
          sourceRef: `briefing:${latestBriefing.id}:gap:${idx}`,
          weight: 1.6,
        });
        this.connectSynapse(channelNeuronId, aid, 'algorithm_gap', 0.78);
      });
    }

    // 6. Growth Idea Blueprint Neurons
    for (const idea of ideas.slice(0, 15)) {
      const mainTitle = idea.titleVariants[0]?.title || `Idea #${idea.id}`;
      const iid = this.upsertNeuron({
        channelId: channel.id,
        nodeType: 'idea',
        label: `Blueprint: ${mainTitle}`,
        content: `ایده ویدیو (${idea.status} | اثر ${idea.impactScore}/10 | تلاش ${idea.effortScore}/10): تیترها: ${idea.titleVariants
          .map((t) => t.title)
          .join(' / ')} | تامبنیل: ${idea.thumbnailConcept} | استراتژی سابسکرایب: ${idea.subStrategy}`,
        sourceRef: `idea:${idea.id}`,
        weight: 1.4,
      });
      this.connectSynapse(channelNeuronId, iid, 'growth_blueprint', 0.72);
    }

    dbRepo.setSetting('lastMemorySyncAt', new Date().toISOString());
    return this.getStats();
  },

  addUserFact(label: string, content: string): MemoryNeuronRecord {
    const channel = dbRepo.ensureChannel('@primary-studio', 'YouTube Channel', 0);
    const id = this.upsertNeuron({
      channelId: channel.id,
      nodeType: 'chat_fact',
      label: label.trim() || 'Creator Preference / Fact',
      content: content.trim(),
      sourceRef: `fact:${Date.now()}`,
      weight: 2.0,
    });
    const db = getDb();
    const row = db.select().from(memoryNeurons).where(eq(memoryNeurons.id, id)).get()!;
    return {
      ...row,
      nodeType: row.nodeType as NeuronType,
      keywords: safeJson(row.keywordsJson, []),
    };
  },

  /**
   * 2-Hop Spreading Activation Retrieval across the Neural Memory Graph.
   * Fires matching neurons, propagates activation across weighted synapses,
   * and reinforces co-activated memory pathways (Hebbian learning).
   */
  activateSubgraph(query: string, topK = 14): MemoryNeuronRecord[] {
    const db = getDb();
    const allNeurons = db.select().from(memoryNeurons).all();
    if (allNeurons.length === 0) return [];

    const allSynapses = db.select().from(memorySynapses).all();
    const queryTokens = tokenize(query);
    const scores = new Map<number, number>();

    // Hop 0: Direct lexical + baseline salience activation
    for (const n of allNeurons) {
      const kws = safeJson<string[]>(n.keywordsJson, []);
      const hay = `${n.label} ${n.content}`.toLowerCase();
      let matchScore = 0;

      for (const qt of queryTokens) {
        if (kws.includes(qt)) matchScore += 2.2;
        else if (hay.includes(qt)) matchScore += 1.3;
      }

      // Always keep channel identity & top diagnostic lightly active as global context
      const baseSalience =
        n.nodeType === 'channel_identity'
          ? 2.8
          : n.nodeType === 'metric_trend'
          ? 1.6
          : n.nodeType === 'chat_fact'
          ? 1.2
          : 0.15;

      const total = (matchScore + baseSalience) * (0.7 + Math.min(n.activationWeight, 3) * 0.25);
      scores.set(n.id, total);
    }

    // Hop 1 & Hop 2: Spreading activation along weighted synapses
    for (let hop = 0; hop < 2; hop++) {
      const decay = hop === 0 ? 0.55 : 0.3;
      const delta = new Map<number, number>();
      for (const syn of allSynapses) {
        const sFrom = scores.get(syn.fromNeuronId) ?? 0;
        const sTo = scores.get(syn.toNeuronId) ?? 0;
        if (sFrom > 0.8) {
          delta.set(syn.toNeuronId, (delta.get(syn.toNeuronId) ?? 0) + sFrom * syn.weight * decay);
        }
        if (sTo > 0.8) {
          delta.set(syn.fromNeuronId, (delta.get(syn.fromNeuronId) ?? 0) + sTo * syn.weight * decay);
        }
      }
      for (const [id, add] of delta.entries()) {
        scores.set(id, (scores.get(id) ?? 0) + add);
      }
    }

    const ranked = allNeurons
      .map((n) => ({ neuron: n, score: scores.get(n.id) ?? 0 }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    // Hebbian reinforcement: boost accessCount & lastActivatedAt for fired neurons
    const now = new Date().toISOString();
    for (const item of ranked.slice(0, 6)) {
      db.update(memoryNeurons)
        .set({
          accessCount: item.neuron.accessCount + 1,
          activationWeight: Math.min(5, Number((item.neuron.activationWeight + 0.05).toFixed(2))),
          lastActivatedAt: now,
        })
        .where(eq(memoryNeurons.id, item.neuron.id))
        .run();
    }

    return ranked.map(({ neuron }) => ({
      ...neuron,
      nodeType: neuron.nodeType as NeuronType,
      keywords: safeJson(neuron.keywordsJson, []),
    }));
  },

  getStats(): NeuralMemoryStats {
    const db = getDb();
    const neurons = db
      .select()
      .from(memoryNeurons)
      .orderBy(desc(memoryNeurons.activationWeight), desc(memoryNeurons.accessCount))
      .all();
    const synapses = db.select().from(memorySynapses).all();

    const byType: Record<string, number> = {};
    for (const n of neurons) {
      byType[n.nodeType] = (byType[n.nodeType] || 0) + 1;
    }

    return {
      totalNeurons: neurons.length,
      totalSynapses: synapses.length,
      byType,
      topNeurons: neurons.slice(0, 28).map((n) => ({
        ...n,
        nodeType: n.nodeType as NeuronType,
        keywords: safeJson(n.keywordsJson, []),
      })),
      synapses: synapses.slice(0, 60).map((s) => ({
        id: s.id,
        fromNeuronId: s.fromNeuronId,
        toNeuronId: s.toNeuronId,
        relationType: s.relationType,
        weight: s.weight,
      })) as MemorySynapseRecord[],
      lastSyncedAt: dbRepo.getSetting('lastMemorySyncAt', '') || null,
    };
  },

  // Persistent Chat History
  getChatMessages(limit = 60): ChatMessageRecord[] {
    const db = getDb();
    const rows = db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.sessionId, 1))
      .orderBy(desc(chatMessages.id))
      .limit(limit)
      .all()
      .reverse();

    return rows.map((r) => ({
      id: r.id,
      sessionId: r.sessionId,
      role: r.role as 'user' | 'assistant',
      content: r.content,
      activatedNeuronIds: safeJson(r.activatedNeuronIdsJson, []),
      modelUsed: r.modelUsed,
      createdAt: r.createdAt,
    }));
  },

  saveChatMessage(input: {
    role: 'user' | 'assistant';
    content: string;
    activatedNeuronIds?: number[];
    modelUsed?: string;
  }): ChatMessageRecord {
    const db = getDb();
    const row = db
      .insert(chatMessages)
      .values({
        sessionId: 1,
        role: input.role,
        content: input.content,
        activatedNeuronIdsJson: JSON.stringify(input.activatedNeuronIds || []),
        modelUsed: input.modelUsed || null,
        createdAt: new Date().toISOString(),
      })
      .returning()
      .get();

    return {
      id: row.id,
      sessionId: row.sessionId,
      role: row.role as 'user' | 'assistant',
      content: row.content,
      activatedNeuronIds: input.activatedNeuronIds || [],
      modelUsed: row.modelUsed,
      createdAt: row.createdAt,
    };
  },

  clearChat(): void {
    const db = getDb();
    db.delete(chatMessages).where(eq(chatMessages.sessionId, 1)).run();
  },
};
