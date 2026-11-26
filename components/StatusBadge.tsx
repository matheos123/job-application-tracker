import {
  APPLICATION_STATUS_LABELS,
  COMPANY_STATUS_LABELS,
  POSTING_STATE_LABELS,
} from "@/lib/tracker-utils";
import type {
  ApplicationStatus,
  CompanyStatus,
  PostingState,
} from "@/types/tracker";

const APPLICATION_STATUS_CLASSES: Record<ApplicationStatus, string> = {
  applied: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  screening: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  interview: "bg-violet-500/15 text-violet-300 border-violet-500/30",
  offer: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  rejected: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  ghosted: "bg-zinc-800 text-zinc-400 border-zinc-700",
  withdrawn: "bg-orange-500/15 text-orange-300 border-orange-500/30",
};

const POSTING_STATE_CLASSES: Record<PostingState, string> = {
  new: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  applied: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  skipped: "bg-zinc-800 text-zinc-400 border-zinc-700",
};

const COMPANY_STATUS_CLASSES: Record<CompanyStatus, string> = {
  checked_today: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  unchecked: "bg-zinc-800 text-zinc-300 border-zinc-700",
};

type StatusBadgeProps =
  | { kind: "application"; value: ApplicationStatus }
  | { kind: "posting"; value: PostingState }
  | { kind: "company"; value: CompanyStatus };

export function StatusBadge(props: StatusBadgeProps) {
  let label = "";
  let colorClass = "";

  if (props.kind === "application") {
    label = APPLICATION_STATUS_LABELS[props.value];
    colorClass = APPLICATION_STATUS_CLASSES[props.value];
  } else if (props.kind === "posting") {
    label = POSTING_STATE_LABELS[props.value];
    colorClass = POSTING_STATE_CLASSES[props.value];
  } else {
    label = COMPANY_STATUS_LABELS[props.value];
    colorClass = COMPANY_STATUS_CLASSES[props.value];
  }

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${colorClass}`}
    >
      {label}
    </span>
  );
}
