"use client";

import { useEffect, useMemo, useState } from "react";
import { ApplicationFormModal } from "@/components/ApplicationFormModal";
import { ApplicationsView } from "@/components/ApplicationsView";
import { CompaniesView } from "@/components/CompaniesView";
import { DashboardView } from "@/components/DashboardView";
import { PostingFeedView } from "@/components/PostingFeedView";
import { isFirebaseConfigured } from "@/lib/firebase";
import {
  subscribeApplications,
  subscribeCompanies,
  subscribePostings,
} from "@/lib/firestore-service";
import { getEffectiveCompanyStatus } from "@/lib/tracker-utils";
import type { Application, Company, Posting } from "@/types/tracker";

type TabKey = "dashboard" | "feed" | "applications" | "companies";

export function JobTrackerApp() {
  const [now] = useState(() => Date.now());
  const [activeTab, setActiveTab] = useState<TabKey>("feed");
  const [postings, setPostings] = useState<Posting[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loaded, setLoaded] = useState({
    postings: false,
    applications: false,
    companies: false,
  });
  const [firestoreError, setFirestoreError] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingApplication, setEditingApplication] =
    useState<Application | null>(null);
  const [convertingPosting, setConvertingPosting] = useState<Posting | null>(
    null
  );

  useEffect(() => {
    if (!isFirebaseConfigured) {
      return;
    }

    const unsubscribePostings = subscribePostings(
      (items) => {
        setPostings(items);
        setLoaded((prev) => ({ ...prev, postings: true }));
      },
      (error) => {
        setFirestoreError(error.message);
        setLoaded((prev) => ({ ...prev, postings: true }));
      }
    );

    const unsubscribeApplications = subscribeApplications(
      (items) => {
        setApplications(items);
        setLoaded((prev) => ({ ...prev, applications: true }));
      },
      (error) => {
        setFirestoreError(error.message);
        setLoaded((prev) => ({ ...prev, applications: true }));
      }
    );

    const unsubscribeCompanies = subscribeCompanies(
      (items) => {
        setCompanies(items);
        setLoaded((prev) => ({ ...prev, companies: true }));
      },
      (error) => {
        setFirestoreError(error.message);
        setLoaded((prev) => ({ ...prev, companies: true }));
      }
    );

    return () => {
      unsubscribePostings();
      unsubscribeApplications();
      unsubscribeCompanies();
    };
  }, []);

  const newPostingsCount = useMemo(
    () => postings.filter((posting) => posting.state === "new").length,
    [postings]
  );

  const uncheckedCompaniesCount = useMemo(
    () =>
      companies.filter(
        (company) => getEffectiveCompanyStatus(company, now) === "unchecked"
      ).length,
    [companies, now]
  );

  const isLoading =
    isFirebaseConfigured &&
    !(loaded.postings && loaded.applications && loaded.companies);

  function openNewApplicationModal() {
    setEditingApplication(null);
    setConvertingPosting(null);
    setIsModalOpen(true);
  }

  function openEditApplicationModal(application: Application) {
    setConvertingPosting(null);
    setEditingApplication(application);
    setIsModalOpen(true);
  }

  function openConvertPostingModal(posting: Posting) {
    setEditingApplication(null);
    setConvertingPosting(posting);
    setIsModalOpen(true);
  }

  function closeModal() {
    setIsModalOpen(false);
    setEditingApplication(null);
    setConvertingPosting(null);
  }

  const tabs: Array<{ key: TabKey; label: string; count?: number }> = [
    { key: "dashboard", label: "Dashboard" },
    { key: "feed", label: "Posting Feed", count: newPostingsCount },
    { key: "applications", label: "Applications", count: applications.length },
    { key: "companies", label: "Companies", count: uncheckedCompaniesCount },
  ];

  const modalKey =
    convertingPosting?.id ??
    editingApplication?.id ??
    (isModalOpen ? "new-open" : "closed");

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-400 text-sm font-bold text-zinc-950">
              JT
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
                Job Tracker
              </h1>
              <p className="text-xs text-zinc-400">
                Digests, applications, and company watchlists
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={!isFirebaseConfigured}
            onClick={openNewApplicationModal}
            className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
          >
            New Application
          </button>
        </div>

        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-3 sm:px-6">
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-amber-400 text-zinc-950"
                    : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== undefined ? (
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${
                      active
                        ? "bg-zinc-950/20 text-zinc-950"
                        : "bg-zinc-800 text-zinc-300"
                    }`}
                  >
                    {tab.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {!isFirebaseConfigured ? (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
            Firebase is not configured yet. Add your{" "}
            <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-xs text-amber-300">
              NEXT_PUBLIC_FIREBASE_*
            </code>{" "}
            credentials to{" "}
            <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-xs text-amber-300">
              .env.local
            </code>{" "}
            and restart the dev server to save and sync data.
          </div>
        ) : null}

        {firestoreError ? (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
            Firestore error: {firestoreError}
          </div>
        ) : null}

        {isLoading ? (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 py-12 text-center text-sm text-zinc-400">
            Loading your job tracker data...
          </div>
        ) : null}

        {activeTab === "dashboard" ? (
          <DashboardView
            applications={applications}
            postings={postings}
            companies={companies}
          />
        ) : null}

        {activeTab === "feed" ? (
          <PostingFeedView
            postings={postings}
            applications={applications}
            onConvertPosting={openConvertPostingModal}
            disabled={!isFirebaseConfigured}
          />
        ) : null}

        {activeTab === "applications" ? (
          <ApplicationsView
            applications={applications}
            onCreateApplication={openNewApplicationModal}
            onEditApplication={openEditApplicationModal}
            disabled={!isFirebaseConfigured}
          />
        ) : null}

        {activeTab === "companies" ? (
          <CompaniesView
            companies={companies}
            disabled={!isFirebaseConfigured}
          />
        ) : null}
      </main>

      <ApplicationFormModal
        key={modalKey}
        isOpen={isModalOpen}
        editingApplication={editingApplication}
        convertingPosting={convertingPosting}
        onClose={closeModal}
        disabled={!isFirebaseConfigured}
      />
    </div>
  );
}
