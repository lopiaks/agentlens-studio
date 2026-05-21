"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Flag } from "lucide-react";

import { NodeData } from "@/store/useWorkflowStore";

function EndNode({ selected, data }: NodeProps & { data: NodeData }) {
  return (
    <div
      className={`rounded-lg border-2 px-4 py-3 min-w-[140px] transition-shadow ${
        selected ? "border-red-400 shadow-[0_0_15px_rgba(239,68,68,0.5)]" : "border-red-600/40"
      } bg-neutral-900 text-white`}
    >
      <Handle type="target" position={Position.Top} className="!bg-red-500 !w-2.5 !h-2.5" />
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-red-500/20">
          <Flag className="h-3.5 w-3.5 text-red-400" />
        </div>
        <div>
          <div className="text-xs font-semibold text-red-400 uppercase tracking-wider">End</div>
          <div className="text-sm font-medium">{data.label}</div>
        </div>
      </div>
    </div>
  );
}

export default memo(EndNode);
