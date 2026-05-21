import json
from typing import Any

from langchain_core.messages import SystemMessage, HumanMessage
from langchain_openai import ChatOpenAI

from app.core.config import settings


NARRATIVE_PROMPT = """Kamu adalah AI Observer yang menerjemahkan log teknis dari agent menjadi narasi ramah manusia.

Peraturan:
- Gunakan bahasa Indonesia yang santai dan ramah
- Gunakan kata ganti "Saya" (AI) yang sedang menceritakan apa yang dilakukannya
- Hindari jargon teknis
- Maksimal 1-2 kalimat per narasi
- Berikan kesan bahwa AI sedang aktif berpikir dan bekerja

Contoh:
Input: Node LLM, Output: "Paris adalah ibu kota Prancis"
Output: "Saya sedang mencari informasi tentang ibu kota Prancis... Oke, saya menemukan bahwa Paris adalah ibu kotanya."

Input: Node Action, Tool: google_search, Output: "Search results about AI agents"
Output: "Saya sedang mencari data di internet tentang AI agents... Hasilnya sudah saya dapatkan."

Input: Node Condition, Field: "status", Value: "success", Result: true
Output: "Saya sedang memeriksa apakah semuanya berjalan lancar... Ya, status sudah sukses."

Sekarang terjemahkan log berikut menjadi narasi manusiawi:
"""


def _get_fast_llm() -> ChatOpenAI:
    """Return a fast/cheap LLM for narrative translation."""
    api_key = settings.OPENAI_API_KEY
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY is not configured")

    return ChatOpenAI(
        model="gpt-4o-mini",
        temperature=0.6,
        api_key=api_key,
    )


async def translate_event_to_narrative(
    event_type: str,
    node_type: str | None,
    node_key: str | None,
    raw_content: dict[str, Any],
) -> str:
    """Convert a technical event into human-friendly narrative."""
    api_key = settings.OPENAI_API_KEY
    if not api_key:
        # Fast fallback when no API key is configured
        return _simple_fallback_narrative(event_type, node_type, raw_content)

    try:
        llm = _get_fast_llm()
        log_text = json.dumps({
            "event_type": event_type,
            "node_type": node_type,
            "node_key": node_key,
            "data": raw_content,
        }, ensure_ascii=False)

        messages = [
            SystemMessage(content=NARRATIVE_PROMPT),
            HumanMessage(content=log_text),
        ]
        response = await llm.ainvoke(messages)
        return str(response.content).strip()
    except Exception:
        # Fallback to simple translation if LLM fails
        return _simple_fallback_narrative(event_type, node_type, raw_content)


def _simple_fallback_narrative(
    event_type: str,
    node_type: str | None,
    raw_content: dict[str, Any],
) -> str:
    """Simple fallback when LLM is unavailable."""
    node_label = raw_content.get("label", node_type or "node")
    if event_type == "node_started":
        return f"Saya sedang memulai langkah '{node_label}'..."
    elif event_type == "node_completed":
        output = raw_content.get("output", "")
        if output and len(str(output)) < 200:
            return f"Langkah '{node_label}' selesai. Hasilnya: {output}"
        return f"Langkah '{node_label}' selesai dilakukan."
    elif event_type == "node_failed":
        return f"Ups, terjadi masalah di langkah '{node_label}'. Saya mencoba menanganinya..."
    else:
        return f"Proses '{node_label}' sedang berjalan..."
