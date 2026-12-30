import type { CapturedScreenshotRecord, VideoRecord } from '@shared/types';

function languageDirective(lang: 'fa' | 'en'): string {
  if (lang === 'fa') {
    return `زبان خروجی الزامی: تمام متن‌ها، تحلیل‌ها، عناوین، توضیحات، پیشنهادهای زمان‌بندی، برنامه اقدام ۳۰ روزه و ایده‌های ویدیویی باید به زبان فارسی روان، حرفه‌ای و دقیق (Persian / Farsi) نوشته شوند. کلیدهای JSON باید دقیقاً مطابق اسکیمای انگلیسی باقی بمانند، اما تمام مقادیر متنی (values) باید فارسی باشند.`;
  }
  return `Output language: Write all analysis, summaries, recommendations, action plans, and video ideas in clear, executive English.`;
}

function buildCaptureContextBlock(
  screenshots: CapturedScreenshotRecord[],
  videos: VideoRecord[]
): string {
  const shotLines = screenshots.map(
    (s, idx) =>
      `[Screenshot ${idx + 1}] Type: ${s.pageType}\nFile: ${s.filePath}\nURL: ${s.pageUrl}\nDOM Excerpt:\n${s.domTextExcerpt.slice(0, 1800)}`
  );

  const videoLines = videos.slice(0, 25).map(
    (v) =>
      `- [${v.visibility.toUpperCase()}] ${v.isShort ? '(Short)' : '(Long)'} "${v.title}" | Date: ${v.publishedOrScheduledAt || 'N/A'} | Views: ${v.views} | CTR: ${v.ctrPct ?? 'N/A'}% | AVD: ${v.avgViewDurationSec ?? 'N/A'}s`
  );

  return `
=== CAPTURED YOUTUBE STUDIO SCREENSHOTS & DOM DATA ===
${shotLines.join('\n\n')}

=== EXTRACTED CHANNEL VIDEOS & SCHEDULED QUEUE ===
${videoLines.length > 0 ? videoLines.join('\n') : 'No videos extracted yet; inspect the screenshots visually.'}
`.trim();
}

export function buildDiagnosticPrompt(
  screenshots: CapturedScreenshotRecord[],
  videos: VideoRecord[],
  lang: 'fa' | 'en'
): string {
  return `You are TubePulse AI, a Principal YouTube Growth Strategist and Analytics Auditor (2026/2027).
Inspect EVERY provided YouTube Studio screenshot visually (charts, CTR%, retention curves, impressions, views, returning vs. new viewers, upload cadence) AND cross-reference the extracted DOM text below.

${languageDirective(lang)}

Return ONLY valid JSON matching the required schema:
- healthScore (0-100)
- scoresBreakdown: packagingCtr, retentionPacing, uploadConsistency, discoveryBrowseSearch, subscriberConversion (each 0-100)
- summaryMd: Honest, data-backed executive diagnosis in Markdown
- strengths: 3-5 winning patterns citing specific videos/numbers visible in the screenshots
- weaknesses: 3-5 concrete leaks/bottlenecks spotted in the charts/metrics
- actionPlan: 6-9 prioritized tasks grouped across "quick_wins", "structural_fixes", and "long_term_bets" (each with unique id like "t1", "t2", completed: false)

${buildCaptureContextBlock(screenshots, videos)}`;
}

export function buildScheduleAuditPrompt(
  screenshots: CapturedScreenshotRecord[],
  videos: VideoRecord[],
  timezone: string,
  lang: 'fa' | 'en'
): string {
  return `You are TubePulse AI's Release Timing & Schedule Auditor.
Carefully inspect the "When your viewers are on YouTube" purple audience heatmap screenshot AND the Content → Videos / Shorts scheduled queue screenshots.
Primary timezone: ${timezone} (default: America/New_York / Eastern Time).
IMPORTANT TIMEZONE FORMATTING RULE: Always present every time slot, optimal window, and recommended publish time in ${timezone} (New York / ET) FIRST, and immediately show the converted Tehran time (Asia/Tehran) inside parentheses — for example: "سه‌شنبه 11:00–13:00 ET (19:30–21:30 به وقت تهران)".

${languageDirective(lang)}

Return ONLY valid JSON matching the required schema:
- optimalWindows: 4-6 best weekly upload windows derived from the purple heatmap (day, timeRange in ${timezone} with Tehran time in parentheses, intensity: peak|high|medium, reason)
- detectedIssues: conflicts in currently scheduled or recent uploads (off-peak slots, uneven gaps, Short/Long cannibalization, low-activity days)
- recommendations: concrete rescheduling moves with exact day/time in ${timezone} (plus converted Tehran time in parentheses) and clear reasoning

${buildCaptureContextBlock(screenshots, videos)}`;
}

export function buildAlgorithmBriefingPrompt(
  screenshots: CapturedScreenshotRecord[],
  videos: VideoRecord[],
  lang: 'fa' | 'en'
): string {
  return `You are TubePulse AI's 2026/2027 YouTube Algorithm Intelligence Analyst.
Synthesize the highest-leverage 2026/2027 YouTube recommendation signals (viewer satisfaction surveys & session extension, returning vs. new viewer velocity, Browse/Home vs. Suggested vs. Search dynamics, Shorts-to-Long-form bridge conversion, packaging CTR vs. AVD equilibrium) and map EACH signal directly to gaps visible in this channel's latest Studio screenshots.

${languageDirective(lang)}

Return ONLY valid JSON matching the required schema:
- title: Dated briefing headline
- keySignals: 5-6 core 2026/2027 algorithm signals with weight (critical|high|emerging), explanation, and benchmark
- channelGapMapping: 5-6 direct mappings showing channelStatus (strong|needs_work|critical_gap), observedEvidence from screenshots, and tacticalFix

${buildCaptureContextBlock(screenshots, videos)}`;
}

export function buildGrowthIdeasPrompt(
  screenshots: CapturedScreenshotRecord[],
  videos: VideoRecord[],
  lang: 'fa' | 'en'
): string {
  return `You are TubePulse AI's Viral Packaging & Subscriber Growth Architect.
Based on this channel's top outlier videos, audience signals, and 2026/2027 YouTube trends, generate 5 high-growth, production-ready Video Blueprints.

${languageDirective(lang)}

Return ONLY valid JSON matching the required schema under "ideas":
For each of the 5 blueprints provide:
- titleVariants: exactly 3 high-CTR title options, each with curiosityGap explanation and estimatedCtrBoost (e.g. "+1.8% تا +2.5%")
- thumbnailConcept: concrete visual composition, focal point, color contrast, and text-less or 2-3 word visual hook
- hookScript: word-for-word first 30-second spoken hook script structure
- subStrategy: specific subscriber conversion mechanism explaining why a new viewer will subscribe
- impactScore (1-10) and effortScore (1-10)

${buildCaptureContextBlock(screenshots, videos)}`;
}

export function buildQuickAskPrompt(
  screenshot: CapturedScreenshotRecord,
  question: string,
  lang: 'fa' | 'en'
): string {
  return `You are TubePulse AI. Analyze the attached YouTube Studio screenshot (${screenshot.filePath}, page: ${screenshot.pageType}) and answer the creator's question directly, citing visible charts and numbers.

${languageDirective(lang)}

Creator Question: ${question}

Visible DOM Context:
${screenshot.domTextExcerpt.slice(0, 3500)}`;
}
