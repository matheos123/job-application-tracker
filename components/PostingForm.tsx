"use client";

import { useMemo, useState, type SubmitEvent } from "react";
import {
  addBulkPostings,
  addPosting,
  updatePosting,
} from "@/lib/firestore-service";
import {
  findDuplicateUrlMatch,
  isHttpsUrlValidOrEmpty,
  normalizeUrlForComparison,
  parseBulkPostings,
  sanitizeHttpsUrl,
} from "@/lib/tracker-utils";
import type { Application, Posting } from "@/types/tracker";

interface PostingFormProps {
  postings: Posting[];
  applications: Application[];
  editingPosting?: Posting | null;
  onCancelEdit?: () => void;
  onSaved?: () => void;
  disabled?: boolean;
}

type FormMode = "single" | "bulk";

export function PostingForm({
  postings,
  applications,
  editingPosting,
  onCancelEdit,
  onSaved,
  disabled = false,
}: PostingFormProps) {
  const isEditing = Boolean(editingPosting);

  const [mode, setMode] = useState<FormMode>("single");
  const [title, setTitle] = useState(editingPosting?.title ?? "");
  const [company, setCompany] = useState(editingPosting?.company ?? "");
  const [url, setUrl] = useState(editingPosting?.url ?? "");
  const [digestSource, setDigestSource] = useState(
    editingPosting?.digestSource ?? ""
  );

  const [bulkText, setBulkText] = useState("");
  const [bulkSource, setBulkSource] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [bulkDuplicateUrls, setBulkDuplicateUrls] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const parsedDrafts = useMemo(() => parseBulkPostings(bulkText), [bulkText]);

  function resetSingleFields() {
    setTitle("");
    setCompany("");
    setUrl("");
    setDigestSource("");
    setDuplicateWarning(null);
    setError(null);
  }

  async function saveSinglePosting() {
    setSubmitting(true);
    setError(null);
    try {
      const safeUrl = sanitizeHttpsUrl(url);
      if (editingPosting) {
        await updatePosting(editingPosting.id, {
          title,
          company,
          url: safeUrl ?? "",
          digestSource,
        });
      } else {
        await addPosting({
          title,
          company,
          url: safeUrl,
          digestSource,
        });
        resetSingleFields();
      }
      setDuplicateWarning(null);
      if (onSaved) {
        onSaved();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save posting.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSingleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    const trimmedUrl = url.trim();

    if (!isHttpsUrlValidOrEmpty(trimmedUrl)) {
      setError("Link must start with https:// and be a valid URL.");
      return;
    }

    const safeUrl = sanitizeHttpsUrl(trimmedUrl);
    if (!trimmedTitle && !safeUrl) {
      setError("Enter at least a job title or an https:// link.");
      return;
    }

    if (safeUrl && !duplicateWarning) {
      const duplicate = findDuplicateUrlMatch(
        safeUrl,
        postings,
        applications,
        editingPosting?.id
      );
      if (duplicate) {
        const where: string[] = [];
        if (duplicate.posting) {
          where.push(
            `posting (${duplicate.posting.title || duplicate.posting.state})`
          );
        }
        if (duplicate.application) {
          where.push(
            `application (${duplicate.application.company} - ${duplicate.application.position})`
          );
        }
        setDuplicateWarning(
          `This link already exists in an existing ${where.join(" and ")}.`
        );
        return;
      }
    }

    await saveSinglePosting();
  }

  async function saveBulkPostings(skipDuplicates: boolean) {
    setSubmitting(true);
    setError(null);
    try {
      const duplicateSet = new Set(bulkDuplicateUrls);
      const toSave = skipDuplicates
        ? parsedDrafts.filter((draft) => {
            const norm = normalizeUrlForComparison(draft.url);
            return !norm || !duplicateSet.has(norm);
          })
        : parsedDrafts;

      if (toSave.length === 0) {
        setError("No non-duplicate postings remaining to add.");
        setSubmitting(false);
        return;
      }

      await addBulkPostings(toSave, bulkSource);
      setBulkText("");
      setBulkDuplicateUrls([]);
      if (onSaved) {
        onSaved();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to add bulk postings."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBulkSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (parsedDrafts.length === 0) {
      setError(
        "Paste at least one non-empty line with a title or https:// link."
      );
      return;
    }

    const foundDuplicates = new Set<string>();
    for (const draft of parsedDrafts) {
      if (draft.url) {
        const match = findDuplicateUrlMatch(draft.url, postings, applications);
        const norm = normalizeUrlForComparison(draft.url);
        if (match && norm) {
          foundDuplicates.add(norm);
        }
      }
    }

    if (foundDuplicates.size > 0 && bulkDuplicateUrls.length === 0) {
      setBulkDuplicateUrls(Array.from(foundDuplicates));
      return;
    }

    await saveBulkPostings(false);
  }

  const inputClass =
    "w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none transition focus:border-amber-400";

  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-zinc-100">
          {isEditing ? "Edit Posting" : "Add to Posting Feed"}
        </h2>
        {!isEditing ? (
          <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-1">
            <button
              type="button"
              onClick={() => {
                setMode("single");
                setError(null);
              }}
              className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                mode === "single"
                  ? "bg-amber-400 text-zinc-950"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Single
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("bulk");
                setError(null);
              }}
              className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                mode === "bulk"
                  ? "bg-amber-400 text-zinc-950"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Bulk Paste
            </button>
          </div>
        ) : null}
      </div>

      {error ? (
        <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          {error}
        </div>
      ) : null}

      {isEditing || mode === "single" ? (
        <form onSubmit={handleSingleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Job Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setError(null);
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Company
              </label>
              <input
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Link (https://)
              </label>
              <input
                type="url"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  setDuplicateWarning(null);
                  setError(null);
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Digest Source
              </label>
              <input
                type="text"
                value={digestSource}
                onChange={(e) => setDigestSource(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          {duplicateWarning ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-200">
              <span>{duplicateWarning}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDuplicateWarning(null)}
                  className="rounded-md border border-zinc-700 px-2.5 py-1 text-zinc-300 hover:bg-zinc-800"
                >
                  Edit Link
                </button>
                <button
                  type="button"
                  disabled={disabled || submitting}
                  onClick={saveSinglePosting}
                  className="rounded-md bg-amber-400 px-2.5 py-1 font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
                >
                  Save Anyway
                </button>
              </div>
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2">
            {isEditing && onCancelEdit ? (
              <button
                type="button"
                onClick={onCancelEdit}
                className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
              >
                Cancel
              </button>
            ) : null}
            <button
              type="submit"
              disabled={disabled || submitting}
              className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting
                ? "Saving..."
                : isEditing
                ? "Save Changes"
                : "Add Posting"}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleBulkSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Paste Multiple Postings (one per line)
              </label>
              <textarea
                rows={4}
                value={bulkText}
                onChange={(e) => {
                  setBulkText(e.target.value);
                  setBulkDuplicateUrls([]);
                  setError(null);
                }}
                className={inputClass}
              />
            </div>
            <div className="flex flex-col justify-between gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">
                  Digest Source (applied to batch)
                </label>
                <input
                  type="text"
                  value={bulkSource}
                  onChange={(e) => setBulkSource(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-400">
                Detected{" "}
                <span className="font-semibold text-amber-400">
                  {parsedDrafts.length}
                </span>{" "}
                posting{parsedDrafts.length === 1 ? "" : "s"}
              </div>
            </div>
          </div>

          {bulkDuplicateUrls.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-200">
              <span>
                {bulkDuplicateUrls.length} link
                {bulkDuplicateUrls.length === 1 ? "" : "s"} already exist in
                postings or applications.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={disabled || submitting}
                  onClick={() => saveBulkPostings(true)}
                  className="rounded-md border border-amber-400/50 px-2.5 py-1 font-medium text-amber-300 hover:bg-amber-400/10 disabled:opacity-50"
                >
                  Skip Duplicates
                </button>
                <button
                  type="button"
                  disabled={disabled || submitting}
                  onClick={() => saveBulkPostings(false)}
                  className="rounded-md bg-amber-400 px-2.5 py-1 font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
                >
                  Add All Anyway
                </button>
              </div>
            </div>
          ) : null}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={disabled || submitting}
              className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting
                ? "Importing..."
                : `Import ${parsedDrafts.length} Posting${
                    parsedDrafts.length === 1 ? "" : "s"
                  }`}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
