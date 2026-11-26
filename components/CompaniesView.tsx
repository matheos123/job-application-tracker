"use client";

import { useMemo, useState, type SubmitEvent } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import {
  addCompany,
  deleteCompany,
  setCompanyCheckStatus,
  updateCompany,
} from "@/lib/firestore-service";
import {
  formatDate,
  getEffectiveCompanyStatus,
  isHttpsUrlValidOrEmpty,
  sanitizeHttpsUrl,
} from "@/lib/tracker-utils";
import type { Company, CompanyStatus } from "@/types/tracker";

interface CompaniesViewProps {
  companies: Company[];
  disabled?: boolean;
}

type CompanyFilter = CompanyStatus | "all";
type SortOption = "name" | "unchecked_first" | "recent_checked";

export function CompaniesView({
  companies,
  disabled = false,
}: CompaniesViewProps) {
  const [now] = useState(() => Date.now());

  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const [name, setName] = useState("");
  const [careersUrl, setCareersUrl] = useState("");
  const [notes, setNotes] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<CompanyFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("unchecked_first");

  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const counts = useMemo(() => {
    let checkedToday = 0;
    let unchecked = 0;
    for (const company of companies) {
      if (getEffectiveCompanyStatus(company, now) === "checked_today") {
        checkedToday += 1;
      } else {
        unchecked += 1;
      }
    }
    return {
      all: companies.length,
      checked_today: checkedToday,
      unchecked,
    };
  }, [companies, now]);

  const visibleCompanies = useMemo(() => {
    const queryLower = searchQuery.trim().toLowerCase();
    const filtered = companies.filter((company) => {
      const effectiveStatus = getEffectiveCompanyStatus(company, now);
      if (statusFilter !== "all" && effectiveStatus !== statusFilter) {
        return false;
      }
      if (!queryLower) {
        return true;
      }
      const haystack = [company.name, company.notes ?? "", company.careersUrl ?? ""]
        .join(" ")
        .toLowerCase();
      return haystack.includes(queryLower);
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "unchecked_first") {
        const statusA = getEffectiveCompanyStatus(a, now);
        const statusB = getEffectiveCompanyStatus(b, now);
        if (statusA !== statusB) {
          return statusA === "unchecked" ? -1 : 1;
        }
        return a.name.localeCompare(b.name);
      }
      if (sortBy === "recent_checked") {
        return (b.lastCheckedAt ?? 0) - (a.lastCheckedAt ?? 0);
      }
      return a.name.localeCompare(b.name);
    });
  }, [companies, searchQuery, statusFilter, sortBy, now]);

  function resetForm() {
    setEditingCompany(null);
    setName("");
    setCareersUrl("");
    setNotes("");
    setFormError(null);
  }

  function startEdit(company: Company) {
    setEditingCompany(company);
    setName(company.name);
    setCareersUrl(company.careersUrl ?? "");
    setNotes(company.notes ?? "");
    setFormError(null);
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (!name.trim()) {
      setFormError("Company name is required.");
      return;
    }
    if (!isHttpsUrlValidOrEmpty(careersUrl)) {
      setFormError("Careers link must start with https:// and be a valid URL.");
      return;
    }

    setSubmitting(true);
    try {
      const safeUrl = sanitizeHttpsUrl(careersUrl);
      if (editingCompany) {
        await updateCompany(editingCompany.id, {
          name,
          careersUrl: safeUrl ?? "",
          notes,
        });
      } else {
        await addCompany({
          name,
          careersUrl: safeUrl,
          notes,
        });
      }
      resetForm();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to save company."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleStatus(company: Company) {
    const current = getEffectiveCompanyStatus(company, now);
    const next: CompanyStatus =
      current === "checked_today" ? "unchecked" : "checked_today";
    setBusyId(company.id);
    setActionError(null);
    try {
      await setCompanyCheckStatus(company.id, next);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to update company status."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(companyId: string) {
    setBusyId(companyId);
    setActionError(null);
    try {
      await deleteCompany(companyId);
      if (editingCompany?.id === companyId) {
        resetForm();
      }
      setConfirmDeleteId(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to delete company."
      );
    } finally {
      setBusyId(null);
    }
  }

  const inputClass =
    "w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none transition focus:border-amber-400";

  const filterTabs: Array<{ value: CompanyFilter; label: string }> = [
    { value: "all", label: "All" },
    { value: "unchecked", label: "Unchecked" },
    { value: "checked_today", label: "Checked Today" },
  ];

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-5">
        <h2 className="mb-4 text-base font-semibold text-zinc-100">
          {editingCompany ? "Edit Software Company" : "Save Software Company"}
        </h2>

        {formError ? (
          <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {formError}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Company Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Careers Link (https://)
              </label>
              <input
                type="url"
                value={careersUrl}
                onChange={(e) => setCareersUrl(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Notes
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            {editingCompany ? (
              <button
                type="button"
                onClick={resetForm}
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
                : editingCompany
                ? "Save Changes"
                : "Save Company"}
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {filterTabs.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  statusFilter === tab.value
                    ? "border-amber-400 bg-amber-400 text-zinc-950"
                    : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] ${
                    statusFilter === tab.value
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
            Showing {visibleCompanies.length} of {companies.length}
          </span>
        </div>

        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Search
            </label>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Sort By
            </label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className={inputClass}
            >
              <option value="unchecked_first">Unchecked First</option>
              <option value="name">Name (A-Z)</option>
              <option value="recent_checked">Recently Checked</option>
            </select>
          </div>
        </div>

        {actionError ? (
          <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {actionError}
          </div>
        ) : null}

        {visibleCompanies.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-800 py-10 text-center text-sm text-zinc-500">
            No companies match the current filter.
          </div>
        ) : (
          <div className="divide-y divide-zinc-800/80">
            {visibleCompanies.map((company) => {
              const effectiveStatus = getEffectiveCompanyStatus(company, now);
              const safeUrl = sanitizeHttpsUrl(company.careersUrl);
              const isBusy = busyId === company.id;
              const isConfirmingDelete = confirmDeleteId === company.id;

              return (
                <article
                  key={company.id}
                  className="flex flex-col justify-between gap-4 py-4 first:pt-1 last:pb-1 md:flex-row md:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-zinc-100">
                        {company.name}
                      </h3>
                      <StatusBadge kind="company" value={effectiveStatus} />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
                      {company.lastCheckedAt ? (
                        <span>
                          Last checked: {formatDate(company.lastCheckedAt)}
                        </span>
                      ) : (
                        <span>Not checked yet</span>
                      )}
                      {company.notes ? (
                        <span className="text-zinc-300">{company.notes}</span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={disabled || isBusy}
                      onClick={() => handleToggleStatus(company)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                        effectiveStatus === "checked_today"
                          ? "border border-zinc-700 text-zinc-300 hover:bg-zinc-800"
                          : "bg-amber-400 text-zinc-950 hover:bg-amber-300"
                      }`}
                    >
                      {effectiveStatus === "checked_today"
                        ? "Mark Unchecked"
                        : "Mark Checked Today"}
                    </button>

                    {safeUrl ? (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-amber-400/50 hover:text-amber-300"
                      >
                        Careers Page
                      </a>
                    ) : null}

                    <button
                      type="button"
                      disabled={disabled || isBusy}
                      onClick={() => startEdit(company)}
                      className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-50"
                    >
                      Edit
                    </button>

                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={disabled || isBusy}
                          onClick={() => handleDelete(company.id)}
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
                        onClick={() => setConfirmDeleteId(company.id)}
                        className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-rose-500/40 hover:text-rose-300 disabled:opacity-50"
                      >
                        Delete
                      </button>
                    )}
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
