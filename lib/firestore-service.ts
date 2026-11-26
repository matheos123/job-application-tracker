import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  onSnapshot,
  orderBy,
  query,
  Timestamp,
  updateDoc,
  writeBatch,
  type DocumentData,
  type OrderByDirection,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { db, requireDb } from "@/lib/firebase";
import { sanitizeHttpsUrl } from "@/lib/tracker-utils";
import type {
  Application,
  ApplicationStatus,
  Company,
  CompanyStatus,
  CreateApplicationInput,
  CreateCompanyInput,
  CreatePostingInput,
  ParsedPostingDraft,
  Posting,
  PostingState,
  StatusHistoryEntry,
  UpdateApplicationInput,
  UpdateCompanyInput,
  UpdatePostingInput,
} from "@/types/tracker";

const POSTINGS_COLLECTION = "postings";
const APPLICATIONS_COLLECTION = "applications";
const COMPANIES_COLLECTION = "companies";

function toMillis(value: unknown, fallback: number): number {
  if (value instanceof Timestamp) {
    return value.toMillis();
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (value instanceof Date) {
    return value.getTime();
  }
  if (
    value &&
    typeof value === "object" &&
    "toMillis" in value &&
    typeof (value as { toMillis: unknown }).toMillis === "function"
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return fallback;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value
    : undefined;
}

function optionalTimestamp(value: unknown): number | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  return toMillis(value, 0) || undefined;
}

function compactObject(record: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (value !== undefined) {
      result[key] = value;
    }
  }
  return result;
}

function serializeOptionalStringUpdate(
  target: Record<string, unknown>,
  key: string,
  value: string | undefined
) {
  const trimmed = value?.trim();
  target[key] = trimmed ? trimmed : deleteField();
}

function mapDocToPosting(snapshot: QueryDocumentSnapshot<DocumentData>): Posting {
  const data = snapshot.data();
  const now = Date.now();
  const createdAt = toMillis(data.createdAt, now);
  return {
    id: snapshot.id,
    title: typeof data.title === "string" ? data.title : "",
    company: optionalString(data.company),
    url: sanitizeHttpsUrl(optionalString(data.url)),
    digestSource: optionalString(data.digestSource),
    receivedAt: toMillis(data.receivedAt, createdAt),
    state:
      data.state === "applied" || data.state === "skipped"
        ? data.state
        : "new",
    applicationId: optionalString(data.applicationId),
    createdAt,
  };
}

function mapStatusHistory(
  raw: unknown,
  fallbackStatus: ApplicationStatus,
  fallbackAt: number
): StatusHistoryEntry[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return [{ status: fallbackStatus, at: fallbackAt }];
  }
  return raw
    .filter(
      (entry): entry is { status: ApplicationStatus; at: unknown } =>
        Boolean(entry && typeof entry === "object" && "status" in entry)
    )
    .map((entry) => ({
      status: entry.status,
      at: toMillis(entry.at, fallbackAt),
    }));
}

function mapDocToApplication(
  snapshot: QueryDocumentSnapshot<DocumentData>
): Application {
  const data = snapshot.data();
  const now = Date.now();
  const createdAt = toMillis(data.createdAt, now);
  const appliedAt = toMillis(data.appliedAt, createdAt);
  const status: ApplicationStatus =
    typeof data.status === "string"
      ? (data.status as ApplicationStatus)
      : "applied";

  return {
    id: snapshot.id,
    company: typeof data.company === "string" ? data.company : "",
    position: typeof data.position === "string" ? data.position : "",
    appliedAt,
    appliedVia: optionalString(data.appliedVia),
    jobUrl: sanitizeHttpsUrl(optionalString(data.jobUrl)),
    status,
    statusHistory: mapStatusHistory(data.statusHistory, status, appliedAt),
    notes: optionalString(data.notes),
    postingId: optionalString(data.postingId),
    contactName: optionalString(data.contactName),
    contactEmail: optionalString(data.contactEmail),
    followUpAt: optionalTimestamp(data.followUpAt),
    salaryRange: optionalString(data.salaryRange),
    employmentType:
      data.employmentType === "full-time" || data.employmentType === "contract"
        ? data.employmentType
        : undefined,
    createdAt,
    updatedAt: toMillis(data.updatedAt, createdAt),
  };
}

function mapDocToCompany(snapshot: QueryDocumentSnapshot<DocumentData>): Company {
  const data = snapshot.data();
  const now = Date.now();
  const createdAt = toMillis(data.createdAt, now);
  return {
    id: snapshot.id,
    name: typeof data.name === "string" ? data.name : "",
    careersUrl: sanitizeHttpsUrl(optionalString(data.careersUrl)),
    status: data.status === "checked_today" ? "checked_today" : "unchecked",
    lastCheckedAt: optionalTimestamp(data.lastCheckedAt),
    notes: optionalString(data.notes),
    createdAt,
    updatedAt: toMillis(data.updatedAt, createdAt),
  };
}

function subscribeCollection<T>(
  collectionName: string,
  orderField: string,
  direction: OrderByDirection,
  mapper: (snapshot: QueryDocumentSnapshot<DocumentData>) => T,
  onData: (items: T[]) => void,
  onError?: (error: Error) => void
): () => void {
  if (!db) {
    onData([]);
    return () => {};
  }
  const collectionQuery = query(
    collection(db, collectionName),
    orderBy(orderField, direction)
  );
  return onSnapshot(
    collectionQuery,
    (snapshot) => {
      onData(snapshot.docs.map(mapper));
    },
    (error) => {
      if (onError) {
        onError(error);
      }
    }
  );
}

export function subscribePostings(
  onData: (postings: Posting[]) => void,
  onError?: (error: Error) => void
): () => void {
  return subscribeCollection(
    POSTINGS_COLLECTION,
    "receivedAt",
    "desc",
    mapDocToPosting,
    onData,
    onError
  );
}

export function subscribeApplications(
  onData: (applications: Application[]) => void,
  onError?: (error: Error) => void
): () => void {
  return subscribeCollection(
    APPLICATIONS_COLLECTION,
    "appliedAt",
    "desc",
    mapDocToApplication,
    onData,
    onError
  );
}

export function subscribeCompanies(
  onData: (companies: Company[]) => void,
  onError?: (error: Error) => void
): () => void {
  return subscribeCollection(
    COMPANIES_COLLECTION,
    "name",
    "asc",
    mapDocToCompany,
    onData,
    onError
  );
}

export async function addPosting(input: CreatePostingInput): Promise<string> {
  const firestore = requireDb();
  const now = Date.now();
  const safeUrl = sanitizeHttpsUrl(input.url);
  const title = input.title.trim();
  if (!title && !safeUrl) {
    throw new Error("At least a title or a valid https:// link is required.");
  }
  const payload = compactObject({
    title,
    company: optionalString(input.company?.trim()),
    url: safeUrl,
    digestSource: optionalString(input.digestSource?.trim()),
    receivedAt: Timestamp.fromMillis(input.receivedAt ?? now),
    state: "new" as PostingState,
    createdAt: Timestamp.fromMillis(now),
  });
  const docRef = await addDoc(collection(firestore, POSTINGS_COLLECTION), payload);
  return docRef.id;
}

export async function addBulkPostings(
  drafts: ParsedPostingDraft[],
  digestSource?: string
): Promise<number> {
  const firestore = requireDb();
  const validDrafts = drafts.filter(
    (draft) => draft.title.trim() || sanitizeHttpsUrl(draft.url)
  );
  if (validDrafts.length === 0) {
    return 0;
  }

  const now = Date.now();
  const cleanedSource = optionalString(digestSource?.trim());
  const chunkSize = 400;

  for (let i = 0; i < validDrafts.length; i += chunkSize) {
    const chunk = validDrafts.slice(i, i + chunkSize);
    const batch = writeBatch(firestore);
    chunk.forEach((draft, offset) => {
      const docRef = doc(collection(firestore, POSTINGS_COLLECTION));
      const timestamp = Timestamp.fromMillis(now - (i + offset));
      batch.set(
        docRef,
        compactObject({
          title: draft.title.trim(),
          company: optionalString(draft.company?.trim()),
          url: sanitizeHttpsUrl(draft.url),
          digestSource: cleanedSource,
          receivedAt: timestamp,
          state: "new" as PostingState,
          createdAt: timestamp,
        })
      );
    });
    await batch.commit();
  }

  return validDrafts.length;
}

export async function updatePosting(
  postingId: string,
  input: UpdatePostingInput
): Promise<void> {
  const firestore = requireDb();
  const updateData: Record<string, unknown> = {};

  if ("title" in input && input.title !== undefined) {
    updateData.title = input.title.trim();
  }
  if ("company" in input) {
    serializeOptionalStringUpdate(updateData, "company", input.company);
  }
  if ("url" in input) {
    const safeUrl = sanitizeHttpsUrl(input.url);
    updateData.url = safeUrl ? safeUrl : deleteField();
  }
  if ("digestSource" in input) {
    serializeOptionalStringUpdate(
      updateData,
      "digestSource",
      input.digestSource
    );
  }
  if ("state" in input && input.state !== undefined) {
    updateData.state = input.state;
  }

  if (Object.keys(updateData).length === 0) {
    return;
  }

  await updateDoc(doc(firestore, POSTINGS_COLLECTION, postingId), updateData);
}

export async function setPostingState(
  postingId: string,
  state: PostingState
): Promise<void> {
  await updatePosting(postingId, { state });
}

function buildApplicationDocument(
  input: CreateApplicationInput,
  now: number
): Record<string, unknown> {
  const status: ApplicationStatus = input.status ?? "applied";
  const appliedAt = input.appliedAt || now;

  return compactObject({
    company: input.company.trim(),
    position: input.position.trim(),
    appliedAt: Timestamp.fromMillis(appliedAt),
    appliedVia: optionalString(input.appliedVia?.trim()),
    jobUrl: sanitizeHttpsUrl(input.jobUrl),
    status,
    statusHistory: [
      {
        status,
        at: Timestamp.fromMillis(appliedAt),
      },
    ],
    notes: optionalString(input.notes?.trim()),
    postingId: optionalString(input.postingId?.trim()),
    contactName: optionalString(input.contactName?.trim()),
    contactEmail: optionalString(input.contactEmail?.trim()),
    followUpAt:
      input.followUpAt !== undefined
        ? Timestamp.fromMillis(input.followUpAt)
        : undefined,
    salaryRange: optionalString(input.salaryRange?.trim()),
    employmentType: input.employmentType,
    createdAt: Timestamp.fromMillis(now),
    updatedAt: Timestamp.fromMillis(now),
  });
}

export async function createApplication(
  input: CreateApplicationInput
): Promise<string> {
  const firestore = requireDb();
  const payload = buildApplicationDocument(input, Date.now());
  const docRef = await addDoc(
    collection(firestore, APPLICATIONS_COLLECTION),
    payload
  );
  return docRef.id;
}

export async function convertPostingToApplication(
  postingId: string,
  input: CreateApplicationInput
): Promise<string> {
  const firestore = requireDb();
  const batch = writeBatch(firestore);
  const appRef = doc(collection(firestore, APPLICATIONS_COLLECTION));
  const postingRef = doc(firestore, POSTINGS_COLLECTION, postingId);

  const payload = buildApplicationDocument(
    {
      ...input,
      postingId,
    },
    Date.now()
  );

  batch.set(appRef, payload);
  batch.update(postingRef, {
    state: "applied" as PostingState,
    applicationId: appRef.id,
  });

  await batch.commit();
  return appRef.id;
}

export async function updateApplication(
  applicationId: string,
  input: UpdateApplicationInput
): Promise<void> {
  const firestore = requireDb();
  const updateData: Record<string, unknown> = {
    updatedAt: Timestamp.fromMillis(Date.now()),
  };

  if ("company" in input && input.company !== undefined) {
    updateData.company = input.company.trim();
  }
  if ("position" in input && input.position !== undefined) {
    updateData.position = input.position.trim();
  }
  if ("appliedAt" in input && input.appliedAt !== undefined) {
    updateData.appliedAt = Timestamp.fromMillis(input.appliedAt);
  }
  if ("appliedVia" in input) {
    serializeOptionalStringUpdate(updateData, "appliedVia", input.appliedVia);
  }
  if ("jobUrl" in input) {
    const safeUrl = sanitizeHttpsUrl(input.jobUrl);
    updateData.jobUrl = safeUrl ? safeUrl : deleteField();
  }
  if ("notes" in input) {
    serializeOptionalStringUpdate(updateData, "notes", input.notes);
  }
  if ("contactName" in input) {
    serializeOptionalStringUpdate(updateData, "contactName", input.contactName);
  }
  if ("contactEmail" in input) {
    serializeOptionalStringUpdate(
      updateData,
      "contactEmail",
      input.contactEmail
    );
  }
  if ("followUpAt" in input) {
    updateData.followUpAt =
      input.followUpAt !== undefined
        ? Timestamp.fromMillis(input.followUpAt)
        : deleteField();
  }
  if ("salaryRange" in input) {
    serializeOptionalStringUpdate(updateData, "salaryRange", input.salaryRange);
  }
  if ("employmentType" in input) {
    updateData.employmentType = input.employmentType
      ? input.employmentType
      : deleteField();
  }

  await updateDoc(
    doc(firestore, APPLICATIONS_COLLECTION, applicationId),
    updateData
  );
}

export async function updateApplicationStatus(
  application: Application,
  nextStatus: ApplicationStatus
): Promise<void> {
  if (application.status === nextStatus) {
    return;
  }
  const firestore = requireDb();
  const now = Date.now();
  const serializedHistory = [
    ...application.statusHistory.map((entry) => ({
      status: entry.status,
      at: Timestamp.fromMillis(entry.at),
    })),
    {
      status: nextStatus,
      at: Timestamp.fromMillis(now),
    },
  ];

  await updateDoc(doc(firestore, APPLICATIONS_COLLECTION, application.id), {
    status: nextStatus,
    statusHistory: serializedHistory,
    updatedAt: Timestamp.fromMillis(now),
  });
}

export async function deleteApplication(applicationId: string): Promise<void> {
  const firestore = requireDb();
  await deleteDoc(doc(firestore, APPLICATIONS_COLLECTION, applicationId));
}

export async function addCompany(input: CreateCompanyInput): Promise<string> {
  const firestore = requireDb();
  const now = Date.now();
  const status: CompanyStatus = input.status ?? "unchecked";
  const payload = compactObject({
    name: input.name.trim(),
    careersUrl: sanitizeHttpsUrl(input.careersUrl),
    status,
    lastCheckedAt:
      status === "checked_today" ? Timestamp.fromMillis(now) : undefined,
    notes: optionalString(input.notes?.trim()),
    createdAt: Timestamp.fromMillis(now),
    updatedAt: Timestamp.fromMillis(now),
  });
  const docRef = await addDoc(
    collection(firestore, COMPANIES_COLLECTION),
    payload
  );
  return docRef.id;
}

export async function updateCompany(
  companyId: string,
  input: UpdateCompanyInput
): Promise<void> {
  const firestore = requireDb();
  const updateData: Record<string, unknown> = {
    updatedAt: Timestamp.fromMillis(Date.now()),
  };

  if ("name" in input && input.name !== undefined) {
    updateData.name = input.name.trim();
  }
  if ("careersUrl" in input) {
    const safeUrl = sanitizeHttpsUrl(input.careersUrl);
    updateData.careersUrl = safeUrl ? safeUrl : deleteField();
  }
  if ("status" in input && input.status !== undefined) {
    updateData.status = input.status;
  }
  if ("lastCheckedAt" in input) {
    updateData.lastCheckedAt =
      input.lastCheckedAt !== undefined
        ? Timestamp.fromMillis(input.lastCheckedAt)
        : deleteField();
  }
  if ("notes" in input) {
    serializeOptionalStringUpdate(updateData, "notes", input.notes);
  }

  await updateDoc(doc(firestore, COMPANIES_COLLECTION, companyId), updateData);
}

export async function setCompanyCheckStatus(
  companyId: string,
  status: CompanyStatus
): Promise<void> {
  const now = Date.now();
  await updateCompany(companyId, {
    status,
    lastCheckedAt: status === "checked_today" ? now : undefined,
  });
}

export async function deleteCompany(companyId: string): Promise<void> {
  const firestore = requireDb();
  await deleteDoc(doc(firestore, COMPANIES_COLLECTION, companyId));
}
