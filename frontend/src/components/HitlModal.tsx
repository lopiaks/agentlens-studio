"use client";

import { useState } from "react";
import { useExecutionStore } from "@/store/useExecutionStore";
import { motion } from "framer-motion";
import {
  Shield,
  Check,
  Pencil,
  GitBranch,
  AlertTriangle,
} from "lucide-react";

type ModalView = "actions" | "modify" | "redirect";

export default function HitlModal() {
  const { hitl, executionId, setHitl, clearHitl, setNodeStatus, addLog, setStatus } =
    useExecutionStore();
  const [view, setView] = useState<ModalView>("actions");
  const [modifiedInput, setModifiedInput] = useState(hitl.currentThought || "");
  const [redirectTarget, setRedirectTarget] = useState("");
  const [loading, setLoading] = useState(false);

  if (!hitl.isPaused || !executionId) return null;

  const nodeLabel = hitl.nodeLabel || hitl.nodeKey || "Node";
  const nodeType = hitl.nodeType || "unknown";

  const apiBase = `/api/v1/executions/${executionId}`;

  const handleApprove = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/approve`, { method: "POST" });
      if (!res.ok) throw new Error("Approve failed");
      if (hitl.nodeKey) {
        setNodeStatus(hitl.nodeKey, "started");
      }
      clearHitl();
      setStatus("running");
      addLog({
        id: `hitl-approve-${Date.now()}`,
        nodeKey: hitl.nodeKey,
        nodeType: hitl.nodeType,
        eventType: "hitl_approved",
        rawContent: { label: nodeLabel, action: "approve" },
        narrativeContent: `Persetujuan diberikan untuk node '${nodeLabel}'. Agent melanjutkan pekerjaan.`,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error("Approve failed", err);
    } finally {
      setLoading(false);
    }
  };

  const handleModify = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/modify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modified_input: modifiedInput }),
      });
      if (!res.ok) throw new Error("Modify failed");
      if (hitl.nodeKey) {
        setNodeStatus(hitl.nodeKey, "started");
      }
      clearHitl();
      setStatus("running");
      addLog({
        id: `hitl-modify-${Date.now()}`,
        nodeKey: hitl.nodeKey,
        nodeType: hitl.nodeType,
        eventType: "hitl_modified",
        rawContent: { label: nodeLabel, action: "modify" },
        narrativeContent: `Input dimodifikasi untuk node '${nodeLabel}'. Agent melanjutkan dengan instruksi baru.`,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error("Modify failed", err);
    } finally {
      setLoading(false);
    }
  };

  const handleRedirect = async () => {
    if (!redirectTarget) return;
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/redirect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to_node_key: redirectTarget }),
      });
      if (!res.ok) throw new Error("Redirect failed");
      if (hitl.nodeKey) {
        setNodeStatus(hitl.nodeKey, "started");
      }
      clearHitl();
      setStatus("running");
      addLog({
        id: `hitl-redirect-${Date.now()}`,
        nodeKey: hitl.nodeKey,
        nodeType: hitl.nodeType,
        eventType: "hitl_redirected",
        rawContent: { label: nodeLabel, action: "redirect", target: redirectTarget },
        narrativeContent: `Agent dialihkan ke node '${redirectTarget}' dari '${nodeLabel}'.`,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error("Redirect failed", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <motion.div initial={{ opacity: 0, scale: 0.94, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.18 }} className="bg-neutral-900 border border-neutral-700 rounded-xl shadow-2xl w-full max-w-lg mx-4 overflow-hidden">
        {/* Header */}
        <div className="flex items-center gap-3 px-6 py-4 border-b border-neutral-800 bg-yellow-500/5">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-yellow-500/20">
            <Shield className="h-5 w-5 text-yellow-400" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white">
              Human Approval Required
            </h2>
            <p className="text-xs text-neutral-400">
              Agent menunggu persetujuan Anda
            </p>
          </div>
        </div>

        {/* Content */}
        <div className="px-6 py-5 space-y-4">
          {/* Node Info */}
          <div className="flex items-center gap-3 p-3 rounded-lg bg-neutral-800/50 border border-neutral-700/50">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-yellow-500/10 px-2.5 py-0.5 text-xs font-medium text-yellow-400">
              <AlertTriangle className="h-3 w-3" />
              {nodeType}
            </span>
            <span className="text-sm font-semibold text-white">{nodeLabel}</span>
          </div>

          {/* Current Thought */}
          <div>
            <label className="block text-xs font-medium text-neutral-400 mb-1.5">
              Apa yang ingin dilakukan AI selanjutnya:
            </label>
            <div className="rounded-md bg-neutral-800 border border-neutral-700 p-3 text-sm text-neutral-200 max-h-32 overflow-y-auto">
              {hitl.currentThought || "Menunggu input..."}
            </div>
          </div>

          {/* Actions View */}
          {view === "actions" && (
            <div className="flex flex-col gap-2">
              <button
                onClick={handleApprove}
                disabled={loading}
                className="flex items-center justify-center gap-2 w-full rounded-lg bg-green-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-green-500 disabled:opacity-50 transition-colors"
              >
                <Check className="h-4 w-4" />
                Approve & Lanjutkan
              </button>
              <button
                onClick={() => {
                  setModifiedInput(hitl.currentThought || "");
                  setView("modify");
                }}
                className="flex items-center justify-center gap-2 w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500 transition-colors"
              >
                <Pencil className="h-4 w-4" />
                Modify Input
              </button>
              <button
                onClick={() => setView("redirect")}
                className="flex items-center justify-center gap-2 w-full rounded-lg border border-neutral-600 bg-neutral-800 px-4 py-2.5 text-sm font-medium text-neutral-300 hover:bg-neutral-700 transition-colors"
              >
                <GitBranch className="h-4 w-4" />
                Redirect ke Node Lain
              </button>
            </div>
          )}

          {/* Modify View */}
          {view === "modify" && (
            <div className="space-y-3">
              <textarea
                rows={4}
                value={modifiedInput}
                onChange={(e) => setModifiedInput(e.target.value)}
                className="w-full rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white placeholder-neutral-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 resize-none"
                placeholder="Masukkan input/prompt baru untuk agent..."
              />
              <div className="flex gap-2">
                <button
                  onClick={handleModify}
                  disabled={loading || !modifiedInput.trim()}
                  className="flex-1 flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50 transition-colors"
                >
                  {loading ? "Mengirim..." : "Kirim & Lanjutkan"}
                </button>
                <button
                  onClick={() => setView("actions")}
                  className="rounded-lg border border-neutral-600 bg-neutral-800 px-4 py-2.5 text-sm text-neutral-300 hover:bg-neutral-700 transition-colors"
                >
                  Kembali
                </button>
              </div>
            </div>
          )}

          {/* Redirect View */}
          {view === "redirect" && (
            <div className="space-y-3">
              <input
                type="text"
                value={redirectTarget}
                onChange={(e) => setRedirectTarget(e.target.value)}
                className="w-full rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white placeholder-neutral-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 font-mono"
                placeholder="Node ID tujuan (contoh: llm_1)"
              />
              <div className="flex gap-2">
                <button
                  onClick={handleRedirect}
                  disabled={loading || !redirectTarget.trim()}
                  className="flex-1 flex items-center justify-center gap-2 rounded-lg bg-yellow-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-yellow-500 disabled:opacity-50 transition-colors"
                >
                  {loading ? "Mengalihkan..." : "Redirect"}
                </button>
                <button
                  onClick={() => setView("actions")}
                  className="rounded-lg border border-neutral-600 bg-neutral-800 px-4 py-2.5 text-sm text-neutral-300 hover:bg-neutral-700 transition-colors"
                >
                  Kembali
                </button>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}