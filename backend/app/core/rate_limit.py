"""In-memory sliding-window rate limiter, TTL cache, and security headers."""

from __future__ import annotations

import time
from collections import defaultdict, deque
from typing import Any

from fastapi import HTTPException, Request
from starlette.middleware.base import BaseHTTPMiddleware


class RateLimiter:
    """Simple per-IP sliding-window limiter suitable for single-process deployments."""

    def __init__(self, max_requests: int, window_seconds: int, max_keys: int = 4096):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.max_keys = max_keys
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str) -> None:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        if len(self._hits) >= self.max_keys and key not in self._hits:
            stale = [k for k, v in self._hits.items() if not v or v[-1] < cutoff]
            for k in stale:
                self._hits.pop(k, None)
            if len(self._hits) >= self.max_keys:
                self._hits.pop(next(iter(self._hits)), None)
        q = self._hits[key]
        while q and q[0] < cutoff:
            q.popleft()
        if len(q) >= self.max_requests:
            retry_after = max(1, int(self.window_seconds - (now - q[0])))
            raise HTTPException(
                status_code=429,
                detail=f"Rate limit exceeded ({self.max_requests}/{self.window_seconds}s). Try again in {retry_after}s.",
                headers={"Retry-After": str(retry_after)},
            )
        q.append(now)

    def reset(self) -> None:
        self._hits.clear()


class TTLCache:
    """Small bounded TTL cache to protect public RPC/explorer endpoints from bursts."""

    def __init__(self, ttl_seconds: int = 30, max_items: int = 256):
        self.ttl_seconds = ttl_seconds
        self.max_items = max_items
        self._store: dict[str, tuple[float, Any]] = {}

    def get(self, key: str) -> Any | None:
        item = self._store.get(key)
        if item is None:
            return None
        expires, value = item
        if time.monotonic() > expires:
            self._store.pop(key, None)
            return None
        return value

    def set(self, key: str, value: Any) -> None:
        if len(self._store) >= self.max_items:
            # Evict oldest entry
            oldest = min(self._store, key=lambda k: self._store[k][0])
            self._store.pop(oldest, None)
        self._store[key] = (time.monotonic() + self.ttl_seconds, value)

    def clear(self) -> None:
        self._store.clear()


def client_ip(request: Request) -> str:
    # Behind Render's reverse proxy, use the proxy-appended rightmost IP so a caller
    # cannot bypass rate limits by forging the leftmost X-Forwarded-For entry.
    fwd = request.headers.get("x-forwarded-for")
    if fwd:
        parts = [p.strip() for p in fwd.split(",") if p.strip()]
        if parts:
            return parts[-1]
    return request.client.host if request.client else "unknown"


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "no-referrer")
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        return response
