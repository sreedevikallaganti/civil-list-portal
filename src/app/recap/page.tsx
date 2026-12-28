"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight, BarChart3, Building2, CalendarDays, Camera, Flame, MapPin, Minus, Play,
  Sparkles, TrendingDown, TrendingUp, Trophy, Users, XCircle,
} from "lucide-react";
import Link from "next/link";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import { hydrate, useLivePeople } from "@/lib/liveDirectory";
import { currentUserName, fetchAllMeetings, formatDayLong, meetingTitle, photoUrl, type MemoryMeeting } from "@/lib/memories/meetingUtils";
import { computeRecap, recapYears, MONTHS, WEEKDAYS, RECAP_SERVICES, type ServiceFilter } from "@/lib/memories/recap";
import RecapStory, { CountUp } from "@/components/memories/RecapStory";
import PhotoLightbox from "@/components/memories/PhotoLightbox";
import MemoryStyles from "@/components/memories/MemoryStyles";

/* KPI icon tints */
const KPI = {
  blue: { icon: "bg-royal-50 text-royal-700" },
  violet: { icon: "bg-gold-50 text-gold-700" },
  rose: { icon: "bg-rose-50 text-rose-600" },
  emerald: { icon: "bg-emerald-50 text-emerald-600" },
} as const;

/* service colours for the split bar (same family as the officer badges) */
const SERVICE_BAR: Record<(typeof RECAP_SERVICES)[number], { bar: string; dot: string; name: string }> = {
  IAS: { bar: "bg-ias-500", dot: "bg-ias-500", name: "Administrative" },
  IPS: { bar: "bg-ips-600", dot: "bg-ips-600", name: "Police" },
  IFS: { bar: "bg-ifs-600", dot: "bg-ifs-600", name: "Forest" },
  IRS: { bar: "bg-irs-500", dot: "bg-irs-500", name: "Revenue" },
};

/** "vs last year" in words people can read — a % only when last year had enough to compare with */
function compareText(now: number, before: number, prevYear: number): { text: string; dir: "up" | "down" | "flat" } | null {
  if (!before) return null;
  const diff = now - before;
  if (diff === 0) return { text: `Same as ${prevYear} (${before})`, dir: "flat" };
  const dir = diff > 0 ? "up" : "down";
  if (before < 10) return { text: `${diff > 0 ? `${diff} more` : `${-diff} fewer`} than ${prevYear} (${before})`, dir };
  return { text: `${diff > 0 ? "+" : ""}${Math.round((diff / before) * 100)}% vs ${prevYear}`, dir };
}

export default function RecapPage() {
  return (
    <ProtectedRoute>
      <Suspense>
        <RecapView />
      </Suspense>
    </ProtectedRoute>
  );
}

function RecapView() {
  const router = useRouter();
  const params = useSearchParams();
  const thisYear = new Date().getFullYear();

  const [meetings, setMeetings] = useState<MemoryMeeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [year, setYear] = useState(thisYear);
  const [service, setService] = useState<ServiceFilter>("all");
  const [playing, setPlaying] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);
  const [userName] = useState(() => currentUserName());

  useEffect(() => {
    let live = true;
    fetchAllMeetings()
      .then((rows) => {
        if (!live) return;
        setMeetings(rows);
        if (params.get("play") === "1") setPlaying(true);
      })
      .catch((err) => live && setError(err instanceof Error ? err.message : "Unable to load meetings."))
      .finally(() => live && setLoading(false));

    return () => {
      live = false;
    };
  }, [params]);

  /* show today's designation for each person, not the one saved on old meetings */
  const { people } = useLivePeople(meetings);
  const liveMeetings = useMemo(() => hydrate(meetings, people), [meetings, people]);
  const years = useMemo(() => recapYears(liveMeetings), [liveMeetings]);
  const recap = useMemo(() => computeRecap(liveMeetings, year, service), [liveMeetings, year, service]);
  const change = compareText(recap.total, recap.prevYearTotal, year - 1);
  const maxMonth = Math.max(1, ...recap.byMonth);
  /* months still ahead this year are shown faded, not as zeros */
  const futureFrom = year === thisYear ? new Date().getMonth() + 1 : 12;
  const serviceTotal = RECAP_SERVICES.reduce((n, s) => n + recap.byService[s], 0);

  function closeStory() {
    setPlaying(false);
    if (params.get("play")) router.replace("/recap");
  }

  return (
    <div className="mem-root relative min-h-screen bg-ivory p-0">
      <MemoryStyles />

      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="mem-blob absolute -left-32 -top-32 h-96 w-96 rounded-full bg-violet-300/40 blur-3xl hidden" />
        <div className="mem-blob absolute -right-32 top-1/4 h-96 w-96 rounded-full bg-sky-300/30 blur-3xl hidden" style={{ animationDelay: "-3s" }} />
        <div className="mem-blob absolute -bottom-32 left-1/3 h-96 w-96 rounded-full bg-fuchsia-300/25 blur-3xl hidden" style={{ animationDelay: "-6s" }} />
      </div>

      <div className="relative mx-auto max-w-[1500px]">
        {/* App bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-4 pb-2 pt-7 sm:px-8 lg:px-10">
          <div className="flex min-w-0 items-center gap-4">
            <div className="min-w-0">
              <h1 className="mem-fade-up truncate font-display text-2xl font-medium leading-tight tracking-tight text-slate-900 sm:text-3xl lg:text-4xl">
                Yearly Recap
              </h1>
              <p className="mem-fade-up mt-1 truncate text-xs font-medium text-slate-500 sm:text-sm" style={{ animationDelay: "80ms" }}>
                {year === thisYear ? `${year} so far` : year} · meetings, officers and moments
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="mem-scroll flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-stone-line bg-white p-1" role="group" aria-label="Year">
              {years.map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => setYear(y)}
                  aria-pressed={y === year}
                  className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold tabular-nums transition-all duration-200 ${
                    y === year ? "bg-royal-700 text-white shadow-sm" : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {y}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1 rounded-full border border-stone-line bg-white p-1" role="group" aria-label="Service">
              {(["all", ...RECAP_SERVICES] as ServiceFilter[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setService(s)}
                  aria-pressed={s === service}
                  title={s === "all" ? "Every meeting" : `Only meetings with ${s} officers`}
                  className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 ${
                    s === service ? "bg-royal-700 text-white shadow-sm" : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {s === "all" ? "All" : s}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="space-y-6 px-4 pb-24 pt-5 sm:px-8 sm:pt-6 lg:px-10">
          {error && (
            <div className="mem-fade-up flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 shadow-sm">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Couldn&apos;t load the recap</p>
                <p className="mt-0.5 text-xs text-rose-600">{error}</p>
              </div>
            </div>
          )}

          {/* Hero */}
          <section className="mem-fade-up relative overflow-hidden rounded-2xl border-b-2 border-gold-500 bg-gradient-to-br from-peri-700 via-peri-500 to-peri-500 p-6 text-white shadow-lg shadow-peri-900/15 sm:p-8">
            <Trophy aria-hidden className="pointer-events-none absolute -bottom-6 right-40 hidden h-44 w-44 text-white/[0.06] md:block" />
            <div aria-hidden className="mem-blob pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-fuchsia-400/25 blur-3xl hidden" />
            <div aria-hidden className="mem-blob pointer-events-none absolute -bottom-24 left-10 h-64 w-64 rounded-full bg-sky-400/20 blur-3xl hidden" style={{ animationDelay: "-4s" }} />
            <div className="relative flex flex-wrap items-end justify-between gap-6">
              <div>
                <p className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-gold-100">
                  <Sparkles className="h-3.5 w-3.5" /> {service === "all" ? "All officers" : `${service} officers`}
                </p>
                <p className="mt-4 font-display text-5xl font-medium tracking-tight sm:text-6xl">{year}{year === thisYear && <span className="ml-3 align-middle text-base font-normal italic text-gold-100">so far</span>}</p>
                <p className="mt-2 max-w-md text-sm text-white/90">
                  {loading
                    ? "Gathering your meetings…"
                    : recap.total
                    ? `${recap.total} meetings with ${recap.officers} ${recap.officers === 1 ? "person" : "people"}${recap.places ? ` in ${recap.places} ${recap.places === 1 ? "place" : "places"}` : ""}${recap.photos ? `, and ${recap.photos} photos` : ""}. Play it as a short story.`
                    : `No meetings recorded in ${year} yet.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlaying(true)}
                disabled={loading || recap.total === 0}
                className="group inline-flex h-12 cursor-pointer items-center gap-2.5 rounded-full bg-white px-6 text-sm font-bold text-slate-900 shadow-xl shadow-black/20 transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-royal-700 text-gold-300 transition-transform duration-300 group-hover:scale-110">
                  <Play className="h-3.5 w-3.5 fill-current" />
                </span>
                Play recap
              </button>
            </div>
          </section>

          {/* KPIs */}
          <section className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <Kpi accent="blue" icon={<CalendarDays className="h-5 w-5" />} label="Meetings held" value={recap.total} loading={loading} delay={80}
              trend={change?.dir} sub={change ? change.text : `${recap.completed} marked completed`} />
            <Kpi accent="violet" icon={<Users className="h-5 w-5" />} label={service === "all" ? "People met" : `${service} officers met`} value={recap.officers} loading={loading} delay={150}
              sub={recap.newOfficers ? `${recap.newOfficers === recap.officers ? "All" : recap.newOfficers} met for the first time` : "All familiar faces"} />
            <Kpi accent="rose" icon={<Camera className="h-5 w-5" />} label="Photos" value={recap.photos} loading={loading} delay={220}
              sub={recap.highlights.length ? "See them in Moments below" : "None added yet"} />
            <Kpi accent="emerald" icon={<MapPin className="h-5 w-5" />} label="Places" value={recap.places} loading={loading} delay={290}
              sub={recap.topPlace ? `Mostly ${recap.topPlace.name}` : "—"} />
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5 xl:grid-cols-3">
            <div className="space-y-6 lg:col-span-3 xl:col-span-2">
              {/* Month by month */}
              <Card title="Month by month" subtitle={recap.total ? `Busiest: ${MONTHS[recap.busiestMonth]} (${recap.byMonth[recap.busiestMonth]})` : "No meetings yet"} delay={200}>
                {loading ? (
                  <div className="mem-skeleton h-44 rounded-2xl" />
                ) : recap.total === 0 ? (
                  <Empty icon={<BarChart3 className="h-6 w-6 text-slate-400" />} text={`No meetings recorded in ${year}.`} />
                ) : (
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-44" aria-hidden>
                      {[0, 25, 50, 75, 100].map((pos) => (
                        <div key={pos} className="absolute inset-x-0 border-t border-dashed border-slate-200/80" style={{ top: `${pos}%` }} />
                      ))}
                    </div>
                    <div className="relative flex h-44 gap-1.5 sm:gap-3">
                      {recap.byMonth.map((v, i) => (
                        <div key={i} className="group relative flex h-full flex-1 flex-col justify-end">
                          <div className="pointer-events-none absolute left-1/2 z-20 hidden -translate-x-1/2 whitespace-nowrap rounded-xl bg-slate-900/95 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-xl group-hover:block"
                            style={{ bottom: `calc(${(v / maxMonth) * 100}% + 8px)` }}>
                            {MONTHS[i]}: {i >= futureFrom ? "still ahead" : `${v} meeting${v === 1 ? "" : "s"}`}
                          </div>
                          {v > 0 && (
                            <span className={`mb-1 text-center text-[11px] font-bold tabular-nums ${i === recap.busiestMonth ? "text-royal-700" : "text-slate-500"}`}>{v}</span>
                          )}
                          <div
                            className={`mem-bar w-full rounded-t-lg ${i === recap.busiestMonth ? "bg-royal-700" : "bg-royal-300 group-hover:bg-royal-400"}`}
                            style={{ height: v ? `${Math.max((v / maxMonth) * 88, 5)}%` : 0, animationDelay: `${i * 40}ms` }}
                          />
                          {v === 0 && i < futureFrom && <div className="h-0.5 w-full rounded-full bg-slate-200" />}
                        </div>
                      ))}
                    </div>
                    <div className="mt-2 flex gap-1.5 sm:gap-3">
                      {MONTHS.map((m, i) => (
                        <div key={m} className="flex-1 text-center">
                          <span className={`text-xs ${i === recap.busiestMonth ? "font-bold text-royal-700" : i >= futureFrom ? "font-medium text-slate-300" : "font-medium text-slate-500"}`}>{m.slice(0, 3)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </Card>

              {/* Highlights — patterns from the year, as tiles */}
              <Card title="Highlights" subtitle="Patterns from the year" delay={280}>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <Fact icon={<Flame className="h-4 w-4 text-amber-600" />} iconClass="bg-amber-50" label="Longest weekly streak"
                    value={recap.longestWeekStreak ? `${recap.longestWeekStreak} ${recap.longestWeekStreak === 1 ? "week" : "weeks"}` : "—"} loading={loading} />
                  <Fact icon={<CalendarDays className="h-4 w-4 text-royal-700" />} iconClass="bg-royal-50" label="Favourite day"
                    value={recap.total ? WEEKDAYS[recap.favouriteWeekday] : "—"} loading={loading} />
                  <Fact icon={<Building2 className="h-4 w-4 text-sky-600" />} iconClass="bg-sky-50" label="Top department"
                    value={recap.topDepartment?.name ?? "—"} loading={loading} />
                </div>

                {/* which services the meetings were with — one bar instead of separate "IAS meetings / IPS meetings" lines */}
                {service === "all" && serviceTotal > 0 && (
                  <div className="mt-4 rounded-2xl border border-stone-line p-4">
                    <p className="text-xs font-semibold text-slate-500">Meetings by service</p>
                    <div className="mt-2.5 flex h-2.5 overflow-hidden rounded-full bg-slate-100">
                      {RECAP_SERVICES.filter((s) => recap.byService[s]).map((s) => (
                        <div key={s} className={SERVICE_BAR[s].bar} style={{ width: `${(recap.byService[s] / serviceTotal) * 100}%` }} title={`${s}: ${recap.byService[s]}`} />
                      ))}
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5">
                      {RECAP_SERVICES.map((s) => (
                        <button key={s} type="button" onClick={() => setService(s)} disabled={!recap.byService[s]}
                          title={`Show only ${s} meetings`}
                          className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-royal-700 disabled:cursor-default disabled:opacity-40">
                          <span className={`h-2 w-2 rounded-full ${SERVICE_BAR[s].dot}`} />
                          <span className="font-semibold">{s}</span>
                          <span className="tabular-nums text-slate-400">{recap.byService[s]}</span>
                        </button>
                      ))}
                      {recap.total - serviceTotal > 0 && (
                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                          <span className="h-2 w-2 rounded-full bg-slate-300" /> <span className="font-semibold">Others</span>
                          <span className="tabular-nums text-slate-400">{recap.total - serviceTotal}</span>
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {recap.first && (
                  <p className="mt-4 rounded-2xl bg-ivory px-3.5 py-3 text-xs leading-relaxed text-slate-500">
                    First meeting of {year}: <span className="font-semibold text-slate-700">{meetingTitle(recap.first.meeting)}</span> on {formatDayLong(recap.first.day)}
                  </p>
                )}
              </Card>
            </div>

            <div className="space-y-6 lg:col-span-2 xl:col-span-1">
              {/* Most met */}
              <Card
                title={service === "all" ? "Most met people" : `Most met ${service} officers`}
                subtitle={`Every ${year} meeting, upcoming ones included`}
                delay={240}
              >
                {loading ? (
                  <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="mem-skeleton h-14 rounded-2xl" />)}</div>
                ) : recap.topOfficers.length === 0 ? (
                  <Empty icon={<Users className="h-6 w-6 text-slate-400" />} text="No officers yet." />
                ) : (
                  <ol className="space-y-2">
                    {recap.topOfficers.map((o, i) => (
                      <li key={o.key} className="mem-fade-up flex items-center gap-3 rounded-2xl border border-stone-line p-3 transition-colors hover:border-royal-200 hover:bg-royal-50/40"
                        style={{ animationDelay: `${i * 60}ms` }}>
                        <span title={recap.topOfficers.filter((x) => x.rank === o.rank).length > 1 ? `Joint ${o.rank === 1 ? "1st" : `#${o.rank}`}` : undefined}
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display text-base font-semibold ${
                          o.rank === 1 ? "bg-gold-100 text-gold-800 ring-1 ring-gold-300" : "bg-royal-50 text-royal-700"}`}>
                          {o.rank}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900" title={o.name}>{o.name}</p>
                          <p className="truncate text-xs text-slate-500">
                            {[o.designation, o.service].filter(Boolean).join(" · ") || "Participant"}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-slate-400">
                            {o.held} held{o.upcoming ? ` · ${o.upcoming} upcoming` : ""}
                            {o.next ? ` · next ${o.next.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : o.lastMet ? ` · last ${o.lastMet.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : ""}
                          </p>
                        </div>
                        <span className="shrink-0 text-right">
                          <span className="block font-display text-xl font-semibold leading-none tabular-nums text-royal-700">{o.count}</span>
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{o.count === 1 ? "meeting" : "meetings"}</span>
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </Card>
            </div>
          </div>

          {/* Moments — the photo wall when there are photos, a one-line hint when there are none */}
          {!loading && recap.highlights.length === 0 ? (
            <Link href="/meetings" className="mem-fade-up flex items-center gap-3 rounded-2xl border border-dashed border-stone-line bg-white px-5 py-4 text-sm text-slate-500 transition-colors hover:border-royal-200 hover:text-royal-700">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-royal-50 text-royal-700"><Camera className="h-4 w-4" /></span>
              <span className="flex-1"><span className="font-semibold text-slate-700">No photos from {year} yet.</span> Add photos to a meeting and they’ll appear here as Moments.</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </Link>
          ) : (
              <Card title="Moments" subtitle={`${recap.photos} photo${recap.photos === 1 ? "" : "s"} from ${year}`} delay={280}
                badge={recap.photos}>
                {loading ? (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                    {Array.from({ length: 6 }).map((_, i) => <div key={i} className="mem-skeleton aspect-square rounded-2xl" />)}
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
                    {recap.highlights.map((h, i) => (
                      <button key={h.meeting.id + h.name} type="button" onClick={() => setViewer(i)}
                        className="mem-fade-up group relative aspect-square cursor-zoom-in overflow-hidden rounded-2xl bg-slate-100"
                        style={{ animationDelay: `${i * 50}ms` }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={photoUrl(h.meeting, h.name, "400x400")} alt={meetingTitle(h.meeting)} loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                      </button>
                    ))}
                  </div>
                )}
              </Card>
          )}
        </div>
      </div>

      <PhotoLightbox
        images={recap.highlights.map((h) => ({ src: photoUrl(h.meeting, h.name, "1200x0"), caption: meetingTitle(h.meeting) }))}
        index={viewer}
        onIndexChange={setViewer}
      />

      {playing && recap.total > 0 && <RecapStory recap={recap} name={userName} onClose={closeStory} />}
    </div>
  );
}

/* ── small pieces in the dashboard's style ───── */

function Kpi({ accent, icon, label, value, sub, loading, delay, trend }: {
  accent: keyof typeof KPI; icon: ReactNode; label: string; value: number; sub: string; loading: boolean; delay: number;
  /** only a real year-on-year comparison gets an arrow */
  trend?: "up" | "down" | "flat";
}) {
  const Trend = trend === "down" ? TrendingDown : trend === "up" ? TrendingUp : Minus;
  const t = KPI[accent];
  return (
    <div style={{ animationDelay: `${delay}ms` }}
      className="mem-fade-up group relative overflow-hidden rounded-2xl border border-stone-line bg-white p-5 transition-all duration-300 hover:border-royal-200 hover:shadow-slate-900/[0.08]">
      <span aria-hidden className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-white/50 hidden transition-transform duration-300 group-hover:scale-125" />
      <div className="relative flex items-start justify-between gap-3">
        <p className="pt-1.5 text-sm font-semibold text-slate-600">{label}</p>
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full shadow-sm transition-transform duration-300 group-hover:scale-110 ${t.icon}`}>{icon}</span>
      </div>
      <div className="relative mt-4">
        {loading ? (
          <div className="mem-skeleton h-8 w-16 rounded-xl" />
        ) : (
          <>
            <p className="font-display text-[2rem] font-medium leading-none tracking-tight text-slate-900"><CountUp to={value} ms={900} /></p>
            <p className="mt-2 flex items-center gap-1 truncate text-xs font-medium text-slate-500" title={sub}>
              {trend && <Trend className={`h-3.5 w-3.5 shrink-0 ${trend === "down" ? "text-rose-600" : trend === "up" ? "text-emerald-600" : "text-slate-400"}`} />}
              {sub}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function Card({ title, subtitle, children, delay, badge }: {
  title: string; subtitle?: string; children: ReactNode; delay: number; badge?: number;
}) {
  return (
    <section className="mem-fade-up rounded-2xl border border-stone-line bg-white p-5 shadow-sm" style={{ animationDelay: `${delay}ms` }}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-medium text-slate-900">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>
        {badge !== undefined && (
          <span className="rounded-full bg-royal-50 px-3 py-1 text-xs font-bold tabular-nums text-royal-700">{badge}</span>
        )}
      </div>
      {children}
    </section>
  );
}

function Fact({ icon, iconClass, label, value, loading }: {
  icon: ReactNode; iconClass: string; label: string; value: string | number; loading: boolean;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-stone-line p-3.5">
      <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${iconClass}`}>{icon}</span>
      <p className="mt-2.5 truncate text-xs font-medium text-slate-500">{label}</p>
      {loading ? <div className="mem-skeleton mt-1 h-5 w-16 rounded-full" /> : <p className="mt-0.5 truncate text-base font-semibold text-slate-900" title={String(value)}>{value}</p>}
    </div>
  );
}

function Empty({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <div className="mem-fade-up flex flex-col items-center justify-center rounded-2xl border border-dashed border-violet-200 bg-violet-50/40 px-6 py-8 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-sm">{icon}</div>
      <p className="mt-3 max-w-xs text-xs leading-relaxed text-slate-500">{text}</p>
    </div>
  );
}
