"""Config service: load, save (validated, versioned) and resolve per-day plans."""

import uuid
from datetime import date

from pydantic import ValidationError
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import UserConfig
from app.core.errors import Conflict, ValidationFailed
from app.services.config.defaults import build_default_config
from app.services.config.schemas import WEEKDAYS, AppConfig


async def load_config(session: AsyncSession, user_id: uuid.UUID) -> tuple[AppConfig, int]:
    row = await session.get(UserConfig, user_id)
    if row is None:
        session.add(UserConfig(user_id=user_id, config=build_default_config(), version=1, updated_by=user_id))
        try:
            await session.commit()
        except IntegrityError:
            await session.rollback()  # created by a parallel request
        row = await session.get(UserConfig, user_id, populate_existing=True)
        assert row is not None
    return AppConfig.model_validate(row.config), row.version


async def save_config(
    session: AsyncSession, user_id: uuid.UUID, raw: dict, expected_version: int, actor_id: uuid.UUID
) -> tuple[AppConfig, int]:
    try:
        cfg = AppConfig.model_validate(raw)
    except ValidationError as e:
        details = [{"loc": [str(x) for x in err["loc"]], "msg": err["msg"]} for err in e.errors()[:20]]
        raise ValidationFailed("The configuration is not valid.", details=details) from e

    row = await session.get(UserConfig, user_id)
    if row is None:
        await load_config(session, user_id)
        row = await session.get(UserConfig, user_id)
    assert row is not None
    if row.version != expected_version:
        raise Conflict("Your settings were changed somewhere else. Reload and try again.")
    row.config = cfg.model_dump(mode="json")
    row.version = row.version + 1
    row.updated_by = actor_id
    await session.commit()
    return cfg, row.version


async def reset_config(session: AsyncSession, user_id: uuid.UUID, actor_id: uuid.UUID) -> tuple[AppConfig, int]:
    row = await session.get(UserConfig, user_id)
    fresh = build_default_config()
    if row is None:
        row = UserConfig(user_id=user_id, config=fresh, version=1, updated_by=actor_id)
        session.add(row)
    else:
        row.config = fresh
        row.version += 1
        row.updated_by = actor_id
    await session.commit()
    return AppConfig.model_validate(fresh), row.version


def resolve_day_plan(cfg: AppConfig, day: date) -> dict:
    """Everything the UI needs to show for one date: targets, hints and the gym session."""
    sched = cfg.schedule
    in_period = sched.period.start <= day <= sched.period.end
    weekday = WEEKDAYS[day.weekday()]
    plan: dict = {
        "date": day.isoformat(),
        "weekday": weekday,
        "in_period": in_period,
        "day_index": (day - sched.period.start).days + 1,
        "values": sched.days.get(day.isoformat(), {}),
        "gym": None,
    }
    gym = sched.gym
    if gym is not None:
        key = gym.weekly.get(weekday)
        phase = next((p for p in gym.phases if p.start <= day <= p.end), None)
        if key and key in gym.sessions:
            s = gym.sessions[key]
            full = phase is not None and phase.volume == "full"
            plan["gym"] = {
                "session_key": key,
                "title": s.title,
                "focus": s.focus,
                "note": s.note,
                "cardio_min": s.cardio_min,
                "phase": phase.model_dump(mode="json") if phase else None,
                "exercises": [
                    {"name": e.name, "sets": e.sets_full if full else e.sets_light, "reps": e.reps} for e in s.exercises
                ],
                "core": [
                    {"name": e.name, "sets": e.sets_full if full else e.sets_light, "reps": e.reps} for e in s.core
                ],
            }
    return plan
