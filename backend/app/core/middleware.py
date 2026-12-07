"""Request ID, security headers, body size limit, access logging and rate limiting."""

import logging
import time
import uuid
from collections import defaultdict, deque

from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.core.settings import Settings

access_log = logging.getLogger("app.access")

SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-site",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "Cache-Control": "no-store",
}


class RequestContextMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, settings: Settings):
        super().__init__(app)
        self.settings = settings

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        rid = request.headers.get("x-request-id", "")
        request.state.request_id = rid if (0 < len(rid) <= 64 and rid.replace("-", "").isalnum()) else uuid.uuid4().hex

        length = request.headers.get("content-length")
        if length and length.isdigit() and int(length) > self.settings.max_body_bytes:
            return JSONResponse({"error": {"code": "payload_too_large", "message": "Request is too large."}}, 413)

        start = time.perf_counter()
        try:
            response = await call_next(request)
        except Exception:
            # Handled here (inside CORS) so the browser can still read the error response.
            logging.getLogger("app.errors").exception("unhandled_error", extra={"request_id": request.state.request_id})
            response = JSONResponse(
                {
                    "error": {
                        "code": "internal_error",
                        "message": "Something went wrong.",
                        "request_id": request.state.request_id,
                    }
                },
                500,
            )
        for k, v in SECURITY_HEADERS.items():
            response.headers.setdefault(k, v)
        if self.settings.is_production:
            response.headers.setdefault("Strict-Transport-Security", "max-age=63072000; includeSubDomains")
        response.headers["X-Request-ID"] = request.state.request_id
        access_log.info(
            "request",
            extra={
                "request_id": request.state.request_id,
                "method": request.method,
                "path": request.url.path,
                "status": response.status_code,
                "ms": round((time.perf_counter() - start) * 1000, 1),
            },
        )
        return response


class SlidingWindowLimiter:
    """In-memory per-key limiter. Fine for one instance; swap for Redis when scaling out."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, key: str, limit: int, window: float = 60.0) -> bool:
        now = time.monotonic()
        q = self._hits[key]
        while q and now - q[0] > window:
            q.popleft()
        if len(q) >= limit:
            return False
        q.append(now)
        if len(self._hits) > 50_000:  # bound memory
            self._hits.clear()
        return True


class RateLimitMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, settings: Settings, limiter: SlidingWindowLimiter):
        super().__init__(app)
        self.settings = settings
        self.limiter = limiter

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        if request.url.path.startswith("/api/"):
            client = request.client.host if request.client else "unknown"
            # Key on the token's tail as well as the IP so one user can't exhaust others' quota.
            auth = request.headers.get("authorization", "")[-24:]
            key = f"{client}:{auth}"
            if not self.limiter.allow("all:" + key, self.settings.rate_limit_per_minute):
                return JSONResponse({"error": {"code": "rate_limited", "message": "Too many requests."}}, 429)
            if request.method in {"POST", "PUT", "PATCH", "DELETE"} and not self.limiter.allow(
                "w:" + key, self.settings.write_rate_limit_per_minute
            ):
                return JSONResponse({"error": {"code": "rate_limited", "message": "Too many requests."}}, 429)
        return await call_next(request)
