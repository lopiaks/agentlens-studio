"use client";

import { useWorkflowStore, NodeType } from "@/store/useWorkflowStore";
import { X, Trash2 } from "lucide-react";
import { motion } from "framer-motion";

export default function NodeConfigSidebar() {
  const { nodes, selectedNodeId, updateNodeData, selectNode, deleteNode } = useWorkflowStore();

  const node = nodes.find((n) => n.id === selectedNodeId);
  if (!node) return null;

  const type = node.type as NodeType;
  const data = node.data;

  const handleChange = (key: string, value: unknown) => {
    updateNodeData(node.id, { [key]: value });
  };

  return (
    <motion.div initial={{ x: 24, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 24, opacity: 0 }} transition={{ duration: 0.18 }} className="w-80 border-l border-neutral-800 bg-neutral-900/95 flex flex-col h-full">
      <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-800">
        <div>
          <h3 className="text-sm font-semibold text-white">Node Configuration</h3>
          <p className="text-[10px] text-neutral-500 uppercase tracking-wider">{type}</p>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => deleteNode(node.id)}
            className="p-1.5 rounded-md text-neutral-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
            title="Delete node"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => selectNode(null)}
            className="p-1.5 rounded-md text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div>
          <label className="block text-xs font-medium text-neutral-400 mb-1.5">Label</label>
          <input
            type="text"
            value={data.label || ""}
            onChange={(e) => handleChange("label", e.target.value)}
            className="w-full rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white placeholder-neutral-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        {type === "llm" && (
          <>
            <div>
              <label className="block text-xs font-medium text-neutral-400 mb-1.5">Prompt</label>
              <textarea
                rows={4}
                value={data.prompt || ""}
                onChange={(e) => handleChange("prompt", e.target.value)}
                className="w-full rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white placeholder-neutral-500 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500 resize-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-400 mb-1.5">Model</label>
              <select
                value={data.model || "gpt-4o"}
                onChange={(e) => handleChange("model", e.target.value)}
                className="w-full rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
              >
                <option value="gpt-4o">GPT-4o</option>
                <option value="gpt-4o-mini">GPT-4o Mini</option>
                <option value="claude-3-5-sonnet">Claude 3.5 Sonnet</option>
                <option value="groq-llama-3.1-70b">Groq Llama 3.1 70B</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-400 mb-1.5">
                Temperature: {data.temperature ?? 0.7}
              </label>
              <input
                type="range"
                min={0}
                max={2}
                step={0.1}
                value={data.temperature ?? 0.7}
                onChange={(e) => handleChange("temperature", parseFloat(e.target.value))}
                className="w-full accent-purple-500"
              />
            </div>
          </>
        )}

        {type === "action" && (
          <>
            <div>
              <label className="block text-xs font-medium text-neutral-400 mb-1.5">Tool Name</label>
              <input
                type="text"
                value={data.toolName || ""}
                onChange={(e) => handleChange("toolName", e.target.value)}
                className="w-full rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white placeholder-neutral-500 focus:border-green-500 focus:outline-none focus:ring-1 focus:ring-green-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-400 mb-1.5">Arguments (JSON)</label>
              <textarea
                rows={3}
                value={data.arguments ? JSON.stringify(data.arguments, null, 2) : "{}"}
                onChange={(e) => {
                  try {
                    const parsed = JSON.parse(e.target.value);
                    handleChange("arguments", parsed);
                  } catch {
                    // ignore invalid JSON while typing
                  }
                }}
                className="w-full rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white placeholder-neutral-500 focus:border-green-500 focus:outline-none focus:ring-1 focus:ring-green-500 resize-none font-mono"
              />
            </div>
          </>
        )}

        {type === "condition" && (
          <>
            <div>
              <label className="block text-xs font-medium text-neutral-400 mb-1.5">Comparison Field</label>
              <input
                type="text"
                value={data.comparisonField || ""}
                onChange={(e) => handleChange("comparisonField", e.target.value)}
                className="w-full rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white placeholder-neutral-500 focus:border-yellow-500 focus:outline-none focus:ring-1 focus:ring-yellow-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-400 mb-1.5">Comparison Value</label>
              <input
                type="text"
                value={data.comparisonValue || ""}
                onChange={(e) => handleChange("comparisonValue", e.target.value)}
                className="w-full rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white placeholder-neutral-500 focus:border-yellow-500 focus:outline-none focus:ring-1 focus:ring-yellow-500"
              />
            </div>
          </>
        )}

        {type !== "end" && type !== "trigger" && (
          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              checked={data.approvalRequired || false}
              onChange={(e) => handleChange("approvalRequired", e.target.checked)}
              className="h-4 w-4 rounded border-neutral-600 bg-neutral-800 text-blue-500 focus:ring-blue-500"
            />
            <label className="text-xs text-neutral-300">Require Approval (HITL)</label>
          </div>
        )}
      </div>
    </motion.div>
  );
}
