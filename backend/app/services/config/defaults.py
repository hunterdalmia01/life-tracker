"""Default config for new users: the December 2026 challenge, money, food and the PPLUL gym plan.

Users change all of this from the Customize screen; nothing here is hard-wired into the UI.
"""

from datetime import date, timedelta

from app.services.config.schemas import AppConfig

# day, type, run km, push-ups, squats, pull-ups, burpees, plank seconds
_CHALLENGE = [
    (3, "Session A", 3.0, 90, 90, 14, 23, 120),
    (4, "Session B", 0, 90, 90, 14, 23, 120),
    (5, "Session A", 3.0, 90, 90, 14, 23, 120),
    (6, "Light day", 5.0, 65, 65, 9, 16, 90),
    (7, "Session B", 3.0, 90, 90, 14, 23, 120),
    (8, "Session A", 0, 90, 90, 14, 23, 120),
    (9, "Rest day", 0, 0, 0, 0, 0, 0),
    (10, "Session B", 3.5, 90, 90, 14, 23, 120),
    (11, "Session A", 0, 90, 90, 14, 23, 120),
    (12, "Light day", 4.0, 65, 65, 9, 16, 90),
    (13, "Session B", 6.0, 90, 90, 14, 23, 120),
    (14, "Session A", 3.5, 90, 90, 14, 23, 120),
    (15, "Light day", 3.5, 65, 65, 9, 16, 90),
    (16, "Rest day", 0, 0, 0, 0, 0, 0),
    (17, "Session B", 4.0, 90, 90, 14, 23, 120),
    (18, "Session A", 0, 90, 90, 14, 23, 120),
    (19, "Light day", 4.0, 65, 65, 9, 16, 90),
    (20, "Session B", 7.0, 90, 90, 14, 22, 120),
    (21, "Session A", 4.0, 90, 90, 14, 22, 120),
    (22, "Light day", 4.0, 65, 65, 9, 16, 90),
    (23, "Rest day", 0, 0, 0, 0, 0, 0),
    (24, "Session B", 4.0, 90, 90, 14, 22, 120),
    (25, "Session A", 0, 90, 90, 14, 22, 120),
    (26, "Light day", 3.0, 65, 65, 9, 16, 90),
    (27, "Session B", 3.5, 90, 90, 13, 22, 120),
    (28, "Light day", 0, 65, 65, 9, 16, 90),
    (29, "Light day", 2.0, 65, 65, 9, 16, 90),
    (30, "Rest day", 0, 0, 0, 0, 0, 0),
    (31, "5K test day", 5.0, 40, 40, 5, 9, 60),
]
_AI_TOPICS = [
    ("LLM basics and prompt engineering", [7, 8, 9, 10]),
    ("Embeddings, vector search and RAG", [11, 14, 15, 16]),
    ("AI agents and tool use", [17, 18, 21, 22]),
    ("Fine-tuning and evaluating models", [23, 24, 25, 28]),
    ("Deploying AI apps: APIs, cost and safety", [29, 30, 31]),
]
_KAFKA = {
    5: "Kafka session 1: core concepts (topics, partitions, brokers, producers, consumers)",
    6: "Kafka session 2: hands-on (run Kafka locally, produce and consume, consumer groups)",
}


def _reading(d: int) -> str:
    if 10 <= d <= 28:
        i = d - 10
        if d == 10:
            return "Wings of Fire: pages 1–10 (start with the Preface)"
        if d == 28:
            return "Wings of Fire: pages 181 to the end"
        return f"Wings of Fire: pages {10 * i + 1}–{10 * i + 10}"
    if d == 31:
        return "10 pages of a book of your choice, then reread your notes from this month"
    return "10 pages of a book of your choice"


def _days() -> dict:
    out: dict[str, dict] = {}
    topic_by_day = {d: f"Topic {i + 1}: {t}" for i, (t, ds) in enumerate(_AI_TOPICS) for d in ds}
    for d, typ, run, pu, sq, pl, bu, pk in _CHALLENGE:
        day: dict = {"day_type": typ, "reading": _reading(d)}
        for k, v in (
            ("run_km", run),
            ("pushups", pu),
            ("squats", sq),
            ("pullups", pl),
            ("burpees", bu),
            ("plank_s", pk),
        ):
            if v:
                day[k] = v
        if d in topic_by_day:
            day["ai_topic"] = topic_by_day[d]
        if d in _KAFKA:
            day["kafka"] = _KAFKA[d]
        out[date(2026, 12, d).isoformat()] = day
    return out


def _ex(name: str, light: int, full: int, reps: str) -> dict:
    return {"name": name, "sets_light": light, "sets_full": full, "reps": reps}


def _gym() -> dict:
    push_core = [
        _ex("Reverse crunch", 2, 2, "15"),
        _ex("Slow crunch", 2, 2, "15"),
        _ex("Alternating toe taps", 2, 2, "12/side"),
        _ex("Bent-knee hollow hold", 2, 2, "20 sec"),
    ]
    sessions = {
        "push": {
            "title": "Push",
            "focus": "Chest, shoulders, triceps",
            "cardio_min": 20,
            "core": push_core,
            "exercises": [
                _ex("Barbell bench press", 3, 4, "5-8"),
                _ex("Standing military press", 2, 3, "6-8"),
                _ex("Incline dumbbell press", 2, 3, "8-12"),
                _ex("Dips", 2, 3, "8-12"),
                _ex("High-to-low cable fly", 2, 3, "12-15"),
                _ex("Dumbbell lateral raise", 2, 3, "12-20"),
                _ex("EZ-bar skull crusher", 2, 3, "10-12"),
                _ex("Rope triceps pushdown", 1, 2, "12-15"),
            ],
        },
        "pull": {
            "title": "Pull",
            "focus": "Back, rear delts, traps, biceps",
            "cardio_min": 20,
            "exercises": [
                _ex("Bent-over barbell row", 3, 4, "6-8"),
                _ex("Pull-ups", 2, 3, "6-10"),
                _ex("Chest-supported T-bar row", 2, 3, "8-10"),
                _ex("Wide-grip lat pulldown", 2, 3, "10-12"),
                _ex("Face pull", 2, 3, "12-15"),
                _ex("Dumbbell shrug", 1, 2, "12-15"),
                _ex("Standing EZ-bar curl", 2, 3, "8-12"),
                _ex("Dumbbell hammer curl", 2, 3, "10-15"),
            ],
        },
        "legs": {
            "title": "Legs",
            "focus": "Quads, hamstrings, calves",
            "cardio_min": 15,
            "core": [
                _ex("Bicycle crunch", 2, 2, "12/side"),
                _ex("Heel touches", 2, 2, "15/side"),
                _ex("Dead bug", 2, 2, "10/side"),
                _ex("Supine abdominal brace", 2, 2, "30 sec"),
            ],
            "exercises": [
                _ex("Barbell back squat", 3, 4, "5-8"),
                _ex("Romanian deadlift", 2, 3, "8-10"),
                _ex("Leg press", 2, 3, "10-12"),
                _ex("Bulgarian split squat", 2, 3, "10/leg"),
                _ex("Leg extension", 2, 3, "12-15"),
                _ex("Seated hamstring curl", 3, 4, "10-15"),
                _ex("Standing calf raise", 3, 4, "15-20"),
            ],
        },
        "upper": {
            "title": "Upper",
            "focus": "Upper-body strength and size",
            "cardio_min": 20,
            "core": [
                _ex("Reverse crunch", 2, 2, "15"),
                _ex("Bicycle crunch", 2, 2, "12/side"),
                _ex("Slow crunch", 2, 2, "15"),
                _ex("Bent-knee hollow hold", 2, 2, "20 sec"),
            ],
            "exercises": [
                _ex("Incline barbell bench press", 3, 4, "6-8"),
                _ex("Chest-supported T-bar row", 3, 4, "8-10"),
                _ex("Seated dumbbell shoulder press", 2, 3, "8-12"),
                _ex("Chin-ups", 2, 3, "6-10"),
                _ex("Machine chest press", 1, 2, "10-12"),
                _ex("Cable lateral raise", 1, 2, "15-20"),
                _ex("Reverse pec deck", 1, 2, "15-20"),
                _ex("Preacher curl", 1, 2, "10-12"),
                _ex("Overhead cable triceps extension", 1, 2, "10-12"),
            ],
        },
        "functional": {
            "title": "Functional",
            "focus": "Conditioning, carries and core stability",
            "note": "Keep it moderate: Lower day is tomorrow.",
            "cardio_min": 10,
            "core": [_ex("Dead bug", 2, 2, "10/side"), _ex("Side plank on forearm", 2, 2, "30 sec/side")],
            "exercises": [
                _ex("Kettlebell swing", 2, 3, "15"),
                _ex("Farmer's carry", 2, 3, "30 m"),
                _ex("Battle ropes", 2, 3, "30 sec"),
                _ex("Sled push (light)", 2, 3, "20 m"),
                _ex("Medicine ball rotational throw", 2, 3, "8/side"),
                _ex("Suitcase carry", 2, 2, "30 m/side"),
                _ex("Pallof press", 2, 3, "12/side"),
            ],
        },
        "lower": {
            "title": "Lower",
            "focus": "Posterior chain, deadlift, glutes",
            "cardio_min": 15,
            "exercises": [
                _ex("Conventional barbell deadlift", 2, 3, "4-6"),
                _ex("Barbell front squat", 2, 3, "6-10"),
                _ex("Barbell hip thrust", 3, 4, "8-12"),
                _ex("Walking lunges", 2, 3, "12/leg"),
                _ex("Lying hamstring curl", 3, 4, "10-15"),
                _ex("Hip abduction machine", 2, 3, "15-20"),
                _ex("Seated calf raise", 3, 4, "15-20"),
            ],
        },
        "cardio": {
            "title": "Optional cardio",
            "focus": "30–40 min easy walk, cycle or jog plus stretching, or rest",
            "cardio_min": 35,
            "exercises": [],
        },
    }
    labels = [
        ("Baseline / technique", "3", "light"),
        ("Rep progression", "2-3", "light"),
        ("Full volume if recovered", "2", "full"),
        ("Load progression", "2", "full"),
        ("Controlled rep records", "1-2", "full"),
        ("Deload", "4-5", "light"),
        ("Rebuild volume", "2-3", "light"),
        ("Strength progression", "2", "full"),
        ("Rep progression", "1-2", "full"),
        ("Deload", "4-5", "light"),
        ("Performance challenge", "1-2", "full"),
        ("Final assessment", "1-2", "full"),
    ]
    start = date(2026, 11, 30)
    phases = []
    for i, (lab, rir, vol) in enumerate(labels):
        s = start + timedelta(days=7 * i)
        phases.append(
            {
                "start": s.isoformat(),
                "end": (s + timedelta(days=6)).isoformat(),
                "label": f"Week {i + 1}: {lab}",
                "rir": rir,
                "volume": vol,
            }
        )
    weekly = {
        "mon": "push",
        "tue": "pull",
        "wed": "legs",
        "thu": "upper",
        "fri": "functional",
        "sat": "lower",
        "sun": "cardio",
    }
    return {"weekly": weekly, "sessions": sessions, "phases": phases}


def _exercise_groups(gym: dict) -> list[dict]:
    groups, seen = [], set()
    for s in gym["sessions"].values():
        items = [e["name"] for e in s["exercises"] if e["name"] not in seen]
        seen.update(items)
        if items:
            groups.append({"label": s["title"], "items": items})
    core = [e["name"] for s in gym["sessions"].values() for e in s.get("core", [])]
    core = list(dict.fromkeys(c for c in core if c not in seen))
    seen.update(core)
    groups.append({"label": "Core", "items": core})
    alts = {
        "Alternatives: chest": [
            "Flat dumbbell press",
            "Decline bench press",
            "Smith machine incline press",
            "Pec deck fly",
            "Low-to-high cable fly",
            "Push-ups",
            "Weighted push-ups",
            "Dumbbell pullover",
        ],
        "Alternatives: back": [
            "Seated cable row",
            "One-arm dumbbell row",
            "Pendlay row",
            "Close-grip lat pulldown",
            "Single-arm lat pulldown",
            "Straight-arm cable pulldown",
            "Machine row",
            "Rack pull",
            "Inverted row",
            "Back extension",
        ],
        "Alternatives: shoulders": [
            "Arnold press",
            "Machine shoulder press",
            "Landmine press",
            "Cable front raise",
            "Rear delt dumbbell fly",
            "Upright row (cable)",
            "Barbell shrug",
        ],
        "Alternatives: arms": [
            "Barbell curl",
            "Incline dumbbell curl",
            "Cable curl",
            "Concentration curl",
            "Spider curl",
            "Close-grip bench press",
            "Bar triceps pushdown",
            "Dumbbell overhead extension",
            "Triceps kickback",
        ],
        "Alternatives: legs": [
            "Hack squat",
            "Goblet squat",
            "Smith machine squat",
            "Step-ups",
            "Stiff-leg deadlift",
            "Good morning",
            "Nordic hamstring curl",
            "Glute bridge",
            "Cable pull-through",
            "Trap-bar deadlift",
            "Leg press calf raise",
            "Single-leg calf raise",
        ],
        "Alternatives: core": [
            "Hanging knee raise",
            "Cable crunch",
            "Ab wheel rollout",
            "Plank on forearms",
            "Woodchopper (cable)",
            "Bird dog",
        ],
        "Conditioning": [
            "Rowing machine",
            "Assault bike",
            "Treadmill incline walk",
            "Stair climber",
            "Jump rope",
            "Box jumps",
            "Burpees",
            "Wall balls",
            "Cycling",
        ],
    }
    for label, items in alts.items():
        items = [i for i in items if i not in seen]
        seen.update(items)
        groups.append({"label": label, "items": items})
    return groups


def _f(key, label, type_, **kw) -> dict:
    return {"key": key, "label": label, "type": type_, **kw}


WEEKDAYS_WORK = ["mon", "tue", "wed", "thu", "fri"]
WEEKEND = ["sat", "sun"]


def build_default_config() -> dict:
    gym = _gym()
    modules = {
        "daily": {
            "key": "daily",
            "type": "checklist",
            "title": "Daily",
            "description": "Today's targets, habits, work and reading.",
            "sections": [
                {
                    "key": "fitness",
                    "title": "Fitness targets",
                    "fields": [
                        _f(
                            "run_km",
                            "Run",
                            "number",
                            unit="km",
                            step=0.5,
                            quick_add=0.5,
                            min=0,
                            max=100,
                            target_ref="run_km",
                            goal_total=75,
                        ),
                        _f(
                            "pushups",
                            "Push-ups",
                            "number",
                            step=1,
                            quick_add=10,
                            min=0,
                            max=2000,
                            target_ref="pushups",
                            goal_total=2000,
                        ),
                        _f(
                            "squats",
                            "Squats",
                            "number",
                            step=1,
                            quick_add=10,
                            min=0,
                            max=2000,
                            target_ref="squats",
                            goal_total=2000,
                        ),
                        _f(
                            "pullups",
                            "Pull-ups",
                            "number",
                            step=1,
                            quick_add=1,
                            min=0,
                            max=500,
                            target_ref="pullups",
                            goal_total=300,
                        ),
                        _f(
                            "burpees",
                            "Burpees",
                            "number",
                            step=1,
                            quick_add=5,
                            min=0,
                            max=1000,
                            target_ref="burpees",
                            goal_total=500,
                        ),
                        _f(
                            "plank_s",
                            "Plank",
                            "number",
                            unit="s",
                            step=15,
                            quick_add=15,
                            min=0,
                            max=7200,
                            target_ref="plank_s",
                            goal_total=2700,
                        ),
                    ],
                },
                {
                    "key": "habits",
                    "title": "Daily habits",
                    "fields": [
                        _f("steps", "10,000 steps", "checkbox"),
                        _f("sleep", "Slept 7–9 hours", "checkbox"),
                        _f("wake", "Up before 6:30 AM", "checkbox"),
                        _f("read", "Read 10 pages", "checkbox"),
                        _f("clean", "No alcohol or smoking", "checkbox"),
                    ],
                },
                {
                    "key": "work",
                    "title": "Work and learning",
                    "fields": [
                        _f("gym", "Gym session done", "checkbox"),
                        _f("kafka", "Kafka session", "checkbox", hint_ref="kafka", only_when_hint=True),
                        _f("ai", "AI learning", "checkbox", hint_ref="ai_topic", only_when_hint=True),
                        _f("p1", "Worked on Project 1", "checkbox", weekdays=WEEKDAYS_WORK),
                        _f(
                            "p1_notes",
                            "Project 1 notes",
                            "textarea",
                            weekdays=WEEKDAYS_WORK,
                            max_length=1000,
                            placeholder="What did you do on Project 1 today?",
                            in_summary=False,
                        ),
                        _f("p2", "Worked on Project 2", "checkbox", weekdays=WEEKDAYS_WORK),
                        _f(
                            "p2_notes",
                            "Project 2 notes",
                            "textarea",
                            weekdays=WEEKDAYS_WORK,
                            max_length=1000,
                            placeholder="What did you do on Project 2 today?",
                            in_summary=False,
                        ),
                        _f("p3", "Worked on Project 3", "checkbox", weekdays=WEEKEND),
                        _f(
                            "p3_notes",
                            "Project 3 notes",
                            "textarea",
                            weekdays=WEEKEND,
                            max_length=1000,
                            placeholder="What did you do on Project 3 today?",
                            in_summary=False,
                        ),
                    ],
                },
                {
                    "key": "reading",
                    "title": "Today's reading",
                    "fields": [
                        _f(
                            "reading_notes",
                            "What I learned",
                            "textarea",
                            hint_ref="reading",
                            max_length=1500,
                            placeholder="The key idea in 1–3 lines, plus one thing I'll apply",
                            in_summary=False,
                        ),
                    ],
                },
            ],
        },
        "spending": {
            "key": "spending",
            "type": "log",
            "title": "Spending",
            "item_title_field": "category",
            "fields": [
                _f("amount", "Amount", "money", unit="₹", min=0.01, max=10_000_000, required=True),
                _f("category", "Category", "select", options_ref="spend_categories", required=True),
                _f("note", "Note", "text", max_length=80, placeholder="Optional, e.g. jeans"),
            ],
            "goals": [
                {
                    "key": "budget",
                    "label": "Budget for the period",
                    "field": "amount",
                    "period": "range",
                    "direction": "at_most",
                }
            ],
        },
        "savings": {
            "key": "savings",
            "type": "log",
            "title": "Savings",
            "item_title_field": "category",
            "fields": [
                _f("amount", "Amount", "money", unit="₹", min=0.01, max=100_000_000, required=True),
                _f("category", "Category", "select", options_ref="save_categories", required=True),
                _f("note", "Note", "text", max_length=80, placeholder="Optional, e.g. Nifty 50 index fund"),
            ],
        },
        "money": {
            "key": "money",
            "type": "overview",
            "title": "Money overview",
            "description": "Everything saved and spent so far, in one place.",
            "widgets": [
                {
                    "type": "stat",
                    "label": "Saved so far",
                    "module": "savings",
                    "field": "amount",
                    "agg": "sum",
                    "tone": "good",
                },
                {
                    "type": "stat",
                    "label": "Spent so far",
                    "module": "spending",
                    "field": "amount",
                    "agg": "sum",
                    "tone": "bad",
                },
                {
                    "type": "stat",
                    "label": "Spent per day",
                    "module": "spending",
                    "field": "amount",
                    "agg": "avg_per_day",
                },
                {
                    "type": "group_bars",
                    "label": "Where your savings went",
                    "module": "savings",
                    "field": "amount",
                    "by": "category",
                    "tone": "good",
                },
                {
                    "type": "group_bars",
                    "label": "What you spent on",
                    "module": "spending",
                    "field": "amount",
                    "by": "category",
                    "tone": "bad",
                },
                {"type": "top_items", "label": "Top 5 purchases", "module": "spending", "field": "amount"},
                {"type": "day_table", "label": "Spending by day", "module": "spending", "field": "amount"},
                {"type": "day_table", "label": "Savings by day", "module": "savings", "field": "amount"},
            ],
        },
        "food": {
            "key": "food",
            "type": "log",
            "title": "Food",
            "item_title_field": "name",
            "group_by": "meal",
            "fields": [
                _f("name", "What did you eat?", "text", required=True, max_length=60, placeholder="e.g. Roti with dal"),
                _f("qty", "Quantity", "select", options_ref="food_qty", default="1"),
                _f("unit", "Unit", "select", options_ref="food_units", default="plate"),
                _f("meal", "Meal", "select", options_ref="meals", required=True),
                _f("kcal", "Calories", "number", unit="kcal", min=0, max=10000, step=1, required=True),
                _f("protein", "Protein", "number", unit="g", min=0, max=1000, step=0.1),
                _f("carbs", "Carbs", "number", unit="g", min=0, max=2000, step=0.1),
                _f("fats", "Fats", "number", unit="g", min=0, max=1000, step=0.1),
            ],
            "goals": [
                {
                    "key": "kcal_goal",
                    "label": "Daily calories",
                    "field": "kcal",
                    "period": "day",
                    "value": 2300,
                    "direction": "at_most",
                },
                {
                    "key": "protein_goal",
                    "label": "Daily protein",
                    "field": "protein",
                    "period": "day",
                    "value": 130,
                    "direction": "at_least",
                },
            ],
        },
        "gym": {
            "key": "gym",
            "type": "workout",
            "title": "Gym",
            "item_title_field": "exercise",
            "fields": [
                _f("exercise", "Exercise", "select", options_ref="exercises", required=True),
                _f("sets", "Sets", "select", options_ref="sets", required=True, default="3"),
                _f("reps", "Reps", "text", max_length=40, placeholder="e.g. 8, 8, 7 or 10/leg"),
                _f("kg", "Weight", "number", unit="kg", min=0, max=1000, step=0.5),
            ],
        },
        "progress": {
            "key": "progress",
            "type": "overview",
            "title": "Progress",
            "description": "Challenge totals so far.",
            "widgets": [
                {
                    "type": "stat",
                    "label": "Run (km)",
                    "module": "daily",
                    "field": "run_km",
                    "agg": "sum",
                    "tone": "good",
                },
                {"type": "stat", "label": "Push-ups", "module": "daily", "field": "pushups", "agg": "sum"},
                {"type": "stat", "label": "Squats", "module": "daily", "field": "squats", "agg": "sum"},
                {"type": "stat", "label": "Pull-ups", "module": "daily", "field": "pullups", "agg": "sum"},
                {"type": "stat", "label": "Burpees", "module": "daily", "field": "burpees", "agg": "sum"},
                {"type": "stat", "label": "Gym days", "module": "gym", "agg": "days_logged"},
                {"type": "day_table", "label": "Calories by day", "module": "food", "field": "kcal"},
            ],
        },
    }
    options = {
        "spend_categories": {
            "label": "Spending categories",
            "groups": [
                {
                    "label": "Categories",
                    "items": [
                        "Food",
                        "Ration/Groceries",
                        "Clothes",
                        "Transport",
                        "Bills",
                        "Health",
                        "Fun",
                        "Learning",
                        "Other",
                    ],
                }
            ],
        },
        "save_categories": {
            "label": "Savings categories",
            "groups": [
                {
                    "label": "Categories",
                    "items": [
                        "SIP / Mutual funds",
                        "Fixed deposit (FD)",
                        "Recurring deposit (RD)",
                        "Stocks",
                        "PPF",
                        "EPF / VPF",
                        "NPS",
                        "Gold / SGB",
                        "Land / Property",
                        "Emergency fund",
                        "Savings account",
                        "Crypto",
                        "Other",
                    ],
                }
            ],
        },
        "meals": {"label": "Meals", "groups": [{"label": "Meals", "items": ["Breakfast", "Lunch", "Snack", "Dinner"]}]},
        "food_qty": {
            "label": "Food quantities",
            "groups": [
                {"label": "Quantity", "items": ["¼", "½", "¾", "1", "1½", "2", "2½", "3", "4", "5", "6", "8", "10"]}
            ],
        },
        "food_units": {
            "label": "Food units",
            "groups": [
                {
                    "label": "Units",
                    "items": [
                        "plate",
                        "bowl",
                        "cup",
                        "glass",
                        "tablespoon",
                        "teaspoon",
                        "piece",
                        "slice",
                        "roti",
                        "katori",
                        "handful",
                        "serving",
                        "grams",
                        "ml",
                    ],
                }
            ],
        },
        "sets": {"label": "Sets", "groups": [{"label": "Sets", "items": ["1", "2", "3", "4", "5", "6", "7", "8"]}]},
        "exercises": {"label": "Exercise library", "groups": _exercise_groups(gym)},
    }
    navigation = [
        {"key": "progress", "label": "Progress", "icon": "chart", "module": "progress"},
        {"key": "daily", "label": "Daily", "icon": "calendar", "module": "daily"},
        {"key": "gym", "label": "Gym", "icon": "dumbbell", "module": "gym"},
        {"key": "food", "label": "Food", "icon": "food", "module": "food"},
        {"key": "spending", "label": "Spending", "icon": "wallet", "module": "spending"},
        {"key": "savings", "label": "Savings", "icon": "piggy", "module": "savings"},
        {"key": "money", "label": "Money overview", "icon": "chart", "module": "money"},
        {"key": "customize", "label": "Customize", "icon": "settings", "kind": "customize"},
        {"key": "admin", "label": "Users", "icon": "shield", "kind": "admin"},
    ]
    schedule = {
        "period": {"start": "2026-12-03", "end": "2026-12-31", "title": "December challenge"},
        "metrics": [
            {"key": "day_type", "label": "Day type", "kind": "text"},
            {"key": "run_km", "label": "Run", "unit": "km"},
            {"key": "pushups", "label": "Push-ups"},
            {"key": "squats", "label": "Squats"},
            {"key": "pullups", "label": "Pull-ups"},
            {"key": "burpees", "label": "Burpees"},
            {"key": "plank_s", "label": "Plank", "unit": "s"},
            {"key": "reading", "label": "Reading", "kind": "text"},
            {"key": "ai_topic", "label": "AI topic", "kind": "text"},
            {"key": "kafka", "label": "Kafka session", "kind": "text"},
        ],
        "days": _days(),
        "gym": gym,
    }
    cfg = {
        "schema_version": 1,
        "app_title": "Life Tracker",
        "navigation": navigation,
        "modules": modules,
        "options": options,
        "schedule": schedule,
    }
    # Validate at build time so a bad default can never ship.
    return AppConfig.model_validate(cfg).model_dump(mode="json")
