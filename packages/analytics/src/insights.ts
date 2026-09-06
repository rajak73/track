import { round } from "@growthos/shared";
import { computeSignals, labelFormat, type DecisionRow, type PerfRow } from "./recommendation";

export interface InsightDraft {
  kind: "FORMAT" | "HOOK" | "LANGUAGE" | "TIMING" | "TREND" | "COHORT";
  title: string;
  explanation: string;
  dataPoints: Record<string, unknown>;
  confidence: number;
  sampleSize: number;
}

/** Derives human-readable, data-backed insights for a brand from its performance rows. */
export function deriveBrandInsights(perf: PerfRow[], decisions: DecisionRow[]): InsightDraft[] {
  const s = computeSignals(perf, decisions);
  const out: InsightDraft[] = [];
  if (perf.length < 3) {
    out.push({
      kind: "COHORT",
      title: "Using industry benchmarks",
      explanation: `Only ${perf.length} published post(s) with performance data. Recommendations use cohort priors until at least 3 posts are tracked.`,
      dataPoints: { published: perf.length },
      confidence: 0.4,
      sampleSize: perf.length,
    });
    return out;
  }
  const formats = Object.entries(s.formatLeadIndex)
    .filter(([, v]) => v.sample >= 2)
    .sort((a, b) => b[1].leadsPerPost - a[1].leadsPerPost);
  const [best, ...rest] = formats;
  if (best && s.overallLeadsPerPost > 0) {
    const ratio = best[1].leadsPerPost / s.overallLeadsPerPost;
    out.push({
      kind: "FORMAT",
      title: `${labelFormat(best[0])} drives the most leads`,
      explanation: `${labelFormat(best[0])} posts are associated with ${round(ratio, 1)}x your average leads per post across ${best[1].sample} posts.`,
      dataPoints: {
        format: best[0],
        leadsPerPost: round(best[1].leadsPerPost, 2),
        ratio: round(ratio, 2),
      },
      confidence: Math.min(0.9, 0.5 + best[1].sample * 0.08),
      sampleSize: best[1].sample,
    });
    const worst = rest.at(-1);
    if (worst && worst[1].leadsPerPost < s.overallLeadsPerPost * 0.6)
      out.push({
        kind: "FORMAT",
        title: `${labelFormat(worst[0])} gets views but few leads`,
        explanation: `${labelFormat(worst[0])} averaged ${round(worst[1].leadsPerPost, 2)} leads/post vs ${round(s.overallLeadsPerPost, 2)} overall. Consider stronger CTAs or reserving it for awareness.`,
        dataPoints: { format: worst[0] },
        confidence: 0.6,
        sampleSize: worst[1].sample,
      });
  }
  const langs = Object.entries(s.languageLeadIndex)
    .filter(([, v]) => v.sample >= 2)
    .sort((a, b) => b[1].leadsPerPost - a[1].leadsPerPost);
  if (langs.length >= 2 && langs[0]![1].leadsPerPost > langs[1]![1].leadsPerPost * 1.2) {
    out.push({
      kind: "LANGUAGE",
      title: `${langs[0]![0]} outperforms ${langs[1]![0]}`,
      explanation: `${langs[0]![0]} posts averaged ${round(langs[0]![1].leadsPerPost, 2)} leads vs ${round(langs[1]![1].leadsPerPost, 2)} for ${langs[1]![0]}. Localize more approved ideas into ${langs[0]![0]}.`,
      dataPoints: { languages: Object.fromEntries(langs) },
      confidence: 0.65,
      sampleSize: langs[0]![1].sample + langs[1]![1].sample,
    });
  }
  const hours = s.bestHours.filter((h) => h.sample >= 2);
  if (hours[0] && hours[0].leadsPerPost > s.overallLeadsPerPost * 1.2) {
    out.push({
      kind: "TIMING",
      title: `Posting around ${formatHour(hours[0].hour)} converts best`,
      explanation: `Posts published around ${formatHour(hours[0].hour)} IST averaged ${round(hours[0].leadsPerPost, 2)} leads/post (${hours[0].sample} posts).`,
      dataPoints: { hour: hours[0].hour },
      confidence: 0.55,
      sampleSize: hours[0].sample,
    });
  }
  const hooks = new Map<string, { leads: number; n: number }>();
  for (const r of perf) {
    if (!r.hookType) continue;
    const h = hooks.get(r.hookType) ?? { leads: 0, n: 0 };
    h.leads += r.leads;
    h.n += 1;
    hooks.set(r.hookType, h);
  }
  const bestHook = [...hooks]
    .filter(([, v]) => v.n >= 2)
    .sort((a, b) => b[1].leads / b[1].n - a[1].leads / a[1].n)[0];
  if (bestHook)
    out.push({
      kind: "HOOK",
      title: `${labelFormat(bestHook[0])} hooks work for you`,
      explanation: `${labelFormat(bestHook[0])}-style hooks averaged ${round(bestHook[1].leads / bestHook[1].n, 2)} leads/post across ${bestHook[1].n} posts.`,
      dataPoints: { hookType: bestHook[0] },
      confidence: 0.55,
      sampleSize: bestHook[1].n,
    });
  const rejects = decisions.filter((d) => d.status === "REJECTED");
  const reasonCounts = new Map<string, number>();
  for (const r of rejects)
    reasonCounts.set(
      r.rejectionReason ?? "OTHER",
      (reasonCounts.get(r.rejectionReason ?? "OTHER") ?? 0) + 1,
    );
  const topReason = [...reasonCounts].sort((a, b) => b[1] - a[1])[0];
  if (topReason && topReason[1] >= 3)
    out.push({
      kind: "TREND",
      title: `Most rejections: ${labelFormat(topReason[0])}`,
      explanation: `${topReason[1]} of ${rejects.length} rejections cited "${labelFormat(topReason[0])}". The recommender now down-weights matching trends.`,
      dataPoints: { reason: topReason[0], count: topReason[1] },
      confidence: 0.7,
      sampleSize: rejects.length,
    });
  return out;
}

function formatHour(h: number): string {
  const suffix = h >= 12 ? "PM" : "AM";
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr} ${suffix}`;
}

export interface CompetitorPostRow {
  competitorName: string;
  format: string;
  hookType: string | null;
  theme: string | null;
  publishedAt: Date;
  views: number;
  likes: number;
  comments: number;
  shares: number;
}

export interface CompetitorInsightDraft {
  kind: "FORMAT_SHIFT" | "GAP" | "HOOK_PATTERN" | "FREQUENCY" | "THEME";
  title: string;
  description: string;
  evidence: Record<string, unknown>;
  score: number;
}

/** Competitor intelligence from tracked posts + the brand's own formats. */
export function deriveCompetitorInsights(
  posts: CompetitorPostRow[],
  brandFormats: string[],
  now = new Date(),
): CompetitorInsightDraft[] {
  const out: CompetitorInsightDraft[] = [];
  if (!posts.length) return out;
  const last30 = posts.filter((p) => now.getTime() - p.publishedAt.getTime() <= 30 * 864e5);
  const prev30 = posts.filter((p) => {
    const age = now.getTime() - p.publishedAt.getTime();
    return age > 30 * 864e5 && age <= 60 * 864e5;
  });
  const count = (rows: CompetitorPostRow[], key: (p: CompetitorPostRow) => string | null) => {
    const m = new Map<string, number>();
    for (const r of rows) {
      const k = key(r);
      if (k) m.set(k, (m.get(k) ?? 0) + 1);
    }
    return m;
  };
  const fmtNow = count(last30, (p) => p.format);
  const fmtPrev = count(prev30, (p) => p.format);
  for (const [fmt, n] of fmtNow) {
    const prev = fmtPrev.get(fmt) ?? 0;
    if (n >= 3 && n >= prev * 1.5)
      out.push({
        kind: "FORMAT_SHIFT",
        title: `Competitors are increasingly using ${labelFormat(fmt)}`,
        description: `${n} ${labelFormat(fmt)} posts in the last 30 days vs ${prev} in the prior 30 days across tracked competitors.`,
        evidence: { format: fmt, last30: n, prev30: prev },
        score: Math.min(1, n / 10),
      });
  }
  const byFormatEng = new Map<string, { eng: number; n: number }>();
  for (const p of posts) {
    const e = byFormatEng.get(p.format) ?? { eng: 0, n: 0 };
    e.eng += p.likes + p.comments * 3 + p.shares * 5;
    e.n += 1;
    byFormatEng.set(p.format, e);
  }
  const ranked = [...byFormatEng]
    .filter(([, v]) => v.n >= 2)
    .map(([f, v]) => ({ format: f, avg: v.eng / v.n, n: v.n }))
    .sort((a, b) => b.avg - a.avg);
  const gap = ranked.find((r) => !brandFormats.includes(r.format));
  if (gap)
    out.push({
      kind: "GAP",
      title: `${labelFormat(gap.format)} works in your niche but you haven't used it`,
      description: `Tracked competitors average ${Math.round(gap.avg)} weighted engagement on ${labelFormat(gap.format)} (${gap.n} posts). None of your published content uses this format yet.`,
      evidence: gap,
      score: 0.8,
    });
  const hooks = count(posts, (p) => p.hookType);
  const topHook = [...hooks].sort((a, b) => b[1] - a[1])[0];
  if (topHook && topHook[1] >= 3)
    out.push({
      kind: "HOOK_PATTERN",
      title: `${labelFormat(topHook[0])} hooks dominate competitor feeds`,
      description: `${topHook[1]} of ${posts.length} tracked competitor posts open with a ${labelFormat(topHook[0]).toLowerCase()} hook.`,
      evidence: { hookType: topHook[0], count: topHook[1] },
      score: Math.min(1, topHook[1] / posts.length + 0.3),
    });
  const themeEng = new Map<string, { eng: number; n: number }>();
  for (const p of posts) {
    if (!p.theme) continue;
    const e = themeEng.get(p.theme) ?? { eng: 0, n: 0 };
    e.eng += p.likes + p.comments * 3 + p.shares * 5;
    e.n += 1;
    themeEng.set(p.theme, e);
  }
  const themes = [...themeEng]
    .filter(([, v]) => v.n >= 2)
    .map(([t, v]) => ({ theme: t, avg: v.eng / v.n, n: v.n }))
    .sort((a, b) => b.avg - a.avg);
  if (themes.length >= 2)
    out.push({
      kind: "THEME",
      title: `${labelFormat(themes[0]!.theme)} outperforms ${labelFormat(themes[1]!.theme)} for competitors`,
      description: `${labelFormat(themes[0]!.theme)} posts average ${Math.round(themes[0]!.avg)} weighted engagement vs ${Math.round(themes[1]!.avg)} for ${labelFormat(themes[1]!.theme)}.`,
      evidence: { themes },
      score: 0.6,
    });
  const perComp = count(last30, (p) => p.competitorName);
  const freq = [...perComp]
    .map(([name, n]) => ({ name, perWeek: round(n / 4.3, 1) }))
    .sort((a, b) => b.perWeek - a.perWeek);
  if (freq.length)
    out.push({
      kind: "FREQUENCY",
      title: `${freq[0]!.name} posts ${freq[0]!.perWeek}x per week`,
      description: `Posting cadence over the last 30 days: ${freq.map((f) => `${f.name} ${f.perWeek}/wk`).join(", ")}.`,
      evidence: { cadence: freq },
      score: 0.5,
    });
  return out;
}
