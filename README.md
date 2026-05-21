# AgentLens Studio

AgentLens Studio is a visual orchestration and observability layer for AI agents. It lets you design agent SOPs on a node canvas, run them in the backend, watch every step in a live Flight Recorder, and pause/modify/stop the agent with Human-in-the-Loop controls.

## Features

- Visual Workflow Builder powered by React Flow
- Template Marketplace with ready-to-use agent recipes
- FastAPI backend with PostgreSQL, Redis, and Celery
- LLM/action/condition/end node execution
- Real-time WebSocket Flight Recorder
- Human-in-the-Loop approval gates
- Modify input and redirect node while an agent is paused
- Global STOP AGENT kill switch
- LangGraph PostgresSaver checkpoints for persistent execution state

## Tech Stack

Frontend: Next.js 15, React Flow, Zustand, TanStack Query, TailwindCSS, Framer Motion, Sonner.

Backend: FastAPI, SQLAlchemy async, PostgreSQL 16, Redis 7, Celery, LangGraph/LangChain, PostgresSaver.

## Quick Start

### 1. Start infrastructure

```bash
cd AgentLens
docker-compose up -d
```

### 2. Start backend

```bash
cd AgentLens/backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

Health check:

```bash
curl http://localhost:8000/api/v1/health
```

### 3. Start frontend

```bash
cd AgentLens/frontend
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

## Using the Visual Builder

1. Open `/workflows`.
2. Create a blank workflow or open `/templates` and click **Use Template**.
3. Drag nodes from the left palette: Trigger, LLM, Action, Condition, End.
4. Click a node to edit label, prompt, model, tool args, condition, or HITL approval.
5. Connect nodes with edges.
6. Click **Save**.
7. Click **Run** to start execution.

## Template Marketplace

Open `/templates` to import seeded workflows:

- Competitor Research Agent
- Content Repurposing Agent
- Customer Support Router

Click **Use Template** to create a new workflow and jump directly to the canvas editor.

## Human-in-the-Loop (HITL)

Any LLM, Action, or Condition node can be marked **Require Approval (HITL)**.

When execution reaches that node:

1. Backend stores a checkpoint.
2. Execution status changes to `paused`.
3. The frontend receives `hitl_paused` over WebSocket.
4. A modal appears with current thought/context.
5. You can approve, modify input, redirect to another node, or stop the agent.

## Main API Endpoints

```txt
GET    /api/v1/health
GET    /api/v1/workflows
POST   /api/v1/workflows
GET    /api/v1/workflows/{id}
PUT    /api/v1/workflows/{id}/canvas
POST   /api/v1/workflows/{id}/execute
GET    /api/v1/executions/{id}
GET    /api/v1/executions/{id}/logs
POST   /api/v1/executions/{id}/approve
POST   /api/v1/executions/{id}/modify
POST   /api/v1/executions/{id}/redirect
POST   /api/v1/executions/{id}/kill
GET    /api/v1/templates
POST   /api/v1/templates/{id}/import
WS     /api/v1/ws/executions/{id}
```

## Notes

- Without `OPENAI_API_KEY`, LLM calls use mock responses for local demos.
- Template seed data is inserted automatically on backend startup.
- LangGraph checkpoint tables are created automatically on startup.
