"""Life Tracker API.

One deployable FastAPI app made of independent service modules:
  users · config (+ plans) · entries · analytics · admin
Each module owns its router and logic and talks to others only through
app.services.config.service, so any module can be split into its own service later.
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.db import create_all_for_dev, dispose_engine
from app.core.errors import install_error_handlers
from app.core.logging import configure_logging
from app.core.middleware import RateLimitMiddleware, RequestContextMiddleware, SlidingWindowLimiter
from app.core.settings import get_settings
from app.services.admin.router import router as admin_router
from app.services.analytics.router import router as analytics_router
from app.services.config.router import router as config_router
from app.services.entries.router import router as entries_router
from app.services.users.router import router as users_router


def create_app() -> FastAPI:
    settings = get_settings()
    settings.validate_for_runtime()
    configure_logging(settings.log_level)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        if settings.database_url.startswith("sqlite"):
            await create_all_for_dev()
        yield
        await dispose_engine()

    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        lifespan=lifespan,
        docs_url=None if settings.is_production else "/docs",
        redoc_url=None,
        openapi_url=None if settings.is_production else "/openapi.json",
    )
    install_error_handlers(app)

    # Order: outermost first. CORS must wrap everything so error responses carry CORS headers.
    app.add_middleware(RateLimitMiddleware, settings=settings, limiter=SlidingWindowLimiter())
    app.add_middleware(RequestContextMiddleware, settings=settings)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=False,  # bearer tokens, not cookies
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type", "X-Act-As", "X-Request-ID"],
        expose_headers=["X-Request-ID"],
        max_age=600,
    )

    for r in (users_router, config_router, entries_router, analytics_router, admin_router):
        app.include_router(r)

    @app.get("/healthz", include_in_schema=False)
    async def healthz():
        return {"status": "ok"}

    return app


app = create_app()
