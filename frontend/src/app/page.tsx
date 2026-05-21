"use client";

import { useQuery } from "@tanstack/react-query";

interface HealthResponse {
  status: string;
  version: string;
  database: string;
}

async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch("/api/v1/health");
  if (!res.ok) {
    throw new Error("Failed to connect to backend");
  }
  return res.json();
}

export default function HomePage() {
  const { data, isLoading, isError, error } = useQuery<HealthResponse>({
    queryKey: ["health"],
    queryFn: fetchHealth,
    refetchInterval: 5000,
  });

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 bg-neutral-950 px-6">
      <div className="text-center">
        <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">
          AgentLens Studio
        </h1>
        <p className="mt-4 text-lg text-neutral-400">
          Visual orchestration and observability layer for AI Agents
        </p>
      </div>

      <div className="w-full max-w-md rounded-xl border border-neutral-800 bg-neutral-900 p-6 shadow-2xl">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-neutral-500">
          System Health
        </h2>

        {isLoading && (
          <div className="flex items-center gap-3 text-neutral-400">
            <span className="h-3 w-3 animate-pulse rounded-full bg-yellow-500" />
            <span>Connecting to backend...</span>
          </div>
        )}

        {isError && (
          <div className="flex items-center gap-3 text-red-400">
            <span className="h-3 w-3 rounded-full bg-red-500" />
            <span>{(error as Error).message}</span>
          </div>
        )}

        {data && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-neutral-400">API Status</span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  data.status === "ok"
                    ? "bg-emerald-500/10 text-emerald-400"
                    : "bg-red-500/10 text-red-400"
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {data.status}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-neutral-400">Version</span>
              <span className="font-mono text-sm text-white">{data.version}</span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-neutral-400">Database</span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  data.database === "connected"
                    ? "bg-emerald-500/10 text-emerald-400"
                    : "bg-red-500/10 text-red-400"
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {data.database}
              </span>
            </div>
          </div>
        )}
      </div>

      <a
        href="/workflows"
        className="rounded-md bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-500 transition-colors"
      >
        Open Workflows
      </a>
      <a
        href="/templates"
        className="rounded-md border border-neutral-800 bg-neutral-900 px-5 py-2.5 text-sm font-medium text-neutral-200 hover:bg-neutral-800 transition-colors"
      >
        Browse Templates
      </a>

      <p className="text-xs text-neutral-600">
        Frontend polls /api/v1/health every 5 seconds
      </p>
    </main>
  );
}
