"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Plus, ArrowRight, Loader2, Sparkles, Workflow as WorkflowIcon } from "lucide-react";

interface Workflow {
  id: string;
  name: string;
  description: string | null;
  status: string;
  version: number;
  created_at: string;
  updated_at: string;
}

export default function WorkflowsPage() {
  const router = useRouter();
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const fetchWorkflows = async () => {
    try {
      const res = await fetch("/api/v1/workflows");
      if (res.ok) {
        const data = await res.json();
        setWorkflows(data);
      } else {
        throw new Error("Backend belum siap merespons daftar workflow.");
      }
    } catch (err) {
      console.error("Failed to fetch workflows", err);
      toast.error("Gagal memuat workflow", { description: "Coba cek koneksi backend lalu refresh halaman." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWorkflows();
  }, []);

  const createWorkflow = async () => {
    setCreating(true);
    try {
      const res = await fetch("/api/v1/workflows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "New Workflow", description: "" }),
      });
      if (res.ok) {
        const data = await res.json();
        toast.success("Workflow baru dibuat");
        router.push(`/workflows/${data.id}`);
      } else {
        throw new Error("Workflow tidak bisa dibuat saat ini.");
      }
    } catch (err) {
      console.error("Failed to create workflow", err);
      toast.error("Gagal membuat workflow", { description: err instanceof Error ? err.message : "Silakan coba lagi." });
    } finally {
      setCreating(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-neutral-950">
        <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-neutral-950 px-6 py-8">
      <div className="mx-auto max-w-4xl">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold text-white">Workflows</h1>
            <p className="text-sm text-neutral-400 mt-1">Design and manage your agent SOPs</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => router.push("/templates")}
              className="flex items-center gap-2 rounded-md border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-medium text-neutral-200 hover:bg-neutral-800 transition-colors"
            >
              <Sparkles className="h-4 w-4 text-blue-400" /> Templates
            </button>
            <button
              onClick={createWorkflow}
              disabled={creating}
              className="flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50 transition-colors"
            >
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              New Workflow
            </button>
          </div>
        </motion.div>

        {workflows.length === 0 ? (
          <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="rounded-2xl border border-dashed border-neutral-700 bg-neutral-900/60 p-12 text-center shadow-2xl">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-500/10 text-blue-400">
              <WorkflowIcon className="h-7 w-7" />
            </div>
            <h2 className="text-lg font-semibold text-white">Belum ada workflow</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-neutral-400">Mulai dari canvas kosong atau import template siap pakai dari Marketplace untuk menjalankan agent pertama Anda lebih cepat.</p>
            <div className="mt-6 flex justify-center gap-3">
              <button onClick={() => router.push("/templates")} className="rounded-md border border-neutral-700 bg-neutral-800 px-4 py-2 text-sm text-neutral-200 hover:bg-neutral-700">Browse Templates</button>
              <button onClick={createWorkflow} disabled={creating} className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50">
                {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Create Blank
              </button>
            </div>
          </motion.div>
        ) : (
          <div className="grid gap-4">
            {workflows.map((wf, index) => (
              <motion.div
                key={wf.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.04 }}
                onClick={() => router.push(`/workflows/${wf.id}`)}
                className="group flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-900 px-5 py-4 cursor-pointer hover:border-neutral-700 hover:bg-neutral-800/50 transition-colors"
              >
                <div>
                  <h3 className="text-sm font-semibold text-white group-hover:text-blue-400 transition-colors">
                    {wf.name}
                  </h3>
                  {wf.description && <p className="text-xs text-neutral-500 mt-0.5">{wf.description}</p>}
                  <div className="flex items-center gap-3 mt-2">
                    <span className="text-[10px] uppercase tracking-wider text-neutral-500 bg-neutral-800 px-1.5 py-0.5 rounded">
                      v{wf.version}
                    </span>
                    <span className="text-[10px] text-neutral-600">
                      {new Date(wf.updated_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-neutral-600 group-hover:text-white transition-colors" />
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
