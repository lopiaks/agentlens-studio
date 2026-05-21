"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { ArrowLeft, Bot, Download, Loader2, Sparkles, Tags } from "lucide-react";

interface Template {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  download_count: number;
  canvas_data: { nodes?: unknown[]; edges?: unknown[] };
}

const categoryColors: Record<string, string> = {
  research: "bg-blue-500/10 text-blue-300 border-blue-500/20",
  content: "bg-purple-500/10 text-purple-300 border-purple-500/20",
  support: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20",
};

export default function TemplatesPage() {
  const router = useRouter();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [importingId, setImportingId] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch("/api/v1/templates");
        if (!res.ok) throw new Error("Marketplace belum bisa dimuat");
        setTemplates(await res.json());
      } catch (error) {
        toast.error("Gagal memuat template", {
          description: error instanceof Error ? error.message : "Coba cek koneksi backend Anda.",
        });
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const importTemplate = async (templateId: string) => {
    setImportingId(templateId);
    try {
      const res = await fetch(`/api/v1/templates/${templateId}/import`, { method: "POST" });
      if (!res.ok) throw new Error("Template gagal diimport");
      const data = await res.json();
      toast.success("Template berhasil diimport", {
        description: "Membuka workflow baru di Visual Builder...",
      });
      router.push(`/workflows/${data.workflow_id}`);
    } catch (error) {
      toast.error("Import gagal", {
        description: error instanceof Error ? error.message : "Silakan coba lagi beberapa saat lagi.",
      });
    } finally {
      setImportingId(null);
    }
  };

  return (
    <main className="min-h-screen bg-neutral-950 px-6 py-8 text-white">
      <div className="mx-auto max-w-6xl">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8 flex items-center justify-between"
        >
          <div className="flex items-center gap-4">
            <a href="/workflows" className="rounded-md p-2 text-neutral-400 transition hover:bg-neutral-900 hover:text-white">
              <ArrowLeft className="h-4 w-4" />
            </a>
            <div>
              <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-blue-500/20 bg-blue-500/10 px-3 py-1 text-xs text-blue-300">
                <Sparkles className="h-3.5 w-3.5" /> Template Marketplace
              </div>
              <h1 className="text-3xl font-bold tracking-tight">Start from a proven agent recipe</h1>
              <p className="mt-2 text-sm text-neutral-400">Import workflow siap pakai, lalu modifikasi di canvas sesuai kebutuhan.</p>
            </div>
          </div>
        </motion.div>

        {loading ? (
          <div className="grid gap-5 md:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div key={item} className="h-64 animate-pulse rounded-2xl border border-neutral-800 bg-neutral-900/80" />
            ))}
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-3">
            {templates.map((template, index) => {
              const category = template.category || "general";
              const nodeCount = template.canvas_data.nodes?.length ?? 0;
              const edgeCount = template.canvas_data.edges?.length ?? 0;
              return (
                <motion.div
                  key={template.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.08 }}
                  className="group relative overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900/70 p-5 shadow-2xl transition hover:-translate-y-1 hover:border-blue-500/40 hover:bg-neutral-900"
                >
                  <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/60 to-transparent opacity-0 transition group-hover:opacity-100" />
                  <div className="mb-4 flex items-start justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-500/10 text-blue-300">
                      <Bot className="h-5 w-5" />
                    </div>
                    <span className={`rounded-full border px-2.5 py-1 text-[10px] uppercase tracking-wider ${categoryColors[category] || "border-neutral-700 bg-neutral-800 text-neutral-300"}`}>
                      {category}
                    </span>
                  </div>
                  <h2 className="text-lg font-semibold">{template.name}</h2>
                  <p className="mt-2 min-h-[60px] text-sm leading-6 text-neutral-400">{template.description}</p>
                  <div className="mt-5 flex items-center justify-between text-xs text-neutral-500">
                    <span className="inline-flex items-center gap-1"><Tags className="h-3.5 w-3.5" /> {nodeCount} nodes · {edgeCount} edges</span>
                    <span>{template.download_count} imports</span>
                  </div>
                  <button
                    onClick={() => importTemplate(template.id)}
                    disabled={importingId === template.id}
                    className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {importingId === template.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                    Use Template
                  </button>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}