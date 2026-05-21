from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api.v1.api import api_router
from app.core.config import settings
from app.db.session import engine
from app.models import Base
from app.services.checkpoint import setup_checkpointer
from app.services.templates import seed_templates


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    print(f"🚀 {settings.PROJECT_NAME} v{settings.VERSION} starting up...")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await conn.execute(text("ALTER TABLE executions ADD COLUMN IF NOT EXISTS celery_task_id VARCHAR(100)"))
    await setup_checkpointer()
    from app.db.session import AsyncSessionLocal
    async with AsyncSessionLocal() as db:
        await seed_templates(db)
    print("✅ Database tables ensured")
    yield
    # Shutdown
    await engine.dispose()
    print("👋 Shutting down gracefully...")


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    lifespan=lifespan,
    docs_url="/docs" if settings.DEBUG else None,
    redoc_url="/redoc" if settings.DEBUG else None,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# API Routes
app.include_router(api_router, prefix="/api/v1")


@app.get("/")
async def root():
    return {"message": "Welcome to AgentLens Studio API", "version": settings.VERSION}
