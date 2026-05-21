"use client";

import { useEffect, useRef } from "react";
import { useExecutionStore, type NarrativeLog } from "@/store/useExecutionStore";
import {
  MessageCircle,
  CheckCircle,
  XCircle,
  Loader2,
} from "lucide-react";

function logIcon(eventType: string) {
  switch (eventType) {
    case "node_started":
      return <Loader2 className="h-3.5 w-3.5 text-blue-400 animate-spin" />;
    case "node_completed":
      return <CheckCircle className="h-3.5 w-3.5 text-green-400" />;
    case "node_failed":
      return <XCircle className="h-3.5 w-3.5 text-red-400" />;
    default:
      return <MessageCircle className="h-3.5 w-3.5 text-neutral-500" />;
  }
}

function logBorder(eventType: string) {
  switch (eventType) {
    case "node_started":
      return "border-l-blue-500";
    case "node_completed":
      return "border-l-green-500";
    case "node_failed":
      return "border-l-red-500";
    default:
      return "border-l-neutral-600";
  }
}

function LogEntry({ log, isNew }: { log: NarrativeLog; isNew: boolean }) {
  const time = log.createdAt
    ? new Date(log.createdAt).toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "";

  const label = (log.rawContent?.label as string) || log.nodeType || "Node";

  return (
    <div
      className={`border-l-2 ${logBorder(log.eventType)} pl-3 py-2 ${
        isNew ? "animate-fadeIn" : ""
      }`}
    >
      <div className="flex items-center gap-2 mb-0.5">
        {logIcon(log.eventType)}
        <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
          {label}
        </span>
        <span className="text-[10px] text-neutral-600 font-mono ml-auto">
          {time}
        </span>
      </div>
      <p className="text-sm text-neutral-200 leading-relaxed pl-5">
        {log.narrativeContent || fallbackNarrative(log)}
      </p>
    </div>
  );
}

function fallbackNarrative(log: NarrativeLog): string {
  const label = (log.rawContent?.label as string) || "Node";
  if (log.eventType === "node_started") return `Memulai langkah '${label}'...`;
  if (log.eventType === "node_completed") {
    const output = log.rawContent?.output;
    if (output && String(output).length < 150) {
      return `Langkah '${label}' selesai. Hasilnya: ${output}`;
    }
    return `Langkah '${label}' selesai.`;
  }
  if (log.eventType === "node_failed") {
    const error = log.rawContent?.error || "Unknown error";
    return `Error di langkah '${label}': ${error}`;
  }
  return `Proses '${label}' sedang berjalan...`;
}

export default function NarrativeFeed() {
  const { logs, wsConnected, status } = useExecutionStore();
  const bottomRef = useRef<HTMLDivElement>(null);
  const prevCountRef = useRef(0);

  useEffect(() => {
    if (logs.length > prevCountRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
    prevCountRef.current = logs.length;
  }, [logs.length]);

  const isRunning = status === "running";

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-800">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-white">Flight Recorder</h3>
          {wsConnected && (
            <span className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
          )}
          {!wsConnected && (
            <span className="h-2 w-2 rounded-full bg-red-500" />
          )}
        </div>
        <div className="flex items-center gap-2">
          {isRunning && (
            <span className="flex items-center gap-1 text-[10px] text-yellow-400 bg-yellow-500/10 px-2 py-0.5 rounded-full">
              <Loader2 className="h-2.5 w-2.5 animate-spin" /> Live
            </span>
          )}
          {!isRunning && status === "completed" && (
            <span className="flex items-center gap-1 text-[10px] text-green-400 bg-green-500/10 px-2 py-0.5 rounded-full">
              <CheckCircle className="h-2.5 w-2.5" /> Done
            </span>
          )}
          {!isRunning && status === "failed" && (
            <span className="flex items-center gap-1 text-[10px] text-red-400 bg-red-500/10 px-2 py-0.5 rounded-full">
              <XCircle className="h-2.5 w-2.5" /> Failed
            </span>
          )}
          <span className="text-[10px] text-neutral-600 font-mono">
            {logs.length} events
          </span>
        </div>
      </div>

      {/* Logs */}
      <div className="flex-1 overflow-y-auto p-4 space-y-1">
        {logs.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-neutral-600 gap-2">
            <MessageCircle className="h-8 w-8" />
            <p className="text-xs">Menunggu event dari agent...</p>
            {wsConnected && (
              <p className="text-[10px] text-neutral-700">
                WebSocket connected, menunggu eksekusi dimulai
              </p>
            )}
          </div>
        )}
        {logs.map((log, i) => (
          <LogEntry
            key={log.id || i}
            log={log}
            isNew={i >= prevCountRef.current - 1 && i === logs.length - 1}
          />
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}