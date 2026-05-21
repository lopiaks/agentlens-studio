import { create } from "zustand";
import { Node, Edge } from "@xyflow/react";

export interface NarrativeLog {
  id: string;
  nodeKey: string | null;
  nodeType: string | null;
  eventType: string;
  rawContent: Record<string, unknown>;
  narrativeContent: string | null;
  createdAt: string;
}

export type NodeExecutionStatus = "idle" | "started" | "completed" | "failed" | "paused";

export interface HitlState {
  isPaused: boolean;
  nodeKey: string | null;
  nodeType: string | null;
  currentThought: string;
  nodeLabel: string;
}

interface ExecutionState {
  executionId: string | null;
  status: string;
  currentNodeKey: string | null;
  nodeStatuses: Record<string, NodeExecutionStatus>;
  logs: NarrativeLog[];
  wsConnected: boolean;
  error: string | null;
  hitl: HitlState;

  canvasNodes: Node[];
  canvasEdges: Edge[];

  setExecutionId: (id: string) => void;
  setStatus: (status: string) => void;
  setCurrentNode: (nodeKey: string | null) => void;
  setNodeStatus: (nodeKey: string, status: NodeExecutionStatus) => void;
  addLog: (log: NarrativeLog) => void;
  setWsConnected: (connected: boolean) => void;
  setError: (error: string | null) => void;
  setCanvasData: (nodes: Node[], edges: Edge[]) => void;
  setHitl: (hitl: Partial<HitlState>) => void;
  clearHitl: () => void;
  reset: () => void;
}

const defaultHitl: HitlState = {
  isPaused: false,
  nodeKey: null,
  nodeType: null,
  currentThought: "",
  nodeLabel: "",
};

export const useExecutionStore = create<ExecutionState>((set) => ({
  executionId: null,
  status: "running",
  currentNodeKey: null,
  nodeStatuses: {},
  logs: [],
  wsConnected: false,
  error: null,
  hitl: defaultHitl,
  canvasNodes: [],
  canvasEdges: [],

  setExecutionId: (id) => set({ executionId: id }),
  setStatus: (status) => set({ status }),
  setCurrentNode: (nodeKey) => set({ currentNodeKey: nodeKey }),
  setNodeStatus: (nodeKey, status) =>
    set((state) => ({
      nodeStatuses: { ...state.nodeStatuses, [nodeKey]: status },
    })),
  addLog: (log) =>
    set((state) => {
      const duplicate = state.logs.some((existing) => {
        if (existing.id && log.id && existing.id === log.id) return true;
        return (
          existing.nodeKey === log.nodeKey &&
          existing.eventType === log.eventType &&
          existing.createdAt === log.createdAt
        );
      });
      if (duplicate) return state;
      return { logs: [...state.logs, log] };
    }),
  setWsConnected: (connected) => set({ wsConnected: connected }),
  setError: (error) => set({ error }),
  setCanvasData: (nodes, edges) => set({ canvasNodes: nodes, canvasEdges: edges }),
  setHitl: (hitl) =>
    set((state) => ({
      hitl: { ...state.hitl, ...hitl },
    })),
  clearHitl: () => set({ hitl: defaultHitl }),
  reset: () =>
    set({
      executionId: null,
      status: "running",
      currentNodeKey: null,
      nodeStatuses: {},
      logs: [],
      wsConnected: false,
      error: null,
      hitl: defaultHitl,
      canvasNodes: [],
      canvasEdges: [],
    }),
}));