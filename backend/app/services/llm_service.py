import os
from typing import Any

from langchain_core.messages import AIMessage, HumanMessage
from langchain_openai import ChatOpenAI

from app.core.config import settings


def get_llm(model: str = "gpt-4o", temperature: float = 0.7, **kwargs: Any) -> ChatOpenAI:
    """Return a LangChain LLM instance based on model name and temperature."""
    api_key = settings.OPENAI_API_KEY or os.environ.get("OPENAI_API_KEY", "")
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY is not configured")

    return ChatOpenAI(
        model=model,
        temperature=temperature,
        api_key=api_key,
        **kwargs,
    )


async def call_llm(prompt: str, model: str = "gpt-4o", temperature: float = 0.7) -> str:
    """Simple async LLM call returning text output."""
    api_key = settings.OPENAI_API_KEY or os.environ.get("OPENAI_API_KEY", "")
    if not api_key:
        # Graceful fallback: return a mock response for demo/testing
        return f"[Mock LLM Response untuk prompt: '{prompt[:60]}...']"

    llm = get_llm(model=model, temperature=temperature)
    messages = [HumanMessage(content=prompt)]
    response = await llm.ainvoke(messages)
    return str(response.content)
