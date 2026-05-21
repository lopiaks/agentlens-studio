"use client";

import { useEffect, useRef, useCallback } from "react";
import { useParams } from "next/navigation";
import { ReactFlowProvider } from "@xyflow/react";
import {
  ArrowLeft,
  Loader2,
  CheckCircle,
  XCircle,
  Clock,
  OctagonX,
  ShieldAlert,
} from "lucide-react";

import { useExecutionStore } from "@/store/useExecutionStore";
import ExecutionCanvas from "@/components/ExecutionCanvas";
import NarrativeFeed from "@/components/NarrativeFeed";
import HitlModal from "@/components/HitlModal";

function ExecutionPageInner() {
  const params = useParams();
  const id = params.id as string;
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    status,
    logs,
    wsConnected,
    hitl,
    setExecutionId,
    setStatus,
    setNodeStatus,
    setCurrentNode,
    addLog,
    setWsConnected,
    setCanvasData,
    setHitl,
    reset,
  } = useExecutionStore();

  const fetchExecution = useCallback(async () => {
    try {
      const res = await fetch(`/api/v1/executions/${id}`);
      if (res.ok) {
        const data = await res.json();
        setStatus(data.status);

        if (data.current_node_key && data.status === "paused") {
          setHitl({
            isPaused: true,
            nodeKey: data.current_node_key,
            nodeType: null,
            currentThought: "Menunggu persetujuan...",
            nodeLabel: data.current_node_key,
          });
        }

        const wfRes = await fetch(`/api/v1/workflows/${data.workflow_id}`);
        if (wfRes.ok) {
          const wf = await wfRes.json();
          const canvas = wf.canvas_data || {};
          const nodes = (canvas.nodes || []).map((n: Record<string, unknown>) => ({
            id: n.id as string,
            type: n.type as string,
            position: n.position as { x: number; y: number },
            data: n.data as Record<string, unknown>,
          }));
          const edges = (canvas.edges || []).map((e: Record<string, unknown>) => ({
            id: e.id as string,
            source: e.source as string,
            target: e.target as string,
            sourceHandle: e.sourceHandle as string | undefined,
            targetHandle: e.targetHandle as string | undefined,
          }));
          setCanvasData(nodes, edges);
        }
      }
    } catch (err) {
      console.error("Failed to fetch execution", err);
    }
  }, [id, setStatus, setCanvasData, setHitl]);

  const fetchLogs = useCallback(async () => {
    try {
      const res = await fetch(`/api/v1/executions/${id}/logs`);
      if (res.ok) {
        const logData = await res.json();
        for (const log of logData) {
          addLog({
            id: log.id,
            nodeKey: log.node_key,
            nodeType: log.node_type,
            eventType: log.event_type,
            rawContent: log.raw_content,
            narrativeContent: log.narrative_content,
            createdAt: log.created_at,
          });
          if (log.node_key) {
            if (log.event_type === "node_completed") {
              setNodeStatus(log.node_key, "completed");
            } else if (log.event_type === "node_failed") {
              setNodeStatus(log.node_key, "failed");
            }
          }
        }
      }
    } catch (err) {
      console.error("Failed to fetch logs", err);
    }
  }, [id, addLog, setNodeStatus]);

  const connectWs = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close();
    }

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsHost = window.location.port === "3000"
      ? `${window.location.hostname}:8000`
      : window.location.host;
    const wsUrl = `${protocol}//${wsHost}/api/v1/ws/executions/${id}`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsConnected(true);
      const heartbeat = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send("ping");
        }
      }, 30000);
      ws.addEventListener("close", () => clearInterval(heartbeat));
    };

    ws.onmessage = (event) => {
      const data = event.data;
      if (data === "pong") return;

      try {
        const msg = JSON.parse(data);

        switch (msg.event_type) {
          case "node_started":
            setNodeStatus(msg.node_key, "started");
            setCurrentNode(msg.node_key);
            addLog({
              id: `live-${msg.node_key}-${Date.now()}`,
              nodeKey: msg.node_key,
              nodeType: msg.node_type,
              eventType: "node_started",
              rawContent: msg.raw_content || {},
              narrativeContent: msg.narrative_content || null,
              createdAt: msg.timestamp || new Date().toISOString(),
            });
            break;

          case "node_completed":
            setNodeStatus(msg.node_key, "completed");
            addLog({
              id: `live-${msg.node_key}-${Date.now()}`,
              nodeKey: msg.node_key,
              nodeType: msg.node_type,
              eventType: "node_completed",
              rawContent: msg.raw_content || {},
              narrativeContent: msg.narrative_content || null,
              createdAt: msg.timestamp || new Date().toISOString(),
            });
            break;

          case "node_failed":
            setNodeStatus(msg.node_key, "failed");
            addLog({
              id: `live-${msg.node_key}-${Date.now()}`,
              nodeKey: msg.node_key,
              nodeType: msg.node_type,
              eventType: "node_failed",
              rawContent: msg.raw_content || {},
              narrativeContent: msg.narrative_content || null,
              createdAt: msg.timestamp || new Date().toISOString(),
            });
            break;

          case "hitl_paused":
            setStatus("paused");
            setNodeStatus(msg.node_key, "paused");
            setHitl({
              isPaused: true,
              nodeKey: msg.node_key,
              nodeType: msg.node_type,
              currentThought: msg.raw_content?.current_thought || "Menunggu persetujuan...",
              nodeLabel: msg.raw_content?.label || msg.node_key,
            });
            addLog({
              id: `live-hitl-${Date.now()}`,
              nodeKey: msg.node_key,
              nodeType: msg.node_type,
              eventType: "hitl_paused",
              rawContent: msg.raw_content || {},
              narrativeContent: `Agent berhenti di node '${msg.raw_content?.label || msg.node_key}'. Menunggu persetujuan Anda.`,
              createdAt: msg.timestamp || new Date().toISOString(),
            });
            break;

          case "execution_status":
            setStatus(msg.status);
            if (msg.status === "completed" || msg.status === "failed" || msg.status === "stopped") {
              setHitl({ isPaused: false });
            }
            if (msg.current_node_key) {
              setCurrentNode(msg.current_node_key);
            }
            break;

          case "emergency_pause":
            setStatus("paused");
            if (msg.node_key) {
              setNodeStatus(msg.node_key, "paused");
              setCurrentNode(msg.node_key);
            }
            addLog({
              id: msg.log_id || `live-emergency-${Date.now()}`,
              nodeKey: msg.node_key || null,
              nodeType: msg.node_type || null,
              eventType: "emergency_pause",
              rawContent: msg.raw_content || {},
              narrativeContent: msg.narrative_content || msg.raw_content?.reason || "Eksekusi dipause otomatis untuk mencegah masalah.",
              createdAt: msg.timestamp || new Date().toISOString(),
            });
            break;

          default:
            if (msg.event_type) {
              addLog({
                id: `live-evt-${Date.now()}`,
                nodeKey: msg.node_key || null,
                nodeType: msg.node_type || null,
                eventType: msg.event_type,
                rawContent: msg.raw_content || {},
                narrativeContent: msg.narrative_content || null,
                createdAt: msg.timestamp || new Date().toISOString(),
              });
            }
            break;
        }
      } catch {
        // Not JSON
      }
    };

    ws.onclose = () => {
      setWsConnected(false);
      reconnectRef.current = setTimeout(() => {
        const currentStatus = useExecutionStore.getState().status;
        if (currentStatus === "running" || currentStatus === "paused") {
          connectWs();
        }
      }, 3000);
    };

    ws.onerror = () => {
      ws.close();
    };
  }, [id, setWsConnected, setNodeStatus, setCurrentNode, addLog, setStatus, setHitl]);

  useEffect(() => {
    reset();
    setExecutionId(id);
    fetchExecution();
    fetchLogs();
    connectWs();

    return () => {
      if (wsRef.current) wsRef.current.close();
      if (reconnectRef.current) clearTimeout(reconnectRef.current);
    };
  }, [id]);

  useEffect(() => {
    if (status !== "running") return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/v1/executions/${id}`);
        if (res.ok) {
          const data = await res.json();
          setStatus(data.status);
        }
      } catch {
        // ignore
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [status, id, setStatus]);

  const handleKill = async () => {
    if (!confirm("Yakin ingin menghentikan agent secara total?")) return;
    try {
      await fetch(`/api/v1/executions/${id}/kill`, { method: "POST" });
      setStatus("stopped");
      setHitl({ isPaused: false });
      addLog({
        id: `kill-${Date.now()}`,
        nodeKey: null,
        nodeType: null,
        eventType: "execution_stopped",
        rawContent: {},
        narrativeContent: "Agent telah dihentikan oleh pengguna.",
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error("Kill failed", err);
    }
  };

  const isRunning = status === "running";
  const isSuccess = status === "completed";
  const isFailed = status === "failed";
  const isPaused = status === "paused";
  const isStopped = status === "stopped";
  const isActive = isRunning || isPaused;

  return (
    <main className="h-screen flex flex-col bg-neutral-950">
      {/* HITL Modal */}
      <HitlModal />

      {/* Top Bar */}
      <div className="h-12 border-b border-neutral-800 bg-neutral-900 flex items-center justify-between px-4 shrink-0">
        <div className="flex items-center gap-3">
          <a
            href="/workflows"
            className="p-1.5 rounded-md text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
          </a>
          <div>
            <h1 className="text-sm font-semibold text-white">Execution Monitor</h1>
            <p className="text-[10px] text-neutral-500 font-mono">{id}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isRunning && (
            <span className="flex items-center gap-1.5 rounded-full bg-yellow-500/10 px-3 py-1 text-xs font-medium text-yellow-400">
              <Clock className="h-3.5 w-3.5" /> Running
            </span>
          )}
          {isPaused && (
            <span className="flex items-center gap-1.5 rounded-full bg-orange-500/10 px-3 py-1 text-xs font-medium text-orange-400 animate-pulse">
              <ShieldAlert className="h-3.5 w-3.5" /> Paused — Menunggu Approval
            </span>
          )}
          {isSuccess && (
            <span className="flex items-center gap-1.5 rounded-full bg-green-500/10 px-3 py-1 text-xs font-medium text-green-400">
              <CheckCircle className="h-3.5 w-3.5" /> Completed
            </span>
          )}
          {isFailed && (
            <span className="flex items-center gap-1.5 rounded-full bg-red-500/10 px-3 py-1 text-xs font-medium text-red-400">
              <XCircle className="h-3.5 w-3.5" /> Failed
            </span>
          )}
          {isStopped && (
            <span className="flex items-center gap-1.5 rounded-full bg-red-500/10 px-3 py-1 text-xs font-medium text-red-400">
              <OctagonX className="h-3.5 w-3.5" /> Stopped
            </span>
          )}

          <span
            className={`h-2 w-2 rounded-full ${
              wsConnected ? "bg-green-500 animate-pulse" : "bg-red-500"
            }`}
            title={wsConnected ? "WebSocket connected" : "WebSocket disconnected"}
          />

          {/* Global Kill Switch */}
          {isActive && (
            <button
              onClick={handleKill}
              className="flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-500 transition-colors"
              title="Hentikan agent secara total"
            >
              <OctagonX className="h-3.5 w-3.5" />
              STOP AGENT
            </button>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        <div className="flex-1 relative">
          <ReactFlowProvider>
            <ExecutionCanvas />
          </ReactFlowProvider>

          {isRunning && logs.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center bg-neutral-950/50 pointer-events-none">
              <div className="flex flex-col items-center gap-3 text-neutral-400">
                <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
                <p className="text-sm">Agent sedang berjalan...</p>
              </div>
            </div>
          )}
        </div>

        <div className="w-[380px] border-l border-neutral-800 bg-neutral-900/50 flex flex-col shrink-0">
          <NarrativeFeed />
        </div>
      </div>
    </main>
  );
}

export default function ExecutionPage() {
  return <ExecutionPageInner />;
}