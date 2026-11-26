"use client";

import { useMemo, useState } from "react";
import { PostingForm } from "@/components/PostingForm";
import { StatusBadge } from "@/components/StatusBadge";
import { setPostingState } from "@/lib/firestore-service";
import { formatDate, sanitizeHttpsUrl } from "@/lib/tracker-utils";
import type { Application, Posting, PostingState } from "@/types/tracker";

interface PostingFeedViewProps {
  postings: Posting[];
  applications: Application[];
  onConvertPosting: (posting: Posting) => void;
  disabled?: boolean;
}

type StateFilter = PostingState | "all";
type SortOption = "newest" | "oldest" | "company";

export function PostingFeedView({
  postings,
  applications,
  onConvertPosting,
  disabled = false,
}: PostingFeedViewProps) {
  const [stateFilter, setStateFilter] = useState<StateFilter>("new");
  const [searchQuery, setSearchQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [editingPosting, setEditingPosting] = useState<Posting | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const counts = useMemo(() => {
    const result: Record<StateFilter, number> = {
      new: 0,
      skipped: 0,
      applied: 0,
      all: postings.length,
    };
    for (const posting of postings) {
      result[posting.state] += 1;
    }
    return result;
  }, [postings]);

  const digestSources = useMemo(() => {
    const unique = new Set<string>();
    for (const posting of postings) {
      const source = posting.digestSource?.trim();
      if (source) {
        unique.add(source);
      }
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [postings]);

  const visiblePostings = useMemo(() => {
    const queryLower = searchQuery.trim().toLowerCase();
    const filtered = postings.filter((posting) => {
      if (stateFilter !== "all" && posting.state !== stateFilter) {
        return false;
      }
      if (
        sourceFilter !== "all" &&
        (posting.digestSource?.trim() ?? "") !== sourceFilter
      ) {
        return false;
      }
      if (!queryLower) {
        return true;
      }
      const haystack = [
        posting.title,
        posting.company ?? "",
        posting.digestSource ?? "",
        posting.url ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(queryLower);
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "oldest") {
        return a.receivedAt - b.receivedAt;
      }
      if (sortBy === "company") {
        return (a.company ?? "").localeCompare(b.company ?? "");
      }
      return b.receivedAt - a.receivedAt;
    });
  }, [postings, stateFilter, sourceFilter, searchQuery, sortBy]);

  async function handleStateChange(postingId: string, state: PostingState) {
    setBusyId(postingId);
    setActionError(null);
    try {
      await setPostingState(postingId, state);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to update posting."
      );
    } finally {
      setBusyId(null);
    }
  }

  const stateTabs: Array<{ value: StateFilter; label: string }> = [
    { value: "new", label: "New" },
    { value: "skipped", label: "Skipped" },
    { value: "applied", label: "Applied" },
    { value: "all", label: "All" },
  ];

  const controlClass =
    "w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none transition focus:border-amber-400";

  return (
    <div className="space-y-6">
      <PostingForm
        key={editingPosting?.id ?? "create"}
        postings={postings}
        applications={applications}
        editingPosting={editingPosting}
        onCancelEdit={() => setEditingPosting(null)}
        onSaved={() => setEditingPosting(null)}
        disabled={disabled}
      />

      <section className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {stateTabs.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStateFilter(tab.value)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  stateFilter === tab.value
                    ? "border-amber-400 bg-amber-400 text-zinc-950"
                    : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] ${
                    stateFilter === tab.value
                      ? "bg-zinc-950/20 text-zinc-950"
                      : "bg-zinc-800 text-zinc-400"
                  }`}
                >
                  {counts[tab.value]}
                </span>
              </button>
            ))}
          </div>
          <span className="text-xs text-zinc-400">
            Showing {visiblePostings.length} of {postings.length}
          </span>
        </div>

        <div className="mb-4 grid gap-3 sm:grid-cols-3">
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
              Digest Source
            </label>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className={controlClass}
            >
              <option value="all">All Sources</option>
              {digestSources.map((source) => (
                <option key={source} value={source}>
                  {source}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Sort By
            </label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className={controlClass}
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="company">Company (A-Z)</option>
            </select>
          </div>
        </div>

        {actionError ? (
          <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {actionError}
          </div>
        ) : null}

        {visiblePostings.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-800 py-10 text-center text-sm text-zinc-500">
            No postings match the current filter.
          </div>
        ) : (
          <div className="divide-y divide-zinc-800/80">
            {visiblePostings.map((posting) => {
              const safeUrl = sanitizeHttpsUrl(posting.url);
              const isBusy = busyId === posting.id;

              return (
                <article
                  key={posting.id}
                  className="flex flex-col justify-between gap-4 py-4 first:pt-1 last:pb-1 md:flex-row md:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-sm font-semibold text-zinc-100">
                        {posting.title || safeUrl || "Untitled posting"}
                      </h3>
                      <StatusBadge kind="posting" value={posting.state} />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
                      {posting.company ? (
                        <span className="font-medium text-amber-300/90">
                          {posting.company}
                        </span>
                      ) : null}
                      {posting.digestSource ? (
                        <span>Source: {posting.digestSource}</span>
                      ) : null}
                      <span>Added {formatDate(posting.receivedAt)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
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

                    {posting.state !== "applied" ? (
                      <button
                        type="button"
                        disabled={disabled || isBusy}
                        onClick={() => setEditingPosting(posting)}
                        className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-50"
                      >
                        Edit
                      </button>
                    ) : null}

                    {posting.state === "new" ? (
                      <button
                        type="button"
                        disabled={disabled || isBusy}
                        onClick={() => handleStateChange(posting.id, "skipped")}
                        className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-rose-500/40 hover:text-rose-300 disabled:opacity-50"
                      >
                        Skip
                      </button>
                    ) : null}

                    {posting.state === "skipped" ? (
                      <button
                        type="button"
                        disabled={disabled || isBusy}
                        onClick={() => handleStateChange(posting.id, "new")}
                        className="rounded-lg border border-amber-500/40 px-3 py-1.5 text-xs font-medium text-amber-300 transition hover:bg-amber-500/10 disabled:opacity-50"
                      >
                        Restore
                      </button>
                    ) : null}

                    {posting.state !== "applied" ? (
                      <button
                        type="button"
                        disabled={disabled || isBusy}
                        onClick={() => onConvertPosting(posting)}
                        className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-50"
                      >
                        Apply
                      </button>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
