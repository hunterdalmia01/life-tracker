from datetime import date

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.common.deps import CtxDep, SessionDep, audit
from app.services.config.service import load_config, reset_config, resolve_day_plan, save_config

router = APIRouter(prefix="/api/v1", tags=["config"])


class ConfigOut(BaseModel):
    version: int
    config: dict


class ConfigIn(BaseModel):
    version: int = Field(ge=1)
    config: dict


@router.get("/config", response_model=ConfigOut)
async def get_config(ctx: CtxDep, session: SessionDep):
    cfg, version = await load_config(session, ctx.target_id)
    return ConfigOut(version=version, config=cfg.model_dump(mode="json"))


@router.put("/config", response_model=ConfigOut)
async def put_config(body: ConfigIn, ctx: CtxDep, session: SessionDep):
    audit(session, ctx, "config.update", "config")
    cfg, version = await save_config(session, ctx.target_id, body.config, body.version, ctx.actor.id)
    return ConfigOut(version=version, config=cfg.model_dump(mode="json"))


@router.post("/config/reset", response_model=ConfigOut)
async def post_reset(ctx: CtxDep, session: SessionDep):
    audit(session, ctx, "config.reset", "config")
    cfg, version = await reset_config(session, ctx.target_id, ctx.actor.id)
    return ConfigOut(version=version, config=cfg.model_dump(mode="json"))


@router.get("/plan/{day}")
async def get_plan(day: date, ctx: CtxDep, session: SessionDep):
    cfg, _ = await load_config(session, ctx.target_id)
    return resolve_day_plan(cfg, day)
