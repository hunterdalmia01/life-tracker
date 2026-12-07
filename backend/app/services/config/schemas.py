"""The config contract. The frontend renders only what this config describes.

Everything a user can customise lives here: navigation, modules and their fields,
dropdown option lists, goals, day-by-day targets and the gym programme.
Strict validation keeps bad or malicious config out of the database.
"""

import re
from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

Key = Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9_]{0,39}$")]
Label = Annotated[str, StringConstraints(min_length=1, max_length=80, strip_whitespace=True)]
ShortText = Annotated[str, StringConstraints(max_length=300, strip_whitespace=True)]
OptionText = Annotated[str, StringConstraints(min_length=1, max_length=60, strip_whitespace=True)]
Weekday = Literal["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
WEEKDAYS: tuple[Weekday, ...] = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")
Icon = Literal[
    "calendar", "wallet", "piggy", "chart", "food", "dumbbell", "book", "settings", "shield", "check", "heart", "star"
]
FieldType = Literal["number", "money", "text", "textarea", "select", "checkbox"]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class FieldDef(Strict):
    key: Key
    label: Label
    type: FieldType
    unit: Annotated[str, StringConstraints(max_length=12)] | None = None
    min: float | None = None
    max: float | None = Field(default=None, le=1_000_000_000)
    step: float | None = Field(default=None, gt=0, le=100_000)
    quick_add: float | None = Field(default=None, gt=0, le=100_000)
    required: bool = False
    max_length: int = Field(default=500, ge=1, le=2000)
    placeholder: ShortText | None = None
    options_ref: Key | None = None
    default: str | float | bool | None = None
    target_ref: Key | None = None  # schedule metric giving the day's target
    hint_ref: Key | None = None  # schedule text shown above the field (e.g. today's reading)
    goal_total: float | None = Field(default=None, gt=0)  # total for the whole period
    weekdays: list[Weekday] | None = None  # only shown on these weekdays
    only_when_hint: bool = False  # hide the field on days where hint_ref has no value
    in_summary: bool = True


class SectionDef(Strict):
    key: Key
    title: Label
    description: ShortText | None = None
    fields: list[FieldDef] = Field(default_factory=list, max_length=40)


class GoalDef(Strict):
    key: Key
    label: Label
    field: Key
    period: Literal["day", "range"] = "day"
    value: float | None = Field(default=None, ge=0, le=100_000_000)
    direction: Literal["at_most", "at_least"] = "at_most"


class WidgetDef(Strict):
    type: Literal["stat", "group_bars", "day_table", "top_items"]
    label: Label
    module: Key
    field: Key | None = None
    by: Key | None = None
    agg: Literal["sum", "avg_per_day", "count", "days_logged"] = "sum"
    tone: Literal["good", "bad", "neutral"] = "neutral"


class ModuleDef(Strict):
    key: Key
    type: Literal["checklist", "log", "overview", "workout"]
    title: Label
    description: ShortText | None = None
    # checklist
    sections: list[SectionDef] = Field(default_factory=list, max_length=20)
    # log + workout
    fields: list[FieldDef] = Field(default_factory=list, max_length=30)
    item_title_field: Key | None = None
    group_by: Key | None = None
    goals: list[GoalDef] = Field(default_factory=list, max_length=10)
    # overview
    widgets: list[WidgetDef] = Field(default_factory=list, max_length=30)

    def all_fields(self) -> list[FieldDef]:
        if self.type == "checklist":
            return [f for s in self.sections for f in s.fields]
        return list(self.fields)

    @model_validator(mode="after")
    def _check(self) -> "ModuleDef":
        keys = [f.key for f in self.all_fields()]
        if len(keys) != len(set(keys)):
            raise ValueError(f"module '{self.key}' has duplicate field keys")
        if self.type in ("log", "workout") and not self.fields:
            raise ValueError(f"module '{self.key}' needs at least one field")
        for ref in (self.item_title_field, self.group_by):
            if ref and ref not in keys:
                raise ValueError(f"module '{self.key}' refers to unknown field '{ref}'")
        for g in self.goals:
            if g.field not in keys:
                raise ValueError(f"goal '{g.key}' refers to unknown field '{g.field}'")
        return self


class NavItem(Strict):
    key: Key
    label: Label
    icon: Icon = "star"
    kind: Literal["module", "customize", "admin"] = "module"
    module: Key | None = None
    enabled: bool = True


class OptionGroup(Strict):
    label: Label
    items: list[OptionText] = Field(max_length=200)


class OptionList(Strict):
    label: Label
    editable: bool = True
    groups: list[OptionGroup] = Field(min_length=1, max_length=40)

    def flat(self) -> list[str]:
        return [i for g in self.groups for i in g.items]


class MetricDef(Strict):
    key: Key
    label: Label
    kind: Literal["number", "text"] = "number"
    unit: Annotated[str, StringConstraints(max_length=12)] | None = None


class GymExercise(Strict):
    name: OptionText
    sets_light: int = Field(ge=0, le=12)
    sets_full: int = Field(ge=0, le=12)
    reps: Annotated[str, StringConstraints(min_length=1, max_length=24)]


class GymSession(Strict):
    title: Label
    focus: ShortText | None = None
    exercises: list[GymExercise] = Field(default_factory=list, max_length=30)
    core: list[GymExercise] = Field(default_factory=list, max_length=12)
    cardio_min: int = Field(default=0, ge=0, le=240)
    note: ShortText | None = None


class GymPhase(Strict):
    start: date
    end: date
    label: Label
    rir: Annotated[str, StringConstraints(max_length=10)] = ""
    volume: Literal["light", "full"] = "light"

    @model_validator(mode="after")
    def _order(self) -> "GymPhase":
        if self.end < self.start:
            raise ValueError("phase end is before start")
        return self


class GymPlan(Strict):
    weekly: dict[Weekday, Key | None]
    sessions: dict[Key, GymSession] = Field(max_length=14)
    phases: list[GymPhase] = Field(default_factory=list, max_length=60)

    @model_validator(mode="after")
    def _refs(self) -> "GymPlan":
        for day, s in self.weekly.items():
            if s is not None and s not in self.sessions:
                raise ValueError(f"{day} uses unknown session '{s}'")
        return self


class Period(Strict):
    start: date
    end: date
    title: Label = "My plan"

    @model_validator(mode="after")
    def _order(self) -> "Period":
        if self.end < self.start:
            raise ValueError("period end is before start")
        if (self.end - self.start).days > 400:
            raise ValueError("period can be at most 400 days")
        return self


DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


class Schedule(Strict):
    period: Period
    metrics: list[MetricDef] = Field(default_factory=list, max_length=40)
    days: dict[str, dict[Key, float | str]] = Field(default_factory=dict, max_length=400)
    gym: GymPlan | None = None

    @model_validator(mode="after")
    def _days(self) -> "Schedule":
        metric_keys = {m.key: m for m in self.metrics}
        for d, values in self.days.items():
            if not DATE_RE.match(d):
                raise ValueError(f"bad date '{d}' in schedule")
            date.fromisoformat(d)
            for k, v in values.items():
                m = metric_keys.get(k)
                if m is None:
                    raise ValueError(f"schedule day {d} uses unknown metric '{k}'")
                if m.kind == "number" and not isinstance(v, (int, float)):
                    raise ValueError(f"schedule day {d}: '{k}' must be a number")
                if isinstance(v, str) and len(v) > 300:
                    raise ValueError(f"schedule day {d}: '{k}' is too long")
        return self


class AppConfig(Strict):
    schema_version: Literal[1] = 1
    app_title: Label = "Life Tracker"
    navigation: list[NavItem] = Field(min_length=1, max_length=30)
    modules: dict[Key, ModuleDef] = Field(max_length=30)
    options: dict[Key, OptionList] = Field(default_factory=dict, max_length=60)
    schedule: Schedule

    @model_validator(mode="after")
    def _refs(self) -> "AppConfig":
        nav_keys = [n.key for n in self.navigation]
        if len(nav_keys) != len(set(nav_keys)):
            raise ValueError("navigation keys must be unique")
        kinds = [n.kind for n in self.navigation]
        if kinds.count("customize") != 1:
            raise ValueError("navigation must contain exactly one customize item")
        for n in self.navigation:
            if n.kind == "module" and (not n.module or n.module not in self.modules):
                raise ValueError(f"navigation item '{n.key}' points to an unknown module")
        metric_keys = {m.key for m in self.schedule.metrics}
        for mk, m in self.modules.items():
            if m.key != mk:
                raise ValueError(f"module key mismatch for '{mk}'")
            for f in m.all_fields():
                if f.type == "select" and (not f.options_ref or f.options_ref not in self.options):
                    raise ValueError(f"field '{mk}.{f.key}' needs a valid options list")
                for ref in (f.target_ref, f.hint_ref):
                    if ref and ref not in metric_keys:
                        raise ValueError(f"field '{mk}.{f.key}' refers to unknown schedule metric '{ref}'")
            for w in m.widgets:
                src = self.modules.get(w.module)
                if src is None or src.type == "overview":
                    raise ValueError(f"widget '{w.label}' needs a data module")
                fkeys = {f.key for f in src.all_fields()}
                for ref in (w.field, w.by):
                    if ref and ref not in fkeys:
                        raise ValueError(f"widget '{w.label}' refers to unknown field '{ref}'")
        return self
