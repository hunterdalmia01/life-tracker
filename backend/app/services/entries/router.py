"""Entries service: day records (checklist modules) and log items (log and workout modules)."""

import uuid
from datetime import date

from fastapi import APIRouter, Query, Response
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from app.common.deps import CtxDep, SessionDep, audit
from app.core.db import DayRecord, LogItem
from app.core.errors import NotFound, ValidationFailed
from app.services.config.service import load_config
from app.services.entries.validation import clean_data, get_module

router = APIRouter(prefix="/api/v1/modules", tags=["entries"])

MAX_RANGE_DAYS = 400
MAX_ITEMS_PER_DAY = 200


def _range(start: date, end: date) -> None:
    if end < start or (end - start).days > MAX_RANGE_DAYS:
        raise ValidationFailed(f"Date range must be 0–{MAX_RANGE_DAYS} days.")


class DayIn(BaseModel):
    data: dict = Field(default_factory=dict)


class DayOut(BaseModel):
    date: date
    data: dict


class ItemIn(BaseModel):
    date: date
    data: dict


class ItemPatch(BaseModel):
    data: dict


class ItemOut(BaseModel):
    id: uuid.UUID
    date: date
    data: dict


def _item_out(i: LogItem) -> ItemOut:
    return ItemOut(id=i.id, date=i.entry_date, data=i.data)


# ------------------------------------------------------------------ day records
@router.get("/{module}/days", response_model=list[DayOut])
async def list_days(module: str, ctx: CtxDep, session: SessionDep, start: date = Query(), end: date = Query()):
    _range(start, end)
    cfg, _ = await load_config(session, ctx.target_id)
    get_module(cfg, module, ("checklist",))
    rows = await session.scalars(
        select(DayRecord)
        .where(DayRecord.user_id == ctx.target_id, DayRecord.module_key == module)
        .where(DayRecord.entry_date >= start, DayRecord.entry_date <= end)
        .order_by(DayRecord.entry_date)
    )
    return [DayOut(date=r.entry_date, data=r.data) for r in rows]


@router.get("/{module}/days/{day}", response_model=DayOut)
async def get_day(module: str, day: date, ctx: CtxDep, session: SessionDep):
    cfg, _ = await load_config(session, ctx.target_id)
    get_module(cfg, module, ("checklist",))
    row = await session.get(DayRecord, (ctx.target_id, module, day))
    return DayOut(date=day, data=row.data if row else {})


@router.put("/{module}/days/{day}", response_model=DayOut)
async def put_day(module: str, day: date, body: DayIn, ctx: CtxDep, session: SessionDep):
    cfg, _ = await load_config(session, ctx.target_id)
    m = get_module(cfg, module, ("checklist",))
    data = clean_data(cfg, m, body.data, partial=True)
    row = await session.get(DayRecord, (ctx.target_id, module, day))
    if row is None:
        row = DayRecord(user_id=ctx.target_id, module_key=module, entry_date=day, data=data, updated_by=ctx.actor.id)
        session.add(row)
    else:
        row.data = data
        row.updated_by = ctx.actor.id
    audit(session, ctx, "day.put", f"{module}/{day.isoformat()}")
    await session.commit()
    return DayOut(date=day, data=data)


# -------------------------------------------------------------------- log items
@router.get("/{module}/items", response_model=list[ItemOut])
async def list_items(module: str, ctx: CtxDep, session: SessionDep, start: date = Query(), end: date = Query()):
    _range(start, end)
    cfg, _ = await load_config(session, ctx.target_id)
    get_module(cfg, module, ("log", "workout"))
    rows = await session.scalars(
        select(LogItem)
        .where(LogItem.user_id == ctx.target_id, LogItem.module_key == module)
        .where(LogItem.entry_date >= start, LogItem.entry_date <= end)
        .order_by(LogItem.entry_date, LogItem.created_at)
        .limit(5000)
    )
    return [_item_out(i) for i in rows]


@router.post("/{module}/items", response_model=ItemOut, status_code=201)
async def create_item(module: str, body: ItemIn, ctx: CtxDep, session: SessionDep):
    cfg, _ = await load_config(session, ctx.target_id)
    m = get_module(cfg, module, ("log", "workout"))
    data = clean_data(cfg, m, body.data)
    count = await session.scalar(
        select(func.count())
        .select_from(LogItem)
        .where(LogItem.user_id == ctx.target_id, LogItem.module_key == module, LogItem.entry_date == body.date)
    )
    if (count or 0) >= MAX_ITEMS_PER_DAY:
        raise ValidationFailed("Too many items for one day.")
    item = LogItem(user_id=ctx.target_id, module_key=module, entry_date=body.date, data=data, created_by=ctx.actor.id)
    session.add(item)
    audit(session, ctx, "item.create", f"{module}/{body.date.isoformat()}")
    await session.commit()
    return _item_out(item)


async def _owned_item(session, ctx, module: str, item_id: uuid.UUID) -> LogItem:
    item = await session.get(LogItem, item_id)
    # Same 404 for "missing" and "someone else's" so ids can't be probed.
    if item is None or item.user_id != ctx.target_id or item.module_key != module:
        raise NotFound("Item not found.")
    return item


@router.patch("/{module}/items/{item_id}", response_model=ItemOut)
async def update_item(module: str, item_id: uuid.UUID, body: ItemPatch, ctx: CtxDep, session: SessionDep):
    cfg, _ = await load_config(session, ctx.target_id)
    m = get_module(cfg, module, ("log", "workout"))
    item = await _owned_item(session, ctx, module, item_id)
    item.data = clean_data(cfg, m, {**item.data, **body.data})
    audit(session, ctx, "item.update", f"{module}/{item_id}")
    await session.commit()
    return _item_out(item)


@router.delete("/{module}/items/{item_id}", status_code=204)
async def delete_item(module: str, item_id: uuid.UUID, ctx: CtxDep, session: SessionDep):
    item = await _owned_item(session, ctx, module, item_id)
    await session.delete(item)
    audit(session, ctx, "item.delete", f"{module}/{item_id}")
    await session.commit()
    return Response(status_code=204)
