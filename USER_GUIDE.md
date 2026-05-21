# AgentLens Studio User Guide

This guide walks you through creating and running your first AI agent workflow.

## 1. Open AgentLens

Start the backend and frontend, then open `http://localhost:3000` and click **Open Workflows**.

## 2. Start from a Template

1. Click **Templates** or open `/templates`.
2. Choose a template: Competitor Research Agent, Content Repurposing Agent, or Customer Support Router.
3. Click **Use Template**.
4. AgentLens imports the template and opens it in the Visual Builder.

## 3. Understand the Canvas

Each workflow is made of connected nodes:

- **Trigger** starts the workflow.
- **LLM** asks an AI model to reason, summarize, classify, or write.
- **Action** runs a tool such as search or scrape.
- **Condition** chooses a path based on previous output.
- **End** finishes the workflow.

Click any node to open the configuration sidebar.

## 4. Edit a Node

You can change label, prompt, model, temperature, tool name, JSON arguments, condition rules, and approval settings. Use `{last_output}` to pass data from the previous node.

## 5. Enable Human Approval

For any LLM, Action, or Condition node:

1. Click the node.
2. Enable **Require Approval (HITL)**.
3. Click **Save**.

When the agent reaches that node, it pauses and asks for approval.

## 6. Run the Agent

Click **Save**, then **Run**. AgentLens opens the Execution Monitor with canvas highlighting and Flight Recorder logs.

## 7. Use HITL Controls

When the modal appears, choose:

- **Approve & Lanjutkan** to continue.
- **Modify Input** to change the next instruction.
- **Redirect ke Node Lain** to jump to another node ID.
- **STOP AGENT** to stop execution immediately.

## 8. Review Results

When complete, review the Flight Recorder timeline. Failed nodes are marked red and paused nodes are marked yellow.

## Tips

- Start with templates before building from scratch.
- Keep prompts short and explicit.
- Use approval gates on risky actions or final outputs.
- Use STOP AGENT if the workflow behaves unexpectedly.
