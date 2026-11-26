"use client";

import { useMemo, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import {
  deleteApplication,
  updateApplicationStatus,
} from "@/lib/firestore-service";
import {
  APPLICATION_STATUS_LABELS,
  DAY_MS,
  formatDate,
  fromDateInputValue,
  getStageDurations,
  isStaleApplication,
  sanitizeHttpsUrl,
} from "@/lib/tracker-utils";
import {
  APPLICATION_STATUSES,
  type Application,
  type ApplicationStatus,
} from "@/types/tracker";

interface ApplicationsViewProps {
  applications: Application[];
  onCreateApplication: () => void;
  onEditApplication: (application: Application) => void;
  disabled?: boolean;
}

type StatusFilter = ApplicationStatus | "all";
type SortOption = "newest" | "oldest" | "company";

export function ApplicationsView({
  applications,
  onCreateApplication,
  onEditApplication,
  disabled = false,
}: ApplicationsViewProps) {
  const [now] = useState(() => Date.now());
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [appliedViaFilter, setAppliedViaFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [staleDays, setStaleDays] = useState(7);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const appliedViaOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const application of applications) {
      const via = application.appliedVia?.trim();
      if (via) {
        unique.add(via);
      }
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [applications]);

  const visibleApplications = useMemo(() => {
    const queryLower = searchQuery.trim().toLowerCase();
    const minDateMs = fromDate ? fromDateInputValue(fromDate) : null;
    const maxDateMs = toDate ? fromDateInputValue(toDate) + DAY_MS - 1 : null;

    const filtered = applications.filter((application) => {
      if (statusFilter !== "all" && application.status !== statusFilter) {
        return false;
      }
      if (
        appliedViaFilter !== "all" &&
        (application.appliedVia?.trim() ?? "") !== appliedViaFilter
      ) {
        return false;
      }
      if (minDateMs !== null && application.appliedAt < minDateMs) {
        return false;
      }
      if (maxDateMs !== null && application.appliedAt > maxDateMs) {
        return false;
      }
      if (!queryLower) {
        return true;
      }
      const haystack = [
        application.company,
        application.position,
        application.appliedVia ?? "",
        application.notes ?? "",
        application.contactName ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(queryLower);
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "oldest") {
        return a.appliedAt - b.appliedAt;
      }
      if (sortBy === "company") {
        return a.company.localeCompare(b.company);
      }
      return b.appliedAt - a.appliedAt;
    });
  }, [
    applications,
    searchQuery,
    statusFilter,
    appliedViaFilter,
    fromDate,
    toDate,
    sortBy,
  ]);

  async function handleStatusChange(
    application: Application,
    nextStatus: ApplicationStatus
  ) {
    setBusyId(application.id);
    setActionError(null);
    try {
      await updateApplicationStatus(application, nextStatus);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to update status."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(applicationId: string) {
    setBusyId(applicationId);
    setActionError(null);
    try {
      await deleteApplication(applicationId);
      setConfirmDeleteId(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to delete application."
      );
    } finally {
      setBusyId(null);
    }
  }

  const controlClass =
    "w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none transition focus:border-amber-400";

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">
              Applications
            </h2>
            <p className="text-xs text-zinc-400">
              Showing {visibleApplications.length} of {applications.length}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5">
              <label className="text-xs text-zinc-400">
                Follow-up Alert (days)
              </label>
              <input
                type="number"
                min={1}
                max={90}
                value={staleDays}
                onChange={(e) =>
                  setStaleDays(Math.max(1, Number(e.target.value) || 7))
                }
                className="w-14 rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-center text-xs text-amber-300 outline-none focus:border-amber-400"
              />
            </div>
            <button
              type="button"
              disabled={disabled}
              onClick={onCreateApplication}
              className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              New Application
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Search
            </label>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={controlClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className={controlClass}
            >
              <option value="all">All Statuses</option>
              {APPLICATION_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {APPLICATION_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Applied Via
            </label>
            <select
              value={appliedViaFilter}
              onChange={(e) => setAppliedViaFilter(e.target.value)}
              className={controlClass}
            >
              <option value="all">All Sources</option>
              {appliedViaOptions.map((via) => (
                <option key={via} value={via}>
                  {via}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              From Date
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className={controlClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              To Date
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className={controlClass}
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-zinc-400">Sort</label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 outline-none focus:border-amber-400"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="company">Company (A-Z)</option>
            </select>
          </div>
          {searchQuery ||
          statusFilter !== "all" ||
          appliedViaFilter !== "all" ||
          fromDate ||
          toDate ? (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setStatusFilter("all");
                setAppliedViaFilter("all");
                setFromDate("");
                setToDate("");
              }}
              className="text-xs text-amber-400 hover:underline"
            >
              Clear Filters
            </button>
          ) : null}
        </div>
      </section>

      {actionError ? (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
          {actionError}
        </div>
      ) : null}

      {visibleApplications.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-900/40 py-12 text-center text-sm text-zinc-500">
          No applications match the current filters.
        </div>
      ) : (
        <div className="space-y-3">
          {visibleApplications.map((application) => {
            const safeUrl = sanitizeHttpsUrl(application.jobUrl);
            const stale = isStaleApplication(application, staleDays, now);
            const durations = getStageDurations(application, now);
            const isBusy = busyId === application.id;
            const isConfirmingDelete = confirmDeleteId === application.id;

            return (
              <article
                key={application.id}
                className={`rounded-xl border p-5 transition ${
                  stale
                    ? "border-amber-400/60 bg-amber-500/5"
                    : "border-zinc-800 bg-zinc-900/80"
                }`}
              >
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-zinc-100">
                        {application.position}
                      </h3>
                      <span className="text-sm font-medium text-amber-300">
                        {application.company}
                      </span>
                      <StatusBadge
                        kind="application"
                        value={application.status}
                      />
                      {stale ? (
                        <span className="rounded-full border border-amber-400/50 bg-amber-400/15 px-2.5 py-0.5 text-xs font-medium text-amber-300">
                          Follow up ({staleDays}+ days)
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400">
                      <span>Applied {formatDate(application.appliedAt)}</span>
                      {application.appliedVia ? (
                        <span>Via {application.appliedVia}</span>
                      ) : null}
                      {application.employmentType ? (
                        <span>
                          {application.employmentType === "full-time"
                            ? "Full-time"
                            : "Contract"}
                        </span>
                      ) : null}
                      {application.salaryRange ? (
                        <span>{application.salaryRange}</span>
                      ) : null}
                      {application.followUpAt ? (
                        <span className="text-amber-300/90">
                          Follow-up: {formatDate(application.followUpAt)}
                        </span>
                      ) : null}
                    </div>

                    {application.contactName || application.contactEmail ? (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
                        {application.contactName ? (
                          <span>Contact: {application.contactName}</span>
                        ) : null}
                        {application.contactEmail ? (
                          <span>{application.contactEmail}</span>
                        ) : null}
                      </div>
                    ) : null}

                    {application.notes ? (
                      <p className="whitespace-pre-wrap text-sm text-zinc-300">
                        {application.notes}
                      </p>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {durations.map((stage, index) => (
                        <span
                          key={`${stage.status}-${stage.enteredAt}-${index}`}
                          className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[11px] text-zinc-400"
                        >
                          {APPLICATION_STATUS_LABELS[stage.status]}:{" "}
                          <span className="font-medium text-zinc-200">
                            {stage.days}d
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                    <select
                      aria-label={`Status for ${application.position}`}
                      disabled={disabled || isBusy}
                      value={application.status}
                      onChange={(e) =>
                        handleStatusChange(
                          application,
                          e.target.value as ApplicationStatus
                        )
                      }
                      className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-100 outline-none focus:border-amber-400 disabled:opacity-50"
                    >
                      {APPLICATION_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {APPLICATION_STATUS_LABELS[status]}
                        </option>
                      ))}
                    </select>

                    {safeUrl ? (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-amber-400/50 hover:text-amber-300"
                      >
                        Open Link
                      </a>
                    ) : null}

                    <button
                      type="button"
                      disabled={disabled || isBusy}
                      onClick={() => onEditApplication(application)}
                      className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-50"
                    >
                      Edit
                    </button>

                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={disabled || isBusy}
                          onClick={() => handleDelete(application.id)}
                          className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-50"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={disabled || isBusy}
                        onClick={() => setConfirmDeleteId(application.id)}
                        className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-rose-500/40 hover:text-rose-300 disabled:opacity-50"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
