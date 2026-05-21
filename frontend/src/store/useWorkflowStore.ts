import { create } from "zustand";
import { Node, Edge, XYPosition } from "@xyflow/react";

export type NodeType = "trigger" | "action" | "llm" | "condition" | "end";

export interface NodeData {
  label: string;
  prompt?: string;
  model?: string;
  temperature?: number;
  toolName?: string;
  arguments?: Record<string, unknown>;
  comparisonField?: string;
  comparisonValue?: string;
  approvalRequired?: boolean;
  [key: string]: unknown;
}

interface WorkflowState {
  nodes: Node<NodeData>[];
  edges: Edge[];
  selectedNodeId: string | null;
  workflowId: string | null;
  workflowName: string;
  hasChanges: boolean;

  setNodes: (nodes: Node<NodeData>[] | ((prev: Node<NodeData>[]) => Node<NodeData>[])) => void;
  setEdges: (edges: Edge[] | ((prev: Edge[]) => Edge[])) => void;
  addNode: (type: NodeType, position: XYPosition) => void;
  updateNodeData: (nodeId: string, data: Partial<NodeData>) => void;
  selectNode: (nodeId: string | null) => void;
  setWorkflowId: (id: string | null) => void;
  setWorkflowName: (name: string) => void;
  markSaved: () => void;
  loadCanvas: (nodes: Node<NodeData>[], edges: Edge[]) => void;
  deleteNode: (nodeId: string) => void;
}

const nodeColors: Record<NodeType, string> = {
  trigger: "#3b82f6",
  action: "#22c55e",
  llm: "#a855f7",
  condition: "#eab308",
  end: "#ef4444",
};

const nodeDefaults: Record<NodeType, { label: string } & Partial<NodeData>> = {
  trigger: { label: "Trigger", prompt: "", model: "gpt-4o" },
  action: { label: "Action", toolName: "search", arguments: {} },
  llm: { label: "LLM", prompt: "", model: "gpt-4o", temperature: 0.7 },
  condition: { label: "Condition", comparisonField: "", comparisonValue: "" },
  end: { label: "End" },
};

const generateId = (prefix: string, existingIds: Set<string>) => {
  let counter = 1;
  let id = `${prefix}_${counter}`;
  while (existingIds.has(id)) {
    counter += 1;
    id = `${prefix}_${counter}`;
  }
  return id;
};

export const useWorkflowStore = create<WorkflowState>((set, get) => ({
  nodes: [],
  edges: [],
  selectedNodeId: null,
  workflowId: null,
  workflowName: "Untitled Workflow",
  hasChanges: false,

  setNodes: (updater) =>
    set((state) => ({
      nodes: typeof updater === "function" ? (updater as (prev: Node<NodeData>[]) => Node<NodeData>[])(state.nodes) : updater,
      hasChanges: true,
    })),

  setEdges: (updater) =>
    set((state) => ({
      edges: typeof updater === "function" ? (updater as (prev: Edge[]) => Edge[])(state.edges) : updater,
      hasChanges: true,
    })),

  addNode: (type, position) => {
    const existingIds = new Set(get().nodes.map((node) => node.id));
    const id = generateId(type, existingIds);
    const defaults = nodeDefaults[type];
    const newNode: Node<NodeData> = {
      id,
      type,
      position,
      data: { ...defaults, color: nodeColors[type] } as NodeData,
    };
    set((state) => ({
      nodes: [...state.nodes, newNode],
      selectedNodeId: id,
      hasChanges: true,
    }));
  },

  updateNodeData: (nodeId, data) =>
    set((state) => ({
      nodes: state.nodes.map((n) =>
        n.id === nodeId ? { ...n, data: { ...n.data, ...data } } : n
      ),
      hasChanges: true,
    })),

  selectNode: (nodeId) => set({ selectedNodeId: nodeId }),

  setWorkflowId: (id) => set({ workflowId: id }),
  setWorkflowName: (name) => set({ workflowName: name }),

  markSaved: () => set({ hasChanges: false }),

  loadCanvas: (nodes, edges) =>
    set({ nodes, edges, hasChanges: false, selectedNodeId: null }),

  deleteNode: (nodeId) =>
    set((state) => ({
      nodes: state.nodes.filter((n) => n.id !== nodeId),
      edges: state.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
      selectedNodeId: state.selectedNodeId === nodeId ? null : state.selectedNodeId,
      hasChanges: true,
    })),
}));
