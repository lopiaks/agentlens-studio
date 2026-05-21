"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Play } from "lucide-react";

import { NodeData } from "@/store/useWorkflowStore";

function TriggerNode({ selected, data }: NodeProps & { data: NodeData }) {
  return (
    <div
      className={`rounded-lg border-2 px-4 py-3 min-w-[140px] transition-shadow ${
        selected ? "border-blue-400 shadow-[0_0_15px_rgba(59,130,246,0.5)]" : "border-blue-600/40"
      } bg-neutral-900 text-white`}
    >
      <Handle type="source" position={Position.Bottom} className="!bg-blue-500 !w-2.5 !h-2.5" />
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-500/20">
          <Play className="h-3.5 w-3.5 text-blue-400" />
        </div>
        <div>
          <div className="text-xs font-semibold text-blue-400 uppercase tracking-wider">Trigger</div>
          <div className="text-sm font-medium">{data.label}</div>
        </div>
      </div>
    </div>
  );
}

export default memo(TriggerNode);
