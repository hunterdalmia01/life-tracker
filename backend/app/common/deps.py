"""Shared request dependencies: authenticated user, act-as for super admins, audit logging."""

import uuid
from dataclasses import dataclass
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import AuditLog, Profile, get_session
from app.core.errors import Forbidden, NotFound, Unauthorized
from app.core.security import TokenUser, TokenVerifier
from app.core.settings import get_settings

SUPER_ADMIN = "super_admin"
_verifier: TokenVerifier | None = None


def get_verifier() -> TokenVerifier:
    global _verifier
    if _verifier is None:
        _verifier = TokenVerifier(get_settings())
    return _verifier


def reset_verifier() -> None:
    global _verifier
    _verifier = None


SessionDep = Annotated[AsyncSession, Depends(get_session)]


async def get_token_user(request: Request) -> TokenUser:
    auth = request.headers.get("authorization", "")
    scheme, _, token = auth.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise Unauthorized("Sign in required.")
    return get_verifier().verify(token.strip())


async def get_profile(session: SessionDep, tu: Annotated[TokenUser, Depends(get_token_user)]) -> Profile:
    """Loads the caller's profile, creating it on first use (the DB trigger normally does this)."""
    profile = await session.get(Profile, tu.id)
    if profile is None:
        session.add(Profile(id=tu.id, email=tu.email, display_name=tu.display_name, role="user"))
        try:
            await session.commit()
        except IntegrityError:
            # A parallel first request created it; use that one.
            await session.rollback()
        profile = await session.get(Profile, tu.id, populate_existing=True)
        if profile is None:
            raise Unauthorized("Sign in required.")
    return profile


@dataclass(frozen=True)
class Ctx:
    """Who is calling, and whose data they are working on."""

    actor: Profile
    target_id: uuid.UUID

    @property
    def acting(self) -> bool:
        return self.actor.id != self.target_id

    @property
    def is_super_admin(self) -> bool:
        return self.actor.role == SUPER_ADMIN


async def get_ctx(request: Request, session: SessionDep, actor: Annotated[Profile, Depends(get_profile)]) -> Ctx:
    raw = request.headers.get("x-act-as", "").strip()
    if not raw or raw == str(actor.id):
        return Ctx(actor=actor, target_id=actor.id)
    if actor.role != SUPER_ADMIN:
        raise Forbidden("Only a super admin can open another user's account.")
    try:
        target = uuid.UUID(raw)
    except ValueError as e:
        raise NotFound("User not found.") from e
    if await session.get(Profile, target) is None:
        raise NotFound("User not found.")
    return Ctx(actor=actor, target_id=target)


CtxDep = Annotated[Ctx, Depends(get_ctx)]


async def require_super_admin(actor: Annotated[Profile, Depends(get_profile)]) -> Profile:
    if actor.role != SUPER_ADMIN:
        raise Forbidden("Super admin only.")
    return actor


def audit(session: AsyncSession, ctx: Ctx, action: str, resource: str, detail: dict | None = None) -> None:
    """Adds an audit row (committed with the caller's transaction) when acting as another user."""
    if ctx.acting:
        session.add(
            AuditLog(
                actor_id=ctx.actor.id,
                target_user_id=ctx.target_id,
                action=action[:40],
                resource=resource[:120],
                detail=detail or {},
            )
        )
