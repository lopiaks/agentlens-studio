"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  useReactFlow,
  Panel,
  type Connection,
  type Edge,
  type Node,
  type XYPosition,
  addEdge,
  applyNodeChanges,
  applyEdgeChanges,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Play,
  Wrench,
  Brain,
  GitBranch,
  Flag,
  Save,
  Plus,
  Loader2,
  Check,
  ArrowLeft,
  Rocket,
} from "lucide-react";

import { useWorkflowStore, type NodeType, type NodeData } from "@/store/useWorkflowStore";
import TriggerNode from "@/components/nodes/TriggerNode";
import ActionNode from "@/components/nodes/ActionNode";
import LLMNode from "@/components/nodes/LLMNode";
import ConditionNode from "@/components/nodes/ConditionNode";
import EndNode from "@/components/nodes/EndNode";
import NodeConfigSidebar from "@/components/NodeConfigSidebar";

const nodeTypes = {
  trigger: TriggerNode,
  action: ActionNode,
  llm: LLMNode,
  condition: ConditionNode,
  end: EndNode,
};

const paletteItems: { type: NodeType; label: string; icon: React.ReactNode; color: string }[] = [
  { type: "trigger", label: "Trigger", icon: <Play className="h-4 w-4" />, color: "text-blue-400" },
  { type: "action", label: "Action", icon: <Wrench className="h-4 w-4" />, color: "text-green-400" },
  { type: "llm", label: "LLM", icon: <Brain className="h-4 w-4" />, color: "text-purple-400" },
  { type: "condition", label: "Condition", icon: <GitBranch className="h-4 w-4" />, color: "text-yellow-400" },
  { type: "end", label: "End", icon: <Flag className="h-4 w-4" />, color: "text-red-400" },
];

export default function WorkflowBuilder({ workflowId }: { workflowId: string }) {
  const {
    nodes,
    edges,
    selectedNodeId,
    hasChanges,
    workflowName,
    setNodes,
    setEdges,
    addNode,
    selectNode,
    setWorkflowId,
    setWorkflowName,
    loadCanvas,
    markSaved,
  } = useWorkflowStore();

  const { screenToFlowPosition } = useReactFlow();
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saved">("idle");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setWorkflowId(workflowId);
    fetchWorkflow();
  }, [workflowId]);

  const fetchWorkflow = async () => {
    try {
      const res = await fetch(`/api/v1/workflows/${workflowId}`);
      if (res.ok) {
        const data = await res.json();
        setWorkflowName(data.name);
        const canvas = data.canvas_data || {};
        const loadedNodes = (canvas.nodes || []).map((n: Record<string, unknown>) => ({
          id: n.id as string,
          type: n.type as string,
          position: n.position as XYPosition,
          data: n.data as Record<string, unknown>,
        })) as Node<Record<string, unknown>>[];
        const loadedEdges = (canvas.edges || []).map((e: Record<string, unknown>) => ({
          id: e.id as string,
          source: e.source as string,
          target: e.target as string,
          sourceHandle: e.sourceHandle as string | undefined,
          targetHandle: e.targetHandle as string | undefined,
        })) as Edge[];
        loadCanvas(loadedNodes as unknown as Node<NodeData>[], loadedEdges);
      }
    } catch (err) {
      console.error("Failed to load workflow", err);
    } finally {
      setLoading(false);
    }
  };

  const onNodesChange = useCallback(
    (changes: unknown[]) => {
      setNodes((nds) => applyNodeChanges(changes as Parameters<typeof applyNodeChanges>[0], nds) as Node<NodeData>[]);
    },
    [setNodes]
  );

  const onEdgesChange = useCallback(
    (changes: unknown[]) => {
      setEdges((eds) => applyEdgeChanges(changes as Parameters<typeof applyEdgeChanges>[0], eds));
    },
    [setEdges]
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      setEdges((eds) => addEdge({ ...connection, animated: true, style: { stroke: "#52525b" } }, eds));
    },
    [setEdges]
  );

  const onNodeClick = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      selectNode(node.id);
    },
    [selectNode]
  );

  const onPaneClick = useCallback(() => {
    selectNode(null);
  }, [selectNode]);

  const handleDragStart = (event: React.DragEvent, nodeType: NodeType) => {
    event.dataTransfer.setData("application/reactflow", nodeType);
    event.dataTransfer.effectAllowed = "copy";
  };

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      const type = event.dataTransfer.getData("application/reactflow") as NodeType;
      if (!type) return;
      const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });
      addNode(type, position);
    },
    [screenToFlowPosition, addNode]
  );

  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const canvasData = {
        nodes: nodes.map((n) => ({
          id: n.id,
          type: n.type,
          position: n.position,
          data: n.data,
        })),
        edges: edges.map((e) => ({
          id: e.id,
          source: e.source,
          target: e.target,
          sourceHandle: e.sourceHandle,
          targetHandle: e.targetHandle,
        })),
      };
      const res = await fetch(`/api/v1/workflows/${workflowId}/canvas`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(canvasData),
      });
      if (res.ok) {
        markSaved();
        setSaveStatus("saved");
        setTimeout(() => setSaveStatus("idle"), 2000);
      }
    } catch (err) {
      console.error("Save failed", err);
    } finally {
      setSaving(false);
    }
  };

  const [running, setRunning] = useState(false);

  const handleRun = async () => {
    setRunning(true);
    try {
      const res = await fetch(`/api/v1/workflows/${workflowId}/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Workflow execution started from UI" }),
      });
      if (res.ok) {
        const data = await res.json();
        setSaveStatus("saved");
        setTimeout(() => setSaveStatus("idle"), 2000);
        // Redirect to execution detail page
        window.location.href = `/executions/${data.execution_id}`;
      }
    } catch (err) {
      console.error("Run failed", err);
    } finally {
      setRunning(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-neutral-950">
        <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full bg-neutral-950">
      {/* Left Palette */}
      <div className="w-16 border-r border-neutral-800 bg-neutral-900 flex flex-col items-center py-4 gap-3">
        <div className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider mb-2">Nodes</div>
        {paletteItems.map((item) => (
          <div
            key={item.type}
            draggable
            onDragStart={(e) => handleDragStart(e, item.type)}
            className="flex flex-col items-center gap-1 p-2 rounded-lg cursor-grab hover:bg-neutral-800 transition-colors"
            title={`Drag to add ${item.label}`}
          >
            <div className={`${item.color}`}>{item.icon}</div>
            <span className="text-[9px] text-neutral-400">{item.label}</span>
          </div>
        ))}
      </div>

      {/* Canvas + Toolbar */}
      <div className="flex-1 flex flex-col relative">
        {/* Toolbar */}
        <div className="h-12 border-b border-neutral-800 bg-neutral-900 flex items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <a
              href="/"
              className="p-1.5 rounded-md text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
            </a>
            <h1 className="text-sm font-semibold text-white truncate max-w-[300px]">{workflowName}</h1>
            {hasChanges && <span className="text-[10px] text-yellow-500">• Unsaved changes</span>}
          </div>
          <div className="flex items-center gap-2">
            {saveStatus === "saved" && (
              <span className="flex items-center gap-1 text-xs text-green-400">
                <Check className="h-3 w-3" /> Saved
              </span>
            )}
            <button
              onClick={handleRun}
              disabled={running}
              className="flex items-center gap-1.5 rounded-md bg-green-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {running ? <Loader2 className="h-3 w-3 animate-spin" /> : <Rocket className="h-3 w-3" />}
              Run
            </button>
            <button
              onClick={handleSave}
              disabled={saving || !hasChanges}
              className="flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
              Save
            </button>
          </div>
        </div>

        {/* React Flow Canvas */}
        <div className="flex-1">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={onNodeClick}
            onPaneClick={onPaneClick}
            onDrop={onDrop}
            onDragOver={onDragOver}
            nodeTypes={nodeTypes}
            fitView
            deleteKeyCode="Delete"
            selectionKeyCode="Shift"
            multiSelectionKeyCode="Control"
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
            <Panel position="top-right" className="m-2">
              <button
                onClick={() => addNode("llm", { x: 100, y: 100 })}
                className="flex items-center gap-1.5 rounded-md bg-neutral-800 border border-neutral-700 px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-700 transition-colors"
              >
                <Plus className="h-3 w-3" /> Add Node
              </button>
            </Panel>
          </ReactFlow>
        </div>
      </div>

      {/* Right Config Sidebar */}
      {selectedNodeId && <NodeConfigSidebar />}
    </div>
  );
}
