"""Analytics service: generic aggregates for any data module, driven by its field definitions."""

from collections import defaultdict
from datetime import date

from fastapi import APIRouter, Query
from sqlalchemy import select

from app.common.deps import CtxDep, SessionDep
from app.core.db import DayRecord, LogItem
from app.core.errors import ValidationFailed
from app.services.config.service import load_config
from app.services.entries.validation import get_module

router = APIRouter(prefix="/api/v1/analytics", tags=["analytics"])


def _num(v) -> float:
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else 0.0


def _r(x: float) -> float:
    x = round(x, 2)
    return int(x) if float(x).is_integer() else x


@router.get("/{module}")
async def module_analytics(module: str, ctx: CtxDep, session: SessionDep, start: date = Query(), end: date = Query()):
    if end < start or (end - start).days > 400:
        raise ValidationFailed("Date range must be 0–400 days.")
    cfg, _ = await load_config(session, ctx.target_id)
    m = get_module(cfg, module, ("checklist", "log", "workout"))
    fields = m.all_fields()
    numeric = [f.key for f in fields if f.type in ("number", "money")]
    checks = [f.key for f in fields if f.type == "checkbox"]
    selects = [f.key for f in fields if f.type == "select"]

    per_day: dict[str, dict] = defaultdict(
        lambda: {"count": 0, "sums": defaultdict(float), "checked": defaultdict(int)}
    )
    totals: dict[str, float] = defaultdict(float)
    checked: dict[str, int] = defaultdict(int)
    groups: dict[str, dict[str, dict[str, float]]] = {s: defaultdict(lambda: defaultdict(float)) for s in selects}
    items: list[dict] = []

    if m.type == "checklist":
        rows = await session.scalars(
            select(DayRecord).where(
                DayRecord.user_id == ctx.target_id,
                DayRecord.module_key == module,
                DayRecord.entry_date >= start,
                DayRecord.entry_date <= end,
            )
        )
        records = [(r.entry_date, r.data, None) for r in rows]
    else:
        rows = await session.scalars(
            select(LogItem)
            .where(
                LogItem.user_id == ctx.target_id,
                LogItem.module_key == module,
                LogItem.entry_date >= start,
                LogItem.entry_date <= end,
            )
            .limit(20000)
        )
        records = [(r.entry_date, r.data, str(r.id)) for r in rows]

    for d, data, item_id in records:
        day = per_day[d.isoformat()]
        day["count"] += 1
        for k in numeric:
            v = _num(data.get(k))
            day["sums"][k] += v
            totals[k] += v
        for k in checks:
            if data.get(k) is True:
                day["checked"][k] += 1
                checked[k] += 1
        for s in selects:
            val = data.get(s)
            if isinstance(val, str):
                for k in numeric:
                    groups[s][val][k] += _num(data.get(k))
                groups[s][val]["_count"] += 1
        if item_id is not None:
            items.append({"id": item_id, "date": d.isoformat(), "data": data})

    days_logged = len(per_day)
    top = {k: sorted(items, key=lambda i: _num(i["data"].get(k)), reverse=True)[:5] for k in numeric} if items else {}
    return {
        "module": module,
        "start": start.isoformat(),
        "end": end.isoformat(),
        "count": sum(d["count"] for d in per_day.values()),
        "days_logged": days_logged,
        "totals": {k: _r(totals[k]) for k in numeric},
        "checked": {k: checked[k] for k in checks},
        "days": [
            {
                "date": d,
                "count": v["count"],
                "sums": {k: _r(v["sums"][k]) for k in numeric},
                "checked": dict(v["checked"]),
            }
            for d, v in sorted(per_day.items())
        ],
        "groups": {s: {val: {k: _r(x) for k, x in agg.items()} for val, agg in g.items()} for s, g in groups.items()},
        "top": top,
    }
