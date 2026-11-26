import { Suspense } from "react";
import { JobTrackerApp } from "@/components/JobTrackerApp";

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-zinc-950 text-sm text-amber-300">
          Loading Job Tracker...
        </div>
      }
    >
      <JobTrackerApp />
    </Suspense>
  );
}
