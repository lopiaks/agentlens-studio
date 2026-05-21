"use client";

import { memo, useMemo } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  type Node,
  type Edge,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import { useExecutionStore, type NodeExecutionStatus } from "@/store/useExecutionStore";
import { Play, Wrench, Brain, GitBranch, Flag, CheckCircle, XCircle, Loader2, ShieldAlert } from "lucide-react";

/* ── Status Badge ─────────────────────────────────────────── */

function NodeBadge({ nodeStatus }: { nodeStatus: NodeExecutionStatus }) {
  if (nodeStatus === "paused") {
    return (
      <div className="absolute -top-2 -right-2 h-5 w-5 rounded-full bg-yellow-500 flex items-center justify-center shadow-[0_0_12px_rgba(234,179,8,0.7)] animate-pulse">
        <ShieldAlert className="h-3 w-3 text-white" />
      </div>
    );
  }
  if (nodeStatus === "started") {
    return (
      <div className="absolute -top-2 -right-2 h-5 w-5 rounded-full bg-blue-500 flex items-center justify-center shadow-[0_0_12px_rgba(59,130,246,0.7)] animate-pulse">
        <Loader2 className="h-3 w-3 text-white animate-spin" />
      </div>
    );
  }
  if (nodeStatus === "completed") {
    return (
      <div className="absolute -top-2 -right-2 h-5 w-5 rounded-full bg-green-500 flex items-center justify-center shadow-[0_0_8px_rgba(34,197,94,0.5)]">
        <CheckCircle className="h-3 w-3 text-white" />
      </div>
    );
  }
  if (nodeStatus === "failed") {
    return (
      <div className="absolute -top-2 -right-2 h-5 w-5 rounded-full bg-red-500 flex items-center justify-center shadow-[0_0_8px_rgba(239,68,68,0.5)]">
        <XCircle className="h-3 w-3 text-white" />
      </div>
    );
  }
  return null;
}

/* ── Individual Node Components ───────────────────────────── */

function ExecTriggerNode({ data, id }: NodeProps) {
  const { nodeStatuses } = useExecutionStore();
  const nodeStatus: NodeExecutionStatus = nodeStatuses[id] || "idle";
  const d = data as Record<string, unknown>;
  const { hitl } = useExecutionStore();
  const isPausedHere = hitl.isPaused && hitl.nodeKey === id;

  const borderColor =
    isPausedHere ? "border-yellow-400 shadow-[0_0_20px_rgba(234,179,8,0.6)] animate-pulse" :
    nodeStatus === "started" ? "border-blue-400 shadow-[0_0_20px_rgba(59,130,246,0.6)] animate-glow" :
    nodeStatus === "completed" ? "border-green-500/60" :
    nodeStatus === "failed" ? "border-red-500/60" :
    "border-blue-600/40 opacity-50";

  return (
    <div className={`rounded-lg border-2 px-4 py-3 min-w-[160px] transition-all relative bg-neutral-900 text-white ${borderColor}`}>
      {isPausedHere && <NodeBadge nodeStatus="paused" />}
      {!isPausedHere && <NodeBadge nodeStatus={nodeStatus} />}
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-500/20">
          <Play className="h-3.5 w-3.5 text-blue-400" />
        </div>
        <div>
          <div className="text-xs font-semibold text-blue-400 uppercase tracking-wider">Trigger</div>
          <div className="text-sm font-medium">{String(d.label ?? "Trigger")}</div>
        </div>
      </div>
    </div>
  );
}

function ExecActionNode({ data, id }: NodeProps) {
  const { nodeStatuses, hitl } = useExecutionStore();
  const nodeStatus: NodeExecutionStatus = nodeStatuses[id] || "idle";
  const d = data as Record<string, unknown>;
  const isPausedHere = hitl.isPaused && hitl.nodeKey === id;
  const borderColor =
    isPausedHere ? "border-yellow-400 shadow-[0_0_20px_rgba(234,179,8,0.6)] animate-pulse" :
    nodeStatus === "started" ? "border-green-400 shadow-[0_0_20px_rgba(34,197,94,0.6)] animate-glow" :
    nodeStatus === "completed" ? "border-green-500/60" :
    nodeStatus === "failed" ? "border-red-500/60" :
    "border-green-600/40 opacity-50";

  return (
    <div className={`rounded-lg border-2 px-4 py-3 min-w-[160px] transition-all relative bg-neutral-900 text-white ${borderColor}`}>
      {isPausedHere && <NodeBadge nodeStatus="paused" />}
      {!isPausedHere && <NodeBadge nodeStatus={nodeStatus} />}
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-green-500/20">
          <Wrench className="h-3.5 w-3.5 text-green-400" />
        </div>
        <div>
          <div className="text-xs font-semibold text-green-400 uppercase tracking-wider">Action</div>
          <div className="text-sm font-medium">{String(d.label ?? "Action")}</div>
        </div>
      </div>
      {d.toolName != null && (
        <div className="mt-1.5 text-[10px] text-neutral-500 font-mono">
          {String(d.toolName)}
        </div>
      )}
    </div>
  );
}

function ExecLLMNode({ data, id }: NodeProps) {
  const { nodeStatuses, hitl } = useExecutionStore();
  const nodeStatus: NodeExecutionStatus = nodeStatuses[id] || "idle";
  const d = data as Record<string, unknown>;
  const isPausedHere = hitl.isPaused && hitl.nodeKey === id;
  const borderColor =
    isPausedHere ? "border-yellow-400 shadow-[0_0_20px_rgba(234,179,8,0.6)] animate-pulse" :
    nodeStatus === "started" ? "border-purple-400 shadow-[0_0_20px_rgba(168,85,247,0.6)] animate-glow" :
    nodeStatus === "completed" ? "border-green-500/60" :
    nodeStatus === "failed" ? "border-red-500/60" :
    "border-purple-600/40 opacity-50";

  return (
    <div className={`rounded-lg border-2 px-4 py-3 min-w-[160px] transition-all relative bg-neutral-900 text-white ${borderColor}`}>
      {isPausedHere && <NodeBadge nodeStatus="paused" />}
      {!isPausedHere && <NodeBadge nodeStatus={nodeStatus} />}
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-purple-500/20">
          <Brain className="h-3.5 w-3.5 text-purple-400" />
        </div>
        <div>
          <div className="text-xs font-semibold text-purple-400 uppercase tracking-wider">LLM</div>
          <div className="text-sm font-medium truncate max-w-[100px]">{String(d.label ?? "LLM")}</div>
        </div>
      </div>
      {d.model != null && (
        <div className="mt-1.5 text-[10px] text-neutral-500 font-mono">
          {String(d.model)}
        </div>
      )}
    </div>
  );
}

function ExecConditionNode({ data, id }: NodeProps) {
  const { nodeStatuses, hitl } = useExecutionStore();
  const nodeStatus: NodeExecutionStatus = nodeStatuses[id] || "idle";
  const d = data as Record<string, unknown>;
  const isPausedHere = hitl.isPaused && hitl.nodeKey === id;
  const borderColor =
    isPausedHere ? "border-yellow-400 shadow-[0_0_20px_rgba(234,179,8,0.6)] animate-pulse" :
    nodeStatus === "started" ? "border-yellow-400 shadow-[0_0_20px_rgba(234,179,8,0.6)] animate-glow" :
    nodeStatus === "completed" ? "border-green-500/60" :
    nodeStatus === "failed" ? "border-red-500/60" :
    "border-yellow-600/40 opacity-50";

  return (
    <div className={`rounded-lg border-2 px-4 py-3 min-w-[160px] transition-all relative bg-neutral-900 text-white ${borderColor}`}>
      {isPausedHere && <NodeBadge nodeStatus="paused" />}
      {!isPausedHere && <NodeBadge nodeStatus={nodeStatus} />}
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-yellow-500/20">
          <GitBranch className="h-3.5 w-3.5 text-yellow-400" />
        </div>
        <div>
          <div className="text-xs font-semibold text-yellow-400 uppercase tracking-wider">Condition</div>
          <div className="text-sm font-medium">{String(d.label ?? "Condition")}</div>
        </div>
      </div>
    </div>
  );
}

function ExecEndNode({ data, id }: NodeProps) {
  const { nodeStatuses, hitl } = useExecutionStore();
  const nodeStatus: NodeExecutionStatus = nodeStatuses[id] || "idle";
  const d = data as Record<string, unknown>;
  const isPausedHere = hitl.isPaused && hitl.nodeKey === id;
  const borderColor =
    isPausedHere ? "border-yellow-400 shadow-[0_0_20px_rgba(234,179,8,0.6)] animate-pulse" :
    nodeStatus === "started" ? "border-red-400 shadow-[0_0_20px_rgba(239,68,68,0.6)] animate-glow" :
    nodeStatus === "completed" ? "border-green-500/60" :
    nodeStatus === "failed" ? "border-red-500/60" :
    "border-red-600/40 opacity-50";

  return (
    <div className={`rounded-lg border-2 px-4 py-3 min-w-[160px] transition-all relative bg-neutral-900 text-white ${borderColor}`}>
      {isPausedHere && <NodeBadge nodeStatus="paused" />}
      {!isPausedHere && <NodeBadge nodeStatus={nodeStatus} />}
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-red-500/20">
          <Flag className="h-3.5 w-3.5 text-red-400" />
        </div>
        <div>
          <div className="text-xs font-semibold text-red-400 uppercase tracking-wider">End</div>
          <div className="text-sm font-medium">{String(d.label ?? "End")}</div>
        </div>
      </div>
    </div>
  );
}

/* ── Node Types Map (cast to avoid strict typing issues) ──── */

const execNodeTypes = {
  trigger: memo(ExecTriggerNode),
  action: memo(ExecActionNode),
  llm: memo(ExecLLMNode),
  condition: memo(ExecConditionNode),
  end: memo(ExecEndNode),
};

/* ── Main Component ───────────────────────────────────────── */

export default function ExecutionCanvas() {
  const { canvasNodes, canvasEdges } = useExecutionStore();

  const memoNodes = useMemo(() => canvasNodes, [canvasNodes]);
  const memoEdges = useMemo(
    () =>
      canvasEdges.map((e) => ({
        ...e,
        animated: true,
        style: { stroke: "#52525b" },
      })),
    [canvasEdges]
  );

  if (memoNodes.length === 0) {
    return (
      <div className="flex items-center justify-center h-full bg-neutral-950 text-neutral-600">
        <p className="text-sm">No canvas data loaded</p>
      </div>
    );
  }

  return (
    <ReactFlow
      nodes={memoNodes}
      edges={memoEdges}
      nodeTypes={execNodeTypes as unknown as Record<string, React.ComponentType<NodeProps>>}
      fitView
      proOptions={{ hideAttribution: true }}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      className="bg-neutral-950"
    >
      <Background color="#27272a" gap={20} size={1} />
      <Controls className="!bg-neutral-900 !border-neutral-800 !text-neutral-400 !shadow-none" />
      <MiniMap
        className="!bg-neutral-900 !border-neutral-800"
        nodeStrokeWidth={3}
        nodeColor={(n) => {
          const colors: Record<string, string> = {
            trigger: "#3b82f6",
            action: "#22c55e",
            llm: "#a855f7",
            condition: "#eab308",
            end: "#ef4444",
          };
          return colors[n.type || "default"] || "#52525b";
        }}
      />
    </ReactFlow>
  );
}