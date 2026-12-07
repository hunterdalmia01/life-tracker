import os
import time
import uuid

import jwt
import pytest
import pytest_asyncio

SECRET = "test-secret-" + "x" * 40
ISSUER = "https://test.supabase.co/auth/v1"

os.environ.update(
    ENVIRONMENT="test",
    DATABASE_URL="sqlite+aiosqlite:///./test.db",
    SUPABASE_URL="https://test.supabase.co",
    SUPABASE_JWT_SECRET=SECRET,
    CORS_ORIGINS="http://localhost:3000",
    RATE_LIMIT_PER_MINUTE="100000",
    WRITE_RATE_LIMIT_PER_MINUTE="100000",
)


def make_token(
    user_id: uuid.UUID,
    *,
    email="a@example.com",
    secret=SECRET,
    exp_in=3600,
    aud="authenticated",
    iss=ISSUER,
    alg="HS256",
) -> str:
    now = int(time.time())
    return jwt.encode(
        {
            "sub": str(user_id),
            "email": email,
            "aud": aud,
            "iss": iss,
            "role": "authenticated",
            "iat": now,
            "exp": now + exp_in,
            "user_metadata": {"display_name": "Tester"},
        },
        secret,
        algorithm=alg,
    )


def auth(user_id: uuid.UUID, **kw) -> dict:
    return {"Authorization": f"Bearer {make_token(user_id, **kw)}"}


@pytest_asyncio.fixture
async def client():
    from httpx import ASGITransport, AsyncClient

    from app.common.deps import reset_verifier
    from app.core.db import Base, dispose_engine, get_engine
    from app.core.settings import get_settings

    get_settings.cache_clear()
    reset_verifier()
    await dispose_engine()
    engine = get_engine()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)

    from app.main import create_app

    app = create_app()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c
    await dispose_engine()
    if os.path.exists("test.db"):
        os.remove("test.db")


@pytest.fixture
def users():
    return uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
