"""Validates entry data against the module's field definitions from the user's config."""

import math

from app.core.errors import NotFound, ValidationFailed
from app.services.config.schemas import AppConfig, FieldDef, ModuleDef


def get_module(cfg: AppConfig, key: str, kinds: tuple[str, ...]) -> ModuleDef:
    m = cfg.modules.get(key)
    if m is None or m.type not in kinds:
        raise NotFound("Module not found.")
    return m


def _clean_value(cfg: AppConfig, f: FieldDef, v: object) -> object:
    if v is None or v == "":
        return None
    if f.type in ("number", "money"):
        if isinstance(v, bool):
            raise ValueError("must be a number")
        try:
            n = float(v)  # type: ignore[arg-type]
        except (TypeError, ValueError) as e:
            raise ValueError("must be a number") from e
        if not math.isfinite(n):
            raise ValueError("must be a number")
        lo = f.min if f.min is not None else 0.0
        if n < lo:
            raise ValueError(f"must be at least {lo:g}")
        if f.max is not None and n > f.max:
            raise ValueError(f"must be at most {f.max:g}")
        n = round(n, 2)
        return int(n) if n.is_integer() else n
    if f.type == "checkbox":
        if not isinstance(v, bool):
            raise ValueError("must be true or false")
        return v
    if not isinstance(v, str):
        raise ValueError("must be text")
    text = v.strip()
    if f.type == "select":
        opts = cfg.options[f.options_ref].flat() if f.options_ref else []
        if text not in opts:
            raise ValueError("is not one of the allowed options")
        return text
    limit = f.max_length if f.type == "textarea" else min(f.max_length, 300)
    if len(text) > limit:
        raise ValueError(f"must be at most {limit} characters")
    return text or None


def clean_data(cfg: AppConfig, module: ModuleDef, data: dict, *, partial: bool = False) -> dict:
    if not isinstance(data, dict):
        raise ValidationFailed("Data must be an object.")
    fields = {f.key: f for f in module.all_fields()}
    unknown = [k for k in data if k not in fields]
    if unknown:
        raise ValidationFailed("Unknown fields.", details=[{"field": k} for k in unknown[:10]])
    out: dict = {}
    errors = []
    for key, f in fields.items():
        if key not in data:
            if f.required and not partial:
                errors.append({"field": key, "msg": f"{f.label} is required"})
            continue
        try:
            val = _clean_value(cfg, f, data[key])
        except ValueError as e:
            errors.append({"field": key, "msg": f"{f.label} {e}"})
            continue
        if val is None:
            if f.required:
                errors.append({"field": key, "msg": f"{f.label} is required"})
            continue
        out[key] = val
    if errors:
        raise ValidationFailed("Some fields are invalid.", details=errors)
    return out
