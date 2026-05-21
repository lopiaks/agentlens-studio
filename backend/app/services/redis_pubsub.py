"""Redis Pub/Sub helper for bridging Celery worker and WebSocket connections."""

import json
from typing import Any

import redis

from app.core.config import settings

_redis_client: redis.Redis | None = None


def get_redis() -> redis.Redis:
    global _redis_client
    if _redis_client is None:
        _redis_client = redis.from_url(settings.REDIS_URL, decode_responses=True)
    return _redis_client


def get_channel_name(execution_id: str) -> str:
    return f"execution:{execution_id}"


def publish_event(execution_id: str, event: dict[str, Any]) -> None:
    """Publish an event to Redis channel for a given execution."""
    r = get_redis()
    channel = get_channel_name(execution_id)
    r.publish(channel, json.dumps(event))


def get_pubsub() -> redis.client.PubSub:
    """Get a new PubSub instance for subscribing."""
    r = get_redis()
    return r.pubsub()
