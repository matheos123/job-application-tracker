"use client";

import {
  computeAverageDaysToFirstResponse,
  computeDashboardSummary,
  computeSourceBreakdown,
  computeWeeklyApplications,
  getEffectiveCompanyStatus,
  type SourceStat,
} from "@/lib/tracker-utils";
import type { Application, Company, Posting } from "@/types/tracker";

interface DashboardViewProps {
  applications: Application[];
  postings: Posting[];
  companies: Company[];
}

interface MetricCardProps {
  label: string;
  value: string | number;
  accent?: boolean;
  subtitle?: string;
}

function MetricCard({ label, value, accent, subtitle }: MetricCardProps) {
  return (
    <div
      className={`rounded-xl border p-4 ${
        accent
          ? "border-amber-500/40 bg-amber-500/10"
          : "border-zinc-800 bg-zinc-900/80"
      }`}
    >
      <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
        {label}
      </p>
      <p
        className={`mt-2 text-2xl font-semibold ${
          accent ? "text-amber-400" : "text-zinc-100"
        }`}
      >
        {value}
      </p>
      {subtitle ? (
        <p className="mt-1 text-xs text-zinc-500">{subtitle}</p>
      ) : null}
    </div>
  );
}

interface SourceBreakdownCardProps {
  title: string;
  emptyMessage: string;
  items: SourceStat[];
}

function SourceBreakdownCard({
  title,
  emptyMessage,
  items,
}: SourceBreakdownCardProps) {
  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-semibold text-zinc-100">{title}</h2>
        <span className="text-xs text-zinc-400">Reached Screening+</span>
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-zinc-500">{emptyMessage}</p>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.source} className="space-y-1.5">
              <div className="flex items-center justify-between text-sm">
                <span className="truncate font-medium text-zinc-200">
                  {item.source}
                </span>
                <span className="shrink-0 text-xs text-zinc-400">
                  <span className="font-semibold text-zinc-100">
                    {item.total}
                  </span>{" "}
                  apps ·{" "}
                  <span className="font-semibold text-amber-400">
                    {item.sharePercent}%
                  </span>{" "}
                  ({item.progressed})
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full rounded-full bg-amber-400 transition-all"
                  style={{ width: `${item.sharePercent}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function DashboardView({
  applications,
  postings,
  companies,
}: DashboardViewProps) {
  const summary = computeDashboardSummary(applications);
  const weekly = computeWeeklyApplications(applications, 8);
  const { digestSources, appliedViaSources } = computeSourceBreakdown(
    applications,
    postings
  );
  const avgDaysToResponse = computeAverageDaysToFirstResponse(applications);

  const newPostingsCount = postings.filter((p) => p.state === "new").length;
  const uncheckedCompaniesCount = companies.filter(
    (c) => getEffectiveCompanyStatus(c) === "unchecked"
  ).length;
  const maxWeeklyCount = Math.max(1, ...weekly.map((bucket) => bucket.count));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        <MetricCard
          label="Total Apps"
          value={summary.total}
          accent
          subtitle={`${newPostingsCount} new in feed`}
        />
        <MetricCard
          label="Active"
          value={summary.active}
          subtitle="Applied, Screen, Interview"
        />
        <MetricCard label="Interviews" value={summary.interviews} />
        <MetricCard label="Offers" value={summary.offers} />
        <MetricCard
          label="Rejected / Ghosted"
          value={summary.rejectedOrGhosted}
        />
        <MetricCard
          label="Avg First Response"
          value={avgDaysToResponse !== null ? `${avgDaysToResponse}d` : "—"}
          subtitle={`${uncheckedCompaniesCount} companies unchecked`}
        />
      </div>

      <section className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-5">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-base font-semibold text-zinc-100">
            Applications per Week (Last 8 Weeks)
          </h2>
          <span className="text-xs text-zinc-400">
            {weekly.reduce((sum, item) => sum + item.count, 0)} in last 8 weeks
          </span>
        </div>

        <div className="grid grid-cols-8 items-end gap-3 pt-4">
          {weekly.map((bucket) => {
            const heightPercent =
              bucket.count === 0
                ? 4
                : Math.max(12, Math.round((bucket.count / maxWeeklyCount) * 100));
            return (
              <div
                key={bucket.weekStart}
                className="flex flex-col items-center gap-2"
              >
                <span className="text-xs font-medium text-zinc-300">
                  {bucket.count}
                </span>
                <div className="flex h-32 w-full items-end justify-center rounded-md bg-zinc-950/60 p-1">
                  <div
                    className={`w-full rounded-sm transition-all ${
                      bucket.count > 0 ? "bg-amber-400" : "bg-zinc-800"
                    }`}
                    style={{ height: `${heightPercent}%` }}
                  />
                </div>
                <span className="text-[11px] text-zinc-400">
                  {bucket.label}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <SourceBreakdownCard
          title="Digest Sources"
          emptyMessage="Convert postings with a digest source to see conversion stats."
          items={digestSources}
        />
        <SourceBreakdownCard
          title="Applied-Via Sources"
          emptyMessage="Add applications to compare applied-via source performance."
          items={appliedViaSources}
        />
      </div>
    </div>
  );
}
