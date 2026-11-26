"use client";

import { useState, type SubmitEvent } from "react";
import {
  convertPostingToApplication,
  createApplication,
  updateApplication,
  updateApplicationStatus,
} from "@/lib/firestore-service";
import {
  APPLICATION_STATUS_LABELS,
  fromDateInputValue,
  isHttpsUrlValidOrEmpty,
  sanitizeHttpsUrl,
  toDateInputValue,
} from "@/lib/tracker-utils";
import {
  APPLICATION_STATUSES,
  EMPLOYMENT_TYPES,
  type Application,
  type ApplicationStatus,
  type EmploymentType,
  type Posting,
} from "@/types/tracker";

interface ApplicationFormModalProps {
  isOpen: boolean;
  editingApplication?: Application | null;
  convertingPosting?: Posting | null;
  onClose: () => void;
  disabled?: boolean;
}

export function ApplicationFormModal({
  isOpen,
  editingApplication,
  convertingPosting,
  onClose,
  disabled = false,
}: ApplicationFormModalProps) {
  const [company, setCompany] = useState(
    editingApplication?.company ?? convertingPosting?.company ?? ""
  );
  const [position, setPosition] = useState(
    editingApplication?.position ?? convertingPosting?.title ?? ""
  );
  const [appliedDate, setAppliedDate] = useState(() =>
    toDateInputValue(editingApplication?.appliedAt ?? Date.now())
  );
  const [appliedVia, setAppliedVia] = useState(
    editingApplication?.appliedVia ?? convertingPosting?.digestSource ?? ""
  );
  const [jobUrl, setJobUrl] = useState(
    editingApplication?.jobUrl ?? convertingPosting?.url ?? ""
  );
  const [status, setStatus] = useState<ApplicationStatus>(
    editingApplication?.status ?? "applied"
  );
  const [notes, setNotes] = useState(editingApplication?.notes ?? "");
  const [contactName, setContactName] = useState(
    editingApplication?.contactName ?? ""
  );
  const [contactEmail, setContactEmail] = useState(
    editingApplication?.contactEmail ?? ""
  );
  const [followUpDate, setFollowUpDate] = useState(
    editingApplication?.followUpAt
      ? toDateInputValue(editingApplication.followUpAt)
      : ""
  );
  const [salaryRange, setSalaryRange] = useState(
    editingApplication?.salaryRange ?? ""
  );
  const [employmentType, setEmploymentType] = useState<EmploymentType | "">(
    editingApplication?.employmentType ?? ""
  );

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) {
    return null;
  }

  const isEditing = Boolean(editingApplication);
  const isConverting = Boolean(convertingPosting);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!company.trim()) {
      setError("Company is required.");
      return;
    }
    if (!position.trim()) {
      setError("Position is required.");
      return;
    }
    if (!isHttpsUrlValidOrEmpty(jobUrl)) {
      setError("Job link must start with https:// and be a valid URL.");
      return;
    }

    setSubmitting(true);
    try {
      const appliedAt = fromDateInputValue(appliedDate);
      const followUpAt = followUpDate
        ? fromDateInputValue(followUpDate)
        : undefined;
      const safeJobUrl = sanitizeHttpsUrl(jobUrl);
      const safeEmploymentType =
        employmentType === "full-time" || employmentType === "contract"
          ? employmentType
          : undefined;

      if (convertingPosting) {
        await convertPostingToApplication(convertingPosting.id, {
          company,
          position,
          appliedAt,
          appliedVia,
          jobUrl: safeJobUrl,
          status,
          notes,
          postingId: convertingPosting.id,
          contactName,
          contactEmail,
          followUpAt,
          salaryRange,
          employmentType: safeEmploymentType,
        });
      } else if (editingApplication) {
        await updateApplication(editingApplication.id, {
          company,
          position,
          appliedAt,
          appliedVia,
          jobUrl: safeJobUrl ?? "",
          notes,
          contactName,
          contactEmail,
          followUpAt,
          salaryRange,
          employmentType: safeEmploymentType,
        });
        if (status !== editingApplication.status) {
          await updateApplicationStatus(editingApplication, status);
        }
      } else {
        await createApplication({
          company,
          position,
          appliedAt,
          appliedVia,
          jobUrl: safeJobUrl,
          status,
          notes,
          contactName,
          contactEmail,
          followUpAt,
          salaryRange,
          employmentType: safeEmploymentType,
        });
      }

      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save application."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none transition focus:border-amber-400";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-zinc-100">
              {isConverting
                ? "Convert Posting to Application"
                : isEditing
                ? "Edit Application"
                : "New Application"}
            </h2>
            {convertingPosting?.digestSource ? (
              <p className="mt-1 text-xs text-amber-300">
                Origin digest: {convertingPosting.digestSource}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-800 px-2.5 py-1 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
          >
            Close
          </button>
        </div>

        {error ? (
          <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Company *
              </label>
              <input
                type="text"
                required
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Position *
              </label>
              <input
                type="text"
                required
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Date Applied *
              </label>
              <input
                type="date"
                required
                value={appliedDate}
                onChange={(e) => setAppliedDate(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
                className={inputClass}
              >
                {APPLICATION_STATUSES.map((item) => (
                  <option key={item} value={item}>
                    {APPLICATION_STATUS_LABELS[item]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Applied Via
              </label>
              <input
                type="text"
                value={appliedVia}
                onChange={(e) => setAppliedVia(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Job Link (https://)
              </label>
              <input
                type="url"
                value={jobUrl}
                onChange={(e) => setJobUrl(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid gap-3 border-t border-zinc-800 pt-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Contact Name
              </label>
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Contact Email
              </label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Follow-Up Date
              </label>
              <input
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Salary / Rate Range
              </label>
              <input
                type="text"
                value={salaryRange}
                onChange={(e) => setSalaryRange(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Employment Type
              </label>
              <select
                value={employmentType}
                onChange={(e) =>
                  setEmploymentType(e.target.value as EmploymentType | "")
                }
                className={inputClass}
              >
                <option value="">Unspecified</option>
                {EMPLOYMENT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type === "full-time" ? "Full-time" : "Contract"}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Notes
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-zinc-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={disabled || submitting}
              className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting
                ? "Saving..."
                : isConverting
                ? "Save & Mark Applied"
                : isEditing
                ? "Save Changes"
                : "Create Application"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
