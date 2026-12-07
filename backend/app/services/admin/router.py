"""Admin service (super admin only): list users and see the audit trail.

Opening a user's account is done with the X-Act-As header on normal endpoints,
so every module works the same for admins and users, and every write is audited.
Roles are changed only in the database, never through the API.
"""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_, select

from app.common.deps import SessionDep, require_super_admin
from app.core.db import AuditLog, Profile

router = APIRouter(prefix="/api/v1/admin", tags=["admin"])
AdminDep = Annotated[Profile, Depends(require_super_admin)]


@router.get("/users")
async def list_users(_: AdminDep, session: SessionDep, q: str = Query(default="", max_length=80)):
    stmt = select(Profile).order_by(Profile.created_at).limit(500)
    if q.strip():
        like = f"%{q.strip().lower()}%"
        stmt = stmt.where(or_(Profile.email.ilike(like), Profile.display_name.ilike(like)))
    rows = await session.scalars(stmt)
    return [
        {
            "id": str(p.id),
            "email": p.email,
            "display_name": p.display_name,
            "role": p.role,
            "created_at": p.created_at.isoformat() if p.created_at else None,
        }
        for p in rows
    ]


@router.get("/audit")
async def audit_trail(
    _: AdminDep, session: SessionDep, user_id: uuid.UUID | None = None, limit: int = Query(100, ge=1, le=500)
):
    stmt = select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit)
    if user_id:
        stmt = stmt.where(AuditLog.target_user_id == user_id)
    rows = await session.scalars(stmt)
    return [
        {
            "actor_id": str(a.actor_id),
            "target_user_id": str(a.target_user_id),
            "action": a.action,
            "resource": a.resource,
            "created_at": a.created_at.isoformat() if a.created_at else None,
        }
        for a in rows
    ]
