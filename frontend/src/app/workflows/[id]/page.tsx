"use client";

import { ReactFlowProvider } from "@xyflow/react";
import { useParams } from "next/navigation";
import WorkflowBuilder from "@/components/WorkflowBuilder";

export default function WorkflowPage() {
  const params = useParams();
  const id = params.id as string;

  return (
    <ReactFlowProvider>
      <WorkflowBuilder workflowId={id} />
    </ReactFlowProvider>
  );
}
