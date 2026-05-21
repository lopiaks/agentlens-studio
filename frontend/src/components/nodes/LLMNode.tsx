"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Brain } from "lucide-react";

import { NodeData } from "@/store/useWorkflowStore";

function LLMNode({ selected, data }: NodeProps & { data: NodeData }) {
  return (
    <div
      className={`rounded-lg border-2 px-4 py-3 min-w-[160px] transition-shadow ${
        selected ? "border-purple-400 shadow-[0_0_15px_rgba(168,85,247,0.5)]" : "border-purple-600/40"
      } bg-neutral-900 text-white`}
    >
      <Handle type="target" position={Position.Top} className="!bg-purple-500 !w-2.5 !h-2.5" />
      <Handle type="source" position={Position.Bottom} className="!bg-purple-500 !w-2.5 !h-2.5" />
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-purple-500/20">
          <Brain className="h-3.5 w-3.5 text-purple-400" />
        </div>
        <div>
          <div className="text-xs font-semibold text-purple-400 uppercase tracking-wider">LLM</div>
          <div className="text-sm font-medium truncate max-w-[100px]">{data.label}</div>
        </div>
      </div>
      {data.model && (
        <div className="mt-1.5 text-[10px] text-neutral-500 font-mono">{data.model}</div>
      )}
    </div>
  );
}

export default memo(LLMNode);
