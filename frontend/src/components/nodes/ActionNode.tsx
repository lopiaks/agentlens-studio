"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Wrench } from "lucide-react";

import { NodeData } from "@/store/useWorkflowStore";

function ActionNode({ selected, data }: NodeProps & { data: NodeData }) {
  return (
    <div
      className={`rounded-lg border-2 px-4 py-3 min-w-[140px] transition-shadow ${
        selected ? "border-green-400 shadow-[0_0_15px_rgba(34,197,94,0.5)]" : "border-green-600/40"
      } bg-neutral-900 text-white`}
    >
      <Handle type="target" position={Position.Top} className="!bg-green-500 !w-2.5 !h-2.5" />
      <Handle type="source" position={Position.Bottom} className="!bg-green-500 !w-2.5 !h-2.5" />
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-green-500/20">
          <Wrench className="h-3.5 w-3.5 text-green-400" />
        </div>
        <div>
          <div className="text-xs font-semibold text-green-400 uppercase tracking-wider">Action</div>
          <div className="text-sm font-medium">{data.label}</div>
        </div>
      </div>
      {data.toolName && (
        <div className="mt-1.5 text-[10px] text-neutral-500 font-mono">{data.toolName}</div>
      )}
    </div>
  );
}

export default memo(ActionNode);
