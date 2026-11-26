export const POSTING_STATES = ["new", "applied", "skipped"] as const;
export type PostingState = (typeof POSTING_STATES)[number];

export const APPLICATION_STATUSES = [
  "applied",
  "screening",
  "interview",
  "offer",
  "rejected",
  "ghosted",
  "withdrawn",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const EMPLOYMENT_TYPES = ["full-time", "contract"] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const COMPANY_STATUSES = ["unchecked", "checked_today"] as const;
export type CompanyStatus = (typeof COMPANY_STATUSES)[number];

export interface StatusHistoryEntry {
  status: ApplicationStatus;
  at: number;
}

export interface Posting {
  id: string;
  title: string;
  company?: string;
  url?: string;
  digestSource?: string;
  receivedAt: number;
  state: PostingState;
  applicationId?: string;
  createdAt: number;
}

export interface Application {
  id: string;
  company: string;
  position: string;
  appliedAt: number;
  appliedVia?: string;
  jobUrl?: string;
  status: ApplicationStatus;
  statusHistory: StatusHistoryEntry[];
  notes?: string;
  postingId?: string;
  contactName?: string;
  contactEmail?: string;
  followUpAt?: number;
  salaryRange?: string;
  employmentType?: EmploymentType;
  createdAt: number;
  updatedAt: number;
}

export interface Company {
  id: string;
  name: string;
  careersUrl?: string;
  status: CompanyStatus;
  lastCheckedAt?: number;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface CreatePostingInput {
  title: string;
  company?: string;
  url?: string;
  digestSource?: string;
  receivedAt?: number;
}

export interface UpdatePostingInput {
  title?: string;
  company?: string;
  url?: string;
  digestSource?: string;
  state?: PostingState;
}

export interface CreateApplicationInput {
  company: string;
  position: string;
  appliedAt: number;
  appliedVia?: string;
  jobUrl?: string;
  status?: ApplicationStatus;
  notes?: string;
  postingId?: string;
  contactName?: string;
  contactEmail?: string;
  followUpAt?: number;
  salaryRange?: string;
  employmentType?: EmploymentType;
}

export interface UpdateApplicationInput {
  company?: string;
  position?: string;
  appliedAt?: number;
  appliedVia?: string;
  jobUrl?: string;
  status?: ApplicationStatus;
  notes?: string;
  contactName?: string;
  contactEmail?: string;
  followUpAt?: number;
  salaryRange?: string;
  employmentType?: EmploymentType;
}

export interface CreateCompanyInput {
  name: string;
  careersUrl?: string;
  status?: CompanyStatus;
  notes?: string;
}

export interface UpdateCompanyInput {
  name?: string;
  careersUrl?: string;
  status?: CompanyStatus;
  lastCheckedAt?: number;
  notes?: string;
}

export interface ParsedPostingDraft {
  title: string;
  company?: string;
  url?: string;
}
