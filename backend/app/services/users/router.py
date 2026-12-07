"""Users service: who am I, whose account am I viewing, and profile edits."""

from typing import Annotated

from fastapi import APIRouter
from pydantic import BaseModel, StringConstraints

from app.common.deps import CtxDep, SessionDep
from app.core.db import Profile

router = APIRouter(prefix="/api/v1", tags=["users"])


def _p(p: Profile) -> dict:
    return {"id": str(p.id), "email": p.email, "display_name": p.display_name, "role": p.role}


@router.get("/me")
async def me(ctx: CtxDep, session: SessionDep):
    target = ctx.actor if not ctx.acting else await session.get(Profile, ctx.target_id)
    return {"me": _p(ctx.actor), "viewing": _p(target), "acting": ctx.acting}


class ProfilePatch(BaseModel):
    display_name: Annotated[str, StringConstraints(min_length=1, max_length=80, strip_whitespace=True)]


@router.patch("/me")
async def update_me(body: ProfilePatch, ctx: CtxDep, session: SessionDep):
    # Profile edits always apply to the signed-in person, never to an account being viewed.
    ctx.actor.display_name = body.display_name
    session.add(ctx.actor)
    await session.commit()
    return _p(ctx.actor)
