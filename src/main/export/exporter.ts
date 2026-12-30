import { BrowserWindow, dialog } from 'electron';
import fs from 'node:fs';
import type {
  AiReportRecord,
  AlgorithmBriefingRecord,
  CaptureRunRecord,
  ChannelRecord,
  GrowthIdeaRecord,
  ScheduleAuditRecord,
  VideoRecord,
} from '@shared/types';

export interface FullReportBundle {
  channel: ChannelRecord | null;
  latestRun: CaptureRunRecord | null;
  latestReport: AiReportRecord | null;
  latestAudit: ScheduleAuditRecord | null;
  latestBriefing: AlgorithmBriefingRecord | null;
  ideas: GrowthIdeaRecord[];
  scheduledVideos: VideoRecord[];
}

function esc(str: string | null | undefined): string {
  return (str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function mdToHtml(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) {
      out.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      out.push('</ol>');
      inOl = false;
    }
  };

  const inline = (t: string) =>
    esc(t)
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      closeLists();
      continue;
    }
    if (line.startsWith('### ')) {
      closeLists();
      out.push(`<h4>${inline(line.slice(4))}</h4>`);
    } else if (line.startsWith('## ')) {
      closeLists();
      out.push(`<h3>${inline(line.slice(3))}</h3>`);
    } else if (line.startsWith('# ')) {
      closeLists();
      out.push(`<h2>${inline(line.slice(2))}</h2>`);
    } else if (/^[-*•]\s+/.test(line)) {
      if (inOl) {
        out.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        out.push('<ul>');
        inUl = true;
      }
      out.push(`<li>${inline(line.replace(/^[-*•]\s+/, ''))}</li>`);
    } else if (/^\d+[.)]\s+/.test(line)) {
      if (inUl) {
        out.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        out.push('<ol>');
        inOl = true;
      }
      out.push(`<li>${inline(line.replace(/^\d+[.)]\s+/, ''))}</li>`);
    } else {
      closeLists();
      out.push(`<p>${inline(line)}</p>`);
    }
  }
  closeLists();
  return out.join('\n');
}

function formatDurationSec(sec?: number | null): string {
  if (!sec || !Number.isFinite(sec)) return '—';
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function buildFullMarkdown(bundle: FullReportBundle): string {
  const ch = bundle.channel;
  const m = bundle.latestRun?.extractedMetrics || {};
  const parts: string[] = [];

  parts.push(`# گزارش جامع هوش مصنوعی کانال یوتیوب — ${ch?.title || 'TubePulse AI'}`);
  parts.push(
    `**شناسه کانال:** ${ch?.ytChannelHandle || '—'} | **تاریخ گزارش:** ${new Date().toLocaleString()}`
  );
  parts.push('');
  parts.push('## ۱. شاخص‌های کلیدی عملکرد (KPIs)');
  parts.push(`- **سابسکرایبرها:** ${ch?.subscriberCount ?? m.subscriberCount ?? '—'}`);
  parts.push(`- **بازدید ۲۸ روز اخیر:** ${m.views28d ?? '—'}`);
  parts.push(`- **واچ‌تایم (ساعت):** ${m.watchTimeHours28d ?? '—'}`);
  parts.push(`- **میانگین نرخ کلیک (CTR):** ${m.avgCtrPct ? `${m.avgCtrPct}%` : '—'}`);
  parts.push(`- **میانگین زمان تماشا (AVD):** ${formatDurationSec(m.avgViewDurationSec)}`);
  parts.push(`- **ویدیوهای زمان‌بندی‌شده:** ${bundle.scheduledVideos.length}`);

  if (bundle.latestReport) {
    const r = bundle.latestReport;
    parts.push('\n---\n');
    parts.push(`## ۲. عارضه‌یابی عمیق کانال (امتیاز سلامت: ${r.healthScore}/100)`);
    parts.push(
      `- بسته‌بندی و CTR: **${r.scoresBreakdown.packagingCtr}/100** | حفظ مخاطب: **${r.scoresBreakdown.retentionPacing}/100** | استمرار انتشار: **${r.scoresBreakdown.uploadConsistency}/100** | کشف‌پذیری: **${r.scoresBreakdown.discoveryBrowseSearch}/100** | تبدیل به سابسکرایبر: **${r.scoresBreakdown.subscriberConversion}/100**`
    );
    parts.push('\n### تشخیص مدیریتی\n' + r.summaryMd);
    parts.push(
      '\n### نقاط قوت\n' +
        r.strengths.map((s) => `- **${s.title}**: ${s.evidence}`).join('\n')
    );
    parts.push(
      '\n### نقاط ضعف و گلوگاه‌ها\n' +
        r.weaknesses.map((w) => `- **${w.title}**: ${w.evidence}`).join('\n')
    );
    parts.push(
      '\n### برنامه اقدام ۳۰ روزه\n' +
        r.actionPlan
          .map(
            (t) =>
              `- [${t.completed ? 'x' : ' '}] **${t.title}** (${t.phase}) — ${t.description} *(اثر: ${t.expectedImpact})*`
          )
          .join('\n')
    );
  }

  if (bundle.latestAudit) {
    const a = bundle.latestAudit;
    parts.push('\n---\n');
    parts.push('## ۳. ممیزی زمان‌بندی انتشار (Schedule Audit)');
    parts.push(
      '### بهترین پنجره‌های زمانی\n' +
        a.optimalWindows.map((w) => `- **${w.day} (${w.timeRange})**: ${w.reason}`).join('\n')
    );
    parts.push(
      '\n### تداخل‌های شناسایی‌شده\n' +
        a.detectedIssues
          .map((i) => `- **${i.videoTitle}** (${i.scheduledAt}): ${i.issue}`)
          .join('\n')
    );
    parts.push(
      '\n### پیشنهادهای تغییر زمان\n' +
        a.recommendations
          .map(
            (rec) =>
              `- **${rec.videoTitle}**: ${rec.currentSlot} ← **${rec.recommendedSlot}** — ${rec.reasoning}`
          )
          .join('\n')
    );
  }

  if (bundle.latestBriefing) {
    const b = bundle.latestBriefing;
    parts.push('\n---\n');
    parts.push(`## ۴. رادار الگوریتم ۲۰۲۶/۲۰۲۷ — ${b.title}`);
    parts.push(
      '### سیگنال‌های کلیدی\n' +
        b.keySignals
          .map((s) => `- **${s.signalName}** (${s.weight}): ${s.explanation} | معیار: ${s.benchmark}`)
          .join('\n')
    );
    parts.push(
      '\n### شکاف‌های کانال\n' +
        b.channelGapMapping
          .map(
            (g) =>
              `- **${g.signalName}** [${g.channelStatus}]: ${g.observedEvidence} → **راه‌حل:** ${g.tacticalFix}`
          )
          .join('\n')
    );
  }

  if (bundle.ideas.length > 0) {
    parts.push('\n---\n');
    parts.push(`## ۵. بلوپرینت‌های ویدیویی رشد (${bundle.ideas.length} ایده)`);
    bundle.ideas.forEach((idea, idx) => {
      parts.push(
        `\n### بلوپرینت #${idx + 1} (اثرگذاری ${idea.impactScore}/10 • تلاش ${idea.effortScore}/10 • وضعیت: ${idea.status})`
      );
      parts.push(
        idea.titleVariants
          .map((tv, i) => `  ${i + 1}. **${tv.title}** (${tv.estimatedCtrBoost}) — ${tv.curiosityGap}`)
          .join('\n')
      );
      parts.push(`- **کانسپت تامبنیل:** ${idea.thumbnailConcept}`);
      parts.push(`- **قلاب ۳۰ ثانیه اول:** ${idea.hookScript}`);
      parts.push(`- **استراتژی جذب سابسکرایبر:** ${idea.subStrategy}`);
    });
  }

  return parts.join('\n');
}

function buildFullPdfHtml(bundle: FullReportBundle): string {
  const ch = bundle.channel;
  const m = bundle.latestRun?.extractedMetrics || {};
  const r = bundle.latestReport;
  const a = bundle.latestAudit;
  const b = bundle.latestBriefing;

  const axisRows = r
    ? [
        { label: 'بسته‌بندی و CTR', val: r.scoresBreakdown.packagingCtr, color: '#FF2E54' },
        { label: 'حفظ مخاطب و ریتم', val: r.scoresBreakdown.retentionPacing, color: '#6366F1' },
        { label: 'استمرار انتشار', val: r.scoresBreakdown.uploadConsistency, color: '#10B981' },
        { label: 'کشف‌پذیری (Browse/Search)', val: r.scoresBreakdown.discoveryBrowseSearch, color: '#F59E0B' },
        { label: 'تبدیل به سابسکرایبر', val: r.scoresBreakdown.subscriberConversion, color: '#06B6D4' },
      ]
    : [];

  const screenshotCards = (bundle.latestRun?.screenshots || [])
    .filter((s) => s.filePath && fs.existsSync(s.filePath))
    .slice(0, 6)
    .map((s) => {
      const b64 = fs.readFileSync(s.filePath).toString('base64');
      return `
        <div class="shot-card">
          <img src="data:image/png;base64,${b64}" />
          <div class="shot-cap">${esc(s.pageType)}</div>
        </div>
      `;
    })
    .join('');

  return `<!doctype html>
<html dir="rtl" lang="fa">
<head>
  <meta charset="UTF-8" />
  <title>TubePulse AI — Full Intelligence Dossier</title>
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&family=Vazirmatn:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4; margin: 14mm 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Vazirmatn', 'Segoe UI', Tahoma, sans-serif;
      background: #f8fafc;
      color: #0f172a;
      margin: 0;
      padding: 0;
      font-size: 11.5px;
      line-height: 1.75;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .hero {
      background: linear-gradient(135deg, #0b0b12 0%, #171726 60%, #1e1422 100%);
      color: #ffffff;
      border-radius: 16px;
      padding: 22px 24px;
      margin-bottom: 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border: 1px solid #27273a;
    }
    .hero-brand { font-size: 11px; letter-spacing: 0.08em; color: #ff2e54; font-weight: 800; }
    .hero-title { font-size: 20px; font-weight: 800; margin: 4px 0; }
    .hero-sub { font-size: 11px; color: #94a3b8; font-family: 'JetBrains Mono', monospace; direction: ltr; display: inline-block; }
    .score-ring {
      background: rgba(16, 185, 129, 0.14);
      border: 2px solid #10b981;
      border-radius: 14px;
      padding: 10px 18px;
      text-align: center;
      min-width: 105px;
    }
    .score-num { font-family: 'JetBrains Mono', monospace; font-size: 26px; font-weight: 800; color: #34d399; line-height: 1.1; }
    .score-lbl { font-size: 10px; color: #cbd5e1; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
    .kpi {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 12px 14px;
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04);
    }
    .kpi-label { font-size: 10px; color: #64748b; font-weight: 600; }
    .kpi-val { font-family: 'JetBrains Mono', monospace; font-size: 18px; font-weight: 700; color: #0f172a; margin-top: 3px; direction: ltr; text-align: right; }
    .section {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 16px 18px;
      margin-bottom: 14px;
      box-shadow: 0 2px 10px rgba(15, 23, 42, 0.03);
    }
    .sec-title {
      font-size: 14px;
      font-weight: 800;
      color: #0f172a;
      margin: 0 0 12px 0;
      padding-bottom: 8px;
      border-bottom: 2px solid #f1f5f9;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .dot { width: 8px; height: 8px; border-radius: 99px; display: inline-block; }
    .dot-crimson { background: #ff2e54; }
    .dot-indigo { background: #6366f1; }
    .dot-emerald { background: #10b981; }
    .dot-amber { background: #f59e0b; }
    .bars { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-bottom: 14px; }
    .bar-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 8px 10px; }
    .bar-head { display: flex; justify-content: space-between; font-size: 10px; font-weight: 700; margin-bottom: 5px; }
    .bar-track { height: 6px; background: #e2e8f0; border-radius: 99px; overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 99px; }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 10px; }
    .card {
      border-radius: 10px;
      padding: 10px 12px;
      margin-bottom: 8px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .card-green { background: #ecfdf5; border: 1px solid #a7f3d0; }
    .card-red { background: #fff1f2; border: 1px solid #fecdd3; }
    .card-indigo { background: #eef2ff; border: 1px solid #c7d2fe; }
    .card-slate { background: #f8fafc; border: 1px solid #e2e8f0; }
    .card-title { font-weight: 700; font-size: 11.5px; color: #0f172a; margin-bottom: 3px; }
    .card-body { font-size: 10.8px; color: #334155; }
    .badge {
      display: inline-block;
      font-size: 9.5px;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 99px;
      background: #e2e8f0;
      color: #334155;
    }
    .badge-red { background: #ffe4e6; color: #be123c; }
    .badge-green { background: #d1fae5; color: #047857; }
    .badge-indigo { background: #e0e7ff; color: #4338ca; }
    .badge-amber { background: #fef3c7; color: #b45309; }
    .md-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; }
    .md-box h2, .md-box h3, .md-box h4 { margin: 8px 0 4px; color: #4f46e5; }
    .md-box p { margin: 4px 0; }
    .md-box ul, .md-box ol { margin: 4px 0; padding-right: 18px; }
    .md-box code { background: #e2e8f0; padding: 1px 4px; border-radius: 4px; font-family: 'JetBrains Mono', monospace; font-size: 10px; direction: ltr; }
    .shots-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .shot-card { border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; break-inside: avoid; }
    .shot-card img { width: 100%; height: 95px; object-fit: cover; display: block; }
    .shot-cap { padding: 4px 6px; font-size: 9.5px; font-family: 'JetBrains Mono', monospace; background: #f8fafc; color: #475569; text-align: center; }
    .footer { text-align: center; font-size: 10px; color: #64748b; margin-top: 14px; padding-top: 8px; border-top: 1px solid #e2e8f0; }
  </style>
</head>
<body>
  <div class="hero">
    <div>
      <div class="hero-brand">TUBEPULSE AI • EXECUTIVE CHANNEL INTELLIGENCE DOSSIER</div>
      <div class="hero-title">${esc(ch?.title || 'YouTube Channel Report')}</div>
      <div class="hero-sub">${esc(ch?.ytChannelHandle || '')} • Generated ${esc(new Date().toLocaleString())}</div>
    </div>
    <div class="score-ring">
      <div class="score-num">${r ? r.healthScore : '—'}<span style="font-size:12px;color:#94a3b8">/100</span></div>
      <div class="score-lbl">امتیاز سلامت کانال</div>
    </div>
  </div>

  <div class="kpi-grid">
    <div class="kpi"><div class="kpi-label">سابسکرایبرها</div><div class="kpi-val">${esc(String(ch?.subscriberCount ?? m.subscriberCount ?? '—'))}</div></div>
    <div class="kpi"><div class="kpi-label">بازدید ۲۸ روزه</div><div class="kpi-val">${esc(String(m.views28d ?? '—'))}</div></div>
    <div class="kpi"><div class="kpi-label">میانگین CTR</div><div class="kpi-val">${m.avgCtrPct ? `${m.avgCtrPct}%` : '—'}</div></div>
    <div class="kpi"><div class="kpi-label">میانگین زمان تماشا</div><div class="kpi-val">${formatDurationSec(m.avgViewDurationSec)}</div></div>
  </div>

  ${
    r
      ? `
  <div class="section">
    <div class="sec-title"><span class="dot dot-crimson"></span> ۱. عارضه‌یابی عمیق کانال و برنامه اقدام ۳۰ روزه</div>
    <div class="bars">
      ${axisRows
        .map(
          (ax) => `
        <div class="bar-box">
          <div class="bar-head"><span>${ax.label}</span><span style="font-family:'JetBrains Mono',monospace">${ax.val}</span></div>
          <div class="bar-track"><div class="bar-fill" style="width:${ax.val}%;background:${ax.color}"></div></div>
        </div>`
        )
        .join('')}
    </div>
    <div class="md-box">${mdToHtml(r.summaryMd)}</div>
    <div class="two-col">
      <div>
        <div style="font-weight:800;color:#047857;margin-bottom:6px;">نقاط قوت و الگوهای برنده</div>
        ${r.strengths
          .map(
            (s) =>
              `<div class="card card-green"><div class="card-title">${esc(s.title)}</div><div class="card-body">${esc(s.evidence)}</div></div>`
          )
          .join('')}
      </div>
      <div>
        <div style="font-weight:800;color:#be123c;margin-bottom:6px;">نقاط ضعف و نشتی‌های رشد</div>
        ${r.weaknesses
          .map(
            (w) =>
              `<div class="card card-red"><div class="card-title">${esc(w.title)}</div><div class="card-body">${esc(w.evidence)}</div></div>`
          )
          .join('')}
      </div>
    </div>
    <div style="font-weight:800;color:#4338ca;margin:12px 0 6px;">برنامه اقدام اولویت‌بندی‌شده ۳۰ روزه</div>
    ${r.actionPlan
      .map(
        (t) => `
      <div class="card card-slate">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;">
          <span class="card-title">${t.completed ? '☑' : '☐'} ${esc(t.title)}</span>
          <span class="badge badge-indigo">${esc(t.phase)}</span>
        </div>
        <div class="card-body">${esc(t.description)} <strong style="color:#4f46e5">(${esc(t.expectedImpact)})</strong></div>
      </div>`
      )
      .join('')}
  </div>`
      : ''
  }

  ${
    a
      ? `
  <div class="section">
    <div class="sec-title"><span class="dot dot-emerald"></span> ۲. ممیزی زمان‌بندی انتشار (New York ET & Tehran)</div>
    <div class="two-col">
      ${a.optimalWindows
        .map(
          (w) => `
        <div class="card card-green">
          <div style="display:flex;justify-content:space-between;"><span class="card-title">${esc(w.day)}</span><span class="badge badge-green">${esc(w.timeRange)}</span></div>
          <div class="card-body">${esc(w.reason)}</div>
        </div>`
        )
        .join('')}
    </div>
    ${
      a.detectedIssues.length > 0
        ? `<div style="font-weight:800;color:#be123c;margin:10px 0 6px;">تداخل‌های زمان‌بندی</div>` +
          a.detectedIssues
            .map(
              (i) =>
                `<div class="card card-red"><div class="card-title">${esc(i.videoTitle)} <span class="badge badge-red">${esc(i.scheduledAt)}</span></div><div class="card-body">${esc(i.issue)}</div></div>`
            )
            .join('')
        : ''
    }
    ${
      a.recommendations.length > 0
        ? `<div style="font-weight:800;color:#4338ca;margin:10px 0 6px;">پیشنهادهای دقیق تغییر زمان انتشار</div>` +
          a.recommendations
            .map(
              (rec) =>
                `<div class="card card-indigo"><div class="card-title">${esc(rec.videoTitle)}</div><div class="card-body"><strong>فعلی:</strong> ${esc(rec.currentSlot)} ← <strong style="color:#047857">پیشنهادی: ${esc(rec.recommendedSlot)}</strong><br/>${esc(rec.reasoning)}</div></div>`
            )
            .join('')
        : ''
    }
  </div>`
      : ''
  }

  ${
    b
      ? `
  <div class="section">
    <div class="sec-title"><span class="dot dot-indigo"></span> ۳. رادار الگوریتم ۲۰۲۶/۲۰۲۷ — ${esc(b.title)}</div>
    <div class="two-col">
      ${b.keySignals
        .map(
          (s) => `
        <div class="card card-slate">
          <div style="display:flex;justify-content:space-between;"><span class="card-title">${esc(s.signalName)}</span><span class="badge badge-indigo">${esc(s.weight)}</span></div>
          <div class="card-body">${esc(s.explanation)}<br/><strong style="color:#047857">معیار:</strong> ${esc(s.benchmark)}</div>
        </div>`
        )
        .join('')}
    </div>
    <div style="font-weight:800;color:#0f172a;margin:10px 0 6px;">انطباق با شکاف‌های کانال شما</div>
    ${b.channelGapMapping
      .map(
        (g) => `
      <div class="card ${g.channelStatus === 'critical_gap' ? 'card-red' : g.channelStatus === 'strong' ? 'card-green' : 'card-slate'}">
        <div style="display:flex;justify-content:space-between;"><span class="card-title">${esc(g.signalName)}</span><span class="badge">${esc(g.channelStatus)}</span></div>
        <div class="card-body"><strong>شواهد:</strong> ${esc(g.observedEvidence)}<br/><strong>راه‌حل تاکتیکی:</strong> ${esc(g.tacticalFix)}</div>
      </div>`
      )
      .join('')}
  </div>`
      : ''
  }

  ${
    bundle.ideas.length > 0
      ? `
  <div class="section">
    <div class="sec-title"><span class="dot dot-amber"></span> ۴. بلوپرینت‌های ویدیویی رشد (${bundle.ideas.length} ایده)</div>
    ${bundle.ideas
      .map(
        (idea, idx) => `
      <div class="card card-slate" style="padding:12px 14px;margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
          <span class="card-title">بلوپرینت #${idx + 1}</span>
          <div><span class="badge badge-green">اثر ${idea.impactScore}/10</span> <span class="badge badge-amber">تلاش ${idea.effortScore}/10</span></div>
        </div>
        <div style="margin-bottom:6px;">
          ${idea.titleVariants
            .map(
              (tv, i) =>
                `<div style="font-size:11px;margin-bottom:2px;"><strong>${i + 1}. ${esc(tv.title)}</strong> <span class="badge badge-green">${esc(tv.estimatedCtrBoost)}</span> — ${esc(tv.curiosityGap)}</div>`
            )
            .join('')}
        </div>
        <div class="card-body"><strong>تامبنیل:</strong> ${esc(idea.thumbnailConcept)}</div>
        <div class="card-body"><strong>قلاب ۳۰ ثانیه اول:</strong> ${esc(idea.hookScript)}</div>
        <div class="card-body"><strong>جذب سابسکرایبر:</strong> ${esc(idea.subStrategy)}</div>
      </div>`
      )
      .join('')}
  </div>`
      : ''
  }

  ${
    screenshotCards
      ? `
  <div class="section">
    <div class="sec-title"><span class="dot dot-crimson"></span> ۵. پیوست اسکرین‌شات‌های اسکن استودیو</div>
    <div class="shots-grid">${screenshotCards}</div>
  </div>`
      : ''
  }

  <div class="footer">Generated by TubePulse AI Desktop Intelligence • Local SQLite + Antigravity Vision Engine</div>
</body>
</html>`;
}

export const exporter = {
  async exportMarkdown(
    mainWindow: BrowserWindow,
    defaultFileName: string,
    markdownContent: string
  ): Promise<{ saved: boolean; filePath?: string }> {
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Markdown Report',
      defaultPath: defaultFileName.endsWith('.md') ? defaultFileName : `${defaultFileName}.md`,
      filters: [{ name: 'Markdown Files', extensions: ['md'] }],
    });

    if (result.canceled || !result.filePath) {
      return { saved: false };
    }

    fs.writeFileSync(result.filePath, markdownContent, 'utf-8');
    return { saved: true, filePath: result.filePath };
  },

  async exportPdf(
    mainWindow: BrowserWindow,
    defaultFileName: string,
    title: string,
    markdownContent: string,
    isRtl = true
  ): Promise<{ saved: boolean; filePath?: string }> {
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export PDF Report',
      defaultPath: defaultFileName.endsWith('.pdf') ? defaultFileName : `${defaultFileName}.pdf`,
      filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
    });

    if (result.canceled || !result.filePath) {
      return { saved: false };
    }

    const html = `<!doctype html>
<html dir="${isRtl ? 'rtl' : 'ltr'}" lang="${isRtl ? 'fa' : 'en'}">
<head>
  <meta charset="UTF-8" />
  <title>${esc(title)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;600;700;800&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4; margin: 16mm 14mm; }
    body { font-family: 'Vazirmatn', 'Segoe UI', Tahoma, sans-serif; background: #ffffff; color: #0f172a; line-height: 1.85; font-size: 12px; }
    h1 { color: #ff2e54; border-bottom: 2px solid #f1f5f9; padding-bottom: 10px; font-size: 20px; }
    h2 { color: #4f46e5; margin-top: 20px; font-size: 15px; }
    h3 { color: #059669; margin-top: 14px; font-size: 13px; }
    li { margin-bottom: 5px; }
    .footer { margin-top: 28px; font-size: 10px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 10px; }
  </style>
</head>
<body>
  <h1>TubePulse AI — ${esc(title)}</h1>
  <div>${mdToHtml(markdownContent)}</div>
  <div class="footer">Generated by TubePulse AI • ${new Date().toLocaleString()}</div>
</body>
</html>`;

    return this.renderHtmlToPdf(html, result.filePath);
  },

  async exportFullReport(
    mainWindow: BrowserWindow,
    format: 'md' | 'pdf',
    bundle: FullReportBundle
  ): Promise<{ saved: boolean; filePath?: string }> {
    const slug = (bundle.channel?.title || 'tubepulse')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const dateTag = new Date().toISOString().slice(0, 10);

    if (format === 'md') {
      const md = buildFullMarkdown(bundle);
      return this.exportMarkdown(mainWindow, `${slug}-full-report-${dateTag}.md`, md);
    }

    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Full Executive PDF Dossier',
      defaultPath: `${slug}-full-report-${dateTag}.pdf`,
      filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
    });

    if (result.canceled || !result.filePath) {
      return { saved: false };
    }

    const html = buildFullPdfHtml(bundle);
    return this.renderHtmlToPdf(html, result.filePath);
  },

  async renderHtmlToPdf(
    html: string,
    filePath: string
  ): Promise<{ saved: boolean; filePath?: string }> {
    const pdfWindow = new BrowserWindow({
      show: false,
      width: 1024,
      height: 1400,
      webPreferences: { sandbox: true },
    });

    try {
      await pdfWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
      // Give webfont a moment to settle if online
      await new Promise((r) => setTimeout(r, 600));
      const pdfBuffer = await pdfWindow.webContents.printToPDF({
        printBackground: true,
        pageSize: 'A4',
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
      });
      fs.writeFileSync(filePath, pdfBuffer);
      return { saved: true, filePath };
    } finally {
      pdfWindow.destroy();
    }
  },
};
