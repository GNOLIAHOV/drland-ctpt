import logging
import os
import re
import time
from collections import deque
from typing import Deque, Dict, List
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage
from pydantic import BaseModel, Field
import uvicorn

from app.agent import (
    execute_agent_chat,
    get_live_brand_name,
    get_live_contact_hotline,
    get_live_houses_summary,
)

load_dotenv()
logger = logging.getLogger("ai_main")

_ENABLE_DOCS = os.getenv("ENABLE_DOCS", "").strip().lower() == "true"

app = FastAPI(
    title="AI Booking Agent API",
    description="Trợ lý Tư vấn & Đặt lịch xem phòng (kết nối qua core-api)",
    version="1.0.0",
    docs_url="/docs" if _ENABLE_DOCS else None,
    redoc_url="/redoc" if _ENABLE_DOCS else None,
    openapi_url="/openapi.json" if _ENABLE_DOCS else None,
)

_DEFAULT_CORS_ORIGINS = [
    "http://localhost:5174",
    "http://127.0.0.1:5174",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://client-chat-ui-production.up.railway.app",
    "https://admin-dashboard-production-df3d6636.up.railway.app",
]


def _get_allowed_origins() -> List[str]:
    raw = os.getenv("CORS_ORIGINS", "").strip()
    if not raw:
        return _DEFAULT_CORS_ORIGINS
    origins = [o.strip().rstrip("/") for o in raw.split(",") if o.strip()]
    return [o for o in origins if o != "*"] or _DEFAULT_CORS_ORIGINS


app.add_middleware(
    CORSMiddleware,
    allow_origins=_get_allowed_origins(),
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next) -> Response:
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


# In-memory bounded session history & per-IP rate limiting
chat_histories: Dict[str, List[BaseMessage]] = {}
_MAX_CHAT_SESSIONS = 500
_MAX_HISTORY_MESSAGES = 30  # Giữ tối đa 15 lượt trao đổi gần nhất/phiên

_rate_buckets: Dict[str, Deque[float]] = {}
_session_rate_buckets: Dict[str, Deque[float]] = {}
_global_rate_bucket: Deque[float] = deque()
_MAX_RATE_TRACKED_IPS = 2000
_CHAT_RATE_LIMIT = int(os.getenv("CHAT_RATE_LIMIT_PER_MIN", "20"))
_CHAT_SESSION_RATE_LIMIT = int(os.getenv("CHAT_SESSION_RATE_LIMIT_PER_MIN", "15"))
_CHAT_GLOBAL_RATE_LIMIT = int(os.getenv("CHAT_GLOBAL_RATE_LIMIT_PER_MIN", "120"))
_CHAT_RATE_WINDOW_SEC = 60.0
_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def _sanitize_message(text: str) -> str:
    return _CONTROL_CHARS_RE.sub("", text).strip()


def _extract_client_ip(request: Request) -> str:
    xff = request.headers.get("x-forwarded-for", "").strip()
    if xff:
        return xff.split(",")[0].strip() or "unknown"
    return request.client.host if request.client else "unknown"


def _consume_bucket(
    buckets: Dict[str, Deque[float]], key: str, limit: int, now: float
) -> bool:
    cutoff = now - _CHAT_RATE_WINDOW_SEC
    bucket = buckets.get(key)
    if bucket is None:
        if len(buckets) >= _MAX_RATE_TRACKED_IPS:
            oldest_key = next(iter(buckets))
            buckets.pop(oldest_key, None)
        bucket = deque()
        buckets[key] = bucket
    while bucket and bucket[0] <= cutoff:
        bucket.popleft()
    if len(bucket) >= limit:
        return False
    bucket.append(now)
    return True


def _check_rate_limit(
    client_ip: str, session_id: str | None = None, now: float | None = None
) -> bool:
    """
    Three-tier sliding-window rate limiter protecting LLM quota:
    1. Global service circuit breaker (blocks distributed botnets draining Gemini API quota).
    2. Per-IP sliding window.
    3. Per-session_id sliding window (blocks rotating-IP spam against a single session).
    """
    ts = now if now is not None else time.monotonic()
    cutoff = ts - _CHAT_RATE_WINDOW_SEC

    # Check global circuit breaker without consuming if already saturated
    while _global_rate_bucket and _global_rate_bucket[0] <= cutoff:
        _global_rate_bucket.popleft()
    if len(_global_rate_bucket) >= _CHAT_GLOBAL_RATE_LIMIT:
        return False

    if not _consume_bucket(_rate_buckets, client_ip, _CHAT_RATE_LIMIT, ts):
        return False

    if session_id and not _consume_bucket(
        _session_rate_buckets, session_id, _CHAT_SESSION_RATE_LIMIT, ts
    ):
        return False

    _global_rate_bucket.append(ts)
    return True


def get_session_history(session_id: str) -> List[BaseMessage]:
    if session_id not in chat_histories:
        if len(chat_histories) >= _MAX_CHAT_SESSIONS:
            oldest_key = next(iter(chat_histories))
            chat_histories.pop(oldest_key, None)
        chat_histories[session_id] = []
    return chat_histories[session_id]


class ChatRequest(BaseModel):
    session_id: str = Field(
        ..., min_length=1, max_length=128, description="ID định danh phiên hội thoại"
    )
    message: str = Field(
        ..., min_length=1, max_length=1000, description="Nội dung tin nhắn của khách hàng"
    )


class ChatResponse(BaseModel):
    response: str


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "ai-booking-agent",
    }


@app.post("/chat", response_model=ChatResponse)
def chat_endpoint(body: ChatRequest, request: Request) -> ChatResponse:
    client_ip = _extract_client_ip(request)
    if not _check_rate_limit(client_ip, session_id=body.session_id):
        raise HTTPException(
            status_code=429,
            detail="Quá nhiều tin nhắn trong thời gian ngắn. Vui lòng thử lại sau ít phút.",
        )

    clean_message = _sanitize_message(body.message)
    if not clean_message:
        raise HTTPException(status_code=422, detail="Nội dung tin nhắn không hợp lệ.")

    history = get_session_history(body.session_id)
    try:
        answer = execute_agent_chat(
            clean_message,
            list(history),
            session_id=body.session_id,
        )

        # Lưu tin nhắn của khách và câu trả lời vào lịch sử (giới hạn kích thước)
        history.append(HumanMessage(content=clean_message))
        history.append(AIMessage(content=answer))
        if len(history) > _MAX_HISTORY_MESSAGES:
            del history[:-_MAX_HISTORY_MESSAGES]

        return ChatResponse(response=answer)
    except Exception as exc:
        logger.error("Lỗi ngoại lệ trong chat_endpoint: %s", exc)
        brand_name = get_live_brand_name()
        houses_summary = get_live_houses_summary()
        hotline = get_live_contact_hotline()
        fallback_msg = (
            f"Dạ em là quản lý hệ thống {brand_name} ({houses_summary}). "
            "Kênh tư vấn tự động đang nhận nhiều yêu cầu cùng lúc. "
            "Anh/Chị có thể tham khảo bảng giá các phòng trống trên trang web "
            f"hoặc liên hệ trực tiếp Hotline / Zalo: {hotline} để được hỗ trợ đón tiếp xem phòng ngay nhé ạ!"
        )
        return ChatResponse(response=fallback_msg)


if __name__ == "__main__":
    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("app.main:app", host="0.0.0.0", port=port, reload=True)
