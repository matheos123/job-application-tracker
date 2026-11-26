import type {
  Application,
  ApplicationStatus,
  Company,
  CompanyStatus,
  ParsedPostingDraft,
  Posting,
  PostingState,
} from "@/types/tracker";

export const DAY_MS = 86_400_000;

export const POSTING_STATE_LABELS: Record<PostingState, string> = {
  new: "New",
  applied: "Applied",
  skipped: "Skipped",
};

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  applied: "Applied",
  screening: "Screening",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
  ghosted: "Ghosted",
  withdrawn: "Withdrawn",
};

export const COMPANY_STATUS_LABELS: Record<CompanyStatus, string> = {
  unchecked: "Unchecked",
  checked_today: "Checked Today",
};

const ACTIVE_APPLICATION_STATUSES = new Set<ApplicationStatus>([
  "applied",
  "screening",
  "interview",
]);

const PROGRESSED_STATUSES = new Set<ApplicationStatus>([
  "screening",
  "interview",
  "offer",
]);

const RESPONSE_STATUSES = new Set<ApplicationStatus>([
  "screening",
  "interview",
  "offer",
  "rejected",
]);

export function sanitizeHttpsUrl(raw?: string): string | undefined {
  if (!raw) {
    return undefined;
  }
  const trimmed = raw.trim();
  if (!trimmed.startsWith("https://")) {
    return undefined;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" || !parsed.hostname) {
      return undefined;
    }
    return trimmed;
  } catch {
    return undefined;
  }
}

export function isHttpsUrlValidOrEmpty(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) {
    return true;
  }
  return sanitizeHttpsUrl(trimmed) !== undefined;
}

export function normalizeUrlForComparison(raw?: string): string | undefined {
  const sanitized = sanitizeHttpsUrl(raw);
  if (!sanitized) {
    return undefined;
  }
  try {
    const parsed = new URL(sanitized);
    const pathname =
      parsed.pathname.length > 1
        ? parsed.pathname.replace(/\/+$/, "")
        : parsed.pathname;
    return `https://${parsed.hostname.toLowerCase()}${pathname}${parsed.search}`;
  } catch {
    return sanitized.toLowerCase();
  }
}

export function findDuplicateUrlMatch(
  rawUrl: string,
  postings: Posting[],
  applications: Application[],
  excludePostingId?: string
): { posting?: Posting; application?: Application } | null {
  const normalizedTarget = normalizeUrlForComparison(rawUrl);
  if (!normalizedTarget) {
    return null;
  }

  const matchingPosting = postings.find(
    (posting) =>
      posting.id !== excludePostingId &&
      normalizeUrlForComparison(posting.url) === normalizedTarget
  );
  const matchingApplication = applications.find(
    (application) =>
      normalizeUrlForComparison(application.jobUrl) === normalizedTarget
  );

  if (!matchingPosting && !matchingApplication) {
    return null;
  }

  return {
    posting: matchingPosting,
    application: matchingApplication,
  };
}

function splitTitleAndCompany(text: string): {
  title: string;
  company?: string;
} {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) {
    return { title: "" };
  }

  const separators = [/\s+\|\s+/, /\s+[-–—]\s+/, /\s+(?:at|@)\s+/i];

  for (const separator of separators) {
    const parts = cleaned
      .split(separator)
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      return {
        title: parts[0],
        company: parts[1],
      };
    }
  }

  return { title: cleaned };
}

export function parseBulkPostings(rawText: string): ParsedPostingDraft[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const drafts: ParsedPostingDraft[] = [];

  for (const line of lines) {
    const urlMatch = line.match(/https?:\/\/\S+/i);
    let url: string | undefined;
    let remainingText = line;

    if (urlMatch) {
      const rawMatchedUrl = urlMatch[0].replace(/[),.;\]]+$/, "");
      url = sanitizeHttpsUrl(rawMatchedUrl);
      remainingText = line
        .replace(urlMatch[0], " ")
        .replace(/^[\s\-–—|•*]+|[\s\-–—|]+$/g, "");
    }

    const { title, company } = splitTitleAndCompany(remainingText);
    if (!title && !url) {
      continue;
    }

    drafts.push({
      title,
      company,
      url,
    });
  }

  return drafts;
}

export function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(timestamp));
}

export function toDateInputValue(timestamp: number): string {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function fromDateInputValue(value: string): number {
  if (!value) {
    return Date.now();
  }
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) {
    return Date.now();
  }
  return new Date(year, month - 1, day).getTime();
}

export function isSameLocalDay(a: number, b = Date.now()): boolean {
  const dateA = new Date(a);
  const dateB = new Date(b);
  return (
    dateA.getFullYear() === dateB.getFullYear() &&
    dateA.getMonth() === dateB.getMonth() &&
    dateA.getDate() === dateB.getDate()
  );
}

export function getEffectiveCompanyStatus(
  company: Company,
  now = Date.now()
): CompanyStatus {
  if (
    company.status === "checked_today" &&
    company.lastCheckedAt &&
    isSameLocalDay(company.lastCheckedAt, now)
  ) {
    return "checked_today";
  }
  return "unchecked";
}

export function getDaysSince(timestamp: number, now = Date.now()): number {
  return Math.max(0, Math.floor((now - timestamp) / DAY_MS));
}

export function getLatestStatusAt(application: Application): number {
  if (application.statusHistory.length === 0) {
    return application.updatedAt || application.appliedAt;
  }
  return application.statusHistory.reduce(
    (latest, entry) => (entry.at > latest ? entry.at : latest),
    application.statusHistory[0].at
  );
}

export function isStaleApplication(
  application: Application,
  thresholdDays = 7,
  now = Date.now()
): boolean {
  if (application.status !== "applied" && application.status !== "screening") {
    return false;
  }
  const lastActivityAt = Math.max(
    getLatestStatusAt(application),
    application.updatedAt
  );
  return getDaysSince(lastActivityAt, now) >= thresholdDays;
}

export interface StageDuration {
  status: ApplicationStatus;
  enteredAt: number;
  days: number;
}

export function getStageDurations(
  application: Application,
  now = Date.now()
): StageDuration[] {
  const sorted = [...application.statusHistory].sort((a, b) => a.at - b.at);
  if (sorted.length === 0) {
    return [
      {
        status: application.status,
        enteredAt: application.appliedAt,
        days: getDaysSince(application.appliedAt, now),
      },
    ];
  }

  return sorted.map((entry, index) => {
    const nextAt = index < sorted.length - 1 ? sorted[index + 1].at : now;
    const days = Math.max(0, Math.floor((nextAt - entry.at) / DAY_MS));
    return {
      status: entry.status,
      enteredAt: entry.at,
      days,
    };
  });
}

export interface DashboardSummary {
  total: number;
  active: number;
  interviews: number;
  offers: number;
  rejectedOrGhosted: number;
}

export function computeDashboardSummary(
  applications: Application[]
): DashboardSummary {
  let active = 0;
  let interviews = 0;
  let offers = 0;
  let rejectedOrGhosted = 0;

  for (const application of applications) {
    if (ACTIVE_APPLICATION_STATUSES.has(application.status)) {
      active += 1;
    }
    if (application.status === "interview") {
      interviews += 1;
    }
    if (application.status === "offer") {
      offers += 1;
    }
    if (
      application.status === "rejected" ||
      application.status === "ghosted"
    ) {
      rejectedOrGhosted += 1;
    }
  }

  return {
    total: applications.length,
    active,
    interviews,
    offers,
    rejectedOrGhosted,
  };
}

export interface WeeklyApplicationCount {
  weekStart: number;
  label: string;
  count: number;
}

function getWeekStart(timestamp: number): number {
  const date = new Date(timestamp);
  const day = date.getDay();
  const diffToMonday = day === 0 ? 6 : day - 1;
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - diffToMonday);
  return date.getTime();
}

export function computeWeeklyApplications(
  applications: Application[],
  weeks = 8,
  now = Date.now()
): WeeklyApplicationCount[] {
  const currentWeekStart = getWeekStart(now);
  const buckets: WeeklyApplicationCount[] = [];
  const indexByWeekStart = new Map<number, number>();
  const formatter = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  });

  for (let i = weeks - 1; i >= 0; i -= 1) {
    const startDate = new Date(currentWeekStart);
    startDate.setDate(startDate.getDate() - i * 7);
    const weekStart = startDate.getTime();
    indexByWeekStart.set(weekStart, buckets.length);
    buckets.push({
      weekStart,
      label: formatter.format(startDate),
      count: 0,
    });
  }

  for (const application of applications) {
    const bucketIndex = indexByWeekStart.get(getWeekStart(application.appliedAt));
    if (bucketIndex !== undefined) {
      buckets[bucketIndex].count += 1;
    }
  }

  return buckets;
}

export interface SourceStat {
  source: string;
  total: number;
  progressed: number;
  sharePercent: number;
}

function didReachScreeningOrBeyond(application: Application): boolean {
  if (PROGRESSED_STATUSES.has(application.status)) {
    return true;
  }
  return application.statusHistory.some((entry) =>
    PROGRESSED_STATUSES.has(entry.status)
  );
}

function buildSourceStatsList(
  counts: Map<string, { total: number; progressed: number }>
): SourceStat[] {
  return Array.from(counts.entries())
    .map(([source, { total, progressed }]) => ({
      source,
      total,
      progressed,
      sharePercent: total > 0 ? Math.round((progressed / total) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total || b.sharePercent - a.sharePercent);
}

export function computeSourceBreakdown(
  applications: Application[],
  postings: Posting[]
): {
  digestSources: SourceStat[];
  appliedViaSources: SourceStat[];
} {
  const postingById = new Map(postings.map((posting) => [posting.id, posting]));
  const digestCounts = new Map<string, { total: number; progressed: number }>();
  const appliedViaCounts = new Map<
    string,
    { total: number; progressed: number }
  >();

  for (const application of applications) {
    const progressed = didReachScreeningOrBeyond(application);

    const appliedVia = application.appliedVia?.trim() || "Unspecified";
    const viaBucket = appliedViaCounts.get(appliedVia) ?? {
      total: 0,
      progressed: 0,
    };
    viaBucket.total += 1;
    if (progressed) {
      viaBucket.progressed += 1;
    }
    appliedViaCounts.set(appliedVia, viaBucket);

    if (application.postingId) {
      const originPosting = postingById.get(application.postingId);
      const digestSource = originPosting?.digestSource?.trim();
      if (digestSource) {
        const digestBucket = digestCounts.get(digestSource) ?? {
          total: 0,
          progressed: 0,
        };
        digestBucket.total += 1;
        if (progressed) {
          digestBucket.progressed += 1;
        }
        digestCounts.set(digestSource, digestBucket);
      }
    }
  }

  return {
    digestSources: buildSourceStatsList(digestCounts),
    appliedViaSources: buildSourceStatsList(appliedViaCounts),
  };
}

export function computeAverageDaysToFirstResponse(
  applications: Application[]
): number | null {
  let totalDays = 0;
  let respondedCount = 0;

  for (const application of applications) {
    const sorted = [...application.statusHistory].sort((a, b) => a.at - b.at);
    const firstResponse = sorted.find((entry) =>
      RESPONSE_STATUSES.has(entry.status)
    );
    if (!firstResponse) {
      continue;
    }
    const diffDays = Math.max(
      0,
      (firstResponse.at - application.appliedAt) / DAY_MS
    );
    totalDays += diffDays;
    respondedCount += 1;
  }

  if (respondedCount === 0) {
    return null;
  }

  return Math.round((totalDays / respondedCount) * 10) / 10;
}
