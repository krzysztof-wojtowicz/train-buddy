"""The MCP server: tool registration, the clock and error mapping (mcp-server design D1, D2, D6)."""

from collections.abc import Callable, Iterator
from contextlib import contextmanager
from datetime import date, datetime
from typing import Annotated

from fastapi import HTTPException
from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.server.transport_security import TransportSecuritySettings
from mcp.types import ToolAnnotations
from pydantic import Field
from sqlalchemy.orm import Session
from starlette.datastructures import State
from starlette.types import Receive, Scope, Send

from app.api import athlete_notes, plan, season
from app.db.engine import read_session
from app.mcp import read, write

# Every hint is set: the protocol's defaults assume the worst case.
READ = ToolAnnotations(
    read_only_hint=True, destructive_hint=False, idempotent_hint=True, open_world_hint=False
)


# spec: mcp-server / Working guidance. Read on every connection, so kept short (design D7).
INSTRUCTIONS = """\
runtime holds the athlete's training plan, season and completed activities.
- Call get_training_context first, before answering about training or proposing changes.
- Respect an illness event, or a check-in note that reports illness or injury: while it \
applies, plan rest or only very easy training.
- For how the athlete felt, and how that relates to sleep or HRV, call get_health_history.
- Preview workout changes and show the proposal. Save only after the user agrees.
- Give sports without structure one step with a time and an intensity, so they carry load. \
In steps, an easy continuous session is one warm-up step and any other continuous session one \
interval step. Example: padel is one interval step of 90 minutes at heart-rate zone 3.
- Push to intervals.icu only when the user asks; after saving, say when a week is not pushed.
- Answer in the user's language.
"""

WRITE = ToolAnnotations(
    read_only_hint=False, destructive_hint=False, idempotent_hint=True, open_world_hint=False
)
# Creates something new on every call.
CREATE = WRITE.model_copy(update={"idempotent_hint": False})
# Overwrites or deletes what the user planned.
REPLACE = CREATE.model_copy(update={"destructive_hint": True})
# Replaces the whole text.
OVERWRITE = WRITE.model_copy(update={"destructive_hint": True})
# Overwrites and deletes events in intervals.icu.
PUSH = OVERWRITE.model_copy(update={"open_world_hint": True})


def local_now() -> datetime:
    return datetime.now().astimezone()


def transport_security(public_host: str) -> TransportSecuritySettings:
    """Localhost as in the library's default, and the public host when there is one."""
    hosts = ["127.0.0.1:*", "localhost:*", "[::1]:*"]
    origins = [f"http://{h}" for h in hosts]
    if public_host:
        hosts.append(public_host)
        origins.append(f"https://{public_host}")
    return TransportSecuritySettings(allowed_hosts=hosts, allowed_origins=origins)


class McpEndpoint:
    """The ASGI endpoint of `/mcp`, served by the current session manager of `mcp`."""

    def __init__(self, mcp: MCPServer) -> None:
        self.mcp = mcp

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        await self.mcp.session_manager.handle_request(scope, receive, send)


def create_mcp(state: State, clock: Callable[[], datetime]) -> MCPServer:
    mcp = MCPServer("runtime", instructions=INSTRUCTIONS)

    @contextmanager
    def refusals() -> Iterator[None]:
        """An API refusal becomes a tool error with its reason."""
        try:
            yield
        except HTTPException as e:
            raise ToolError(e.detail) from e

    @contextmanager
    def session(read_only: bool = False) -> Iterator[Session]:
        """One transaction per tool call."""
        new = read_session if read_only else Session
        with refusals(), new(state.engine) as s, s.begin():
            yield s

    @mcp.tool(annotations=READ)
    def get_training_context() -> read.TrainingContext:
        """Everything planning needs: today, last sync, fitness, fatigue and form, recovery,
        readiness, the last 7 days of check-ins, VO2 max, athlete notes, active goals, events from
        today on, sports, the last 6 completed weeks and the current and next week in full."""
        today = clock().date()
        with session(read_only=True) as s:
            return read.training_context(s, today, state.worker is not None)

    @mcp.tool(annotations=READ)
    def get_season(
        start: Annotated[date, Field(description="Monday of the first week")],
        count: Annotated[int, Field(ge=1, le=53, description="Number of weeks")],
    ) -> read.Season:
        """The season in short: each week's focus, target time and planned and done time and
        load, plus the events in that range."""
        today = clock().date()
        with session(read_only=True) as s:
            return read.season_view(s, start, count, today)

    @mcp.tool(annotations=READ)
    def list_activities(
        start: Annotated[date, Field(description="First day, local")],
        end: Annotated[date, Field(description="Last day; the range is at most 366 days")],
        sport_key: Annotated[str | None, Field(description="Only this sport")] = None,
    ) -> list[read.ListedActivity]:
        """Completed activities of a date range, newest first, with load and feedback."""
        with session(read_only=True) as s:
            return read.list_activities(s, start, end, sport_key)

    @mcp.tool(annotations=READ)
    def get_activity(
        activity_id: Annotated[str, Field(description="Activity ID from a list or a week")],
    ) -> read.ActivityDetail:
        """One activity in detail: zones, laps, feedback and comparison with the planned
        workout."""
        with session(read_only=True) as s:
            return read.activity(s, activity_id)

    @mcp.tool(annotations=READ)
    def get_weeks(
        start: Annotated[date, Field(description="Monday of the first week")],
        count: Annotated[int, Field(ge=1, le=12, description="Number of weeks")] = 1,
    ) -> list[read.Week]:
        """Planned and done training week by week: each week's focus, target, push state and
        totals, and each day's fitness, fatigue, form, planned workouts with their steps and
        activities."""
        today = clock().date()
        with session(read_only=True) as s:
            return read.weeks(s, start, count, today)

    @mcp.tool(annotations=READ)
    def get_health_history(
        start: Annotated[date, Field(description="First day, local")],
        end: Annotated[date, Field(description="Last day; the range is at most 366 days")],
    ) -> list[read.HealthDay]:
        """Health and check-ins day by day, oldest first: HRV, resting heart rate, sleep time and
        score, and the athlete's own answers 1-5 and note. Energy and mood 5 is best, soreness
        and stress 1 is best. Alcohol is that of the day before: 0 none, 1 some, 2 a lot. Days
        with neither are left out."""
        with session(read_only=True) as s:
            return read.health_history(s, start, end)

    @mcp.tool(annotations=READ)
    def get_zones(
        sport_key: Annotated[str, Field(description="Sport key, for example run, ride or swim")],
    ) -> read.Zones:
        """Thresholds and heart-rate, power and pace zones of a sport."""
        today = clock().date()
        with session(read_only=True) as s:
            return read.zones(s, sport_key, today)

    @mcp.tool(annotations=REPLACE)
    def change_workouts(
        changes: Annotated[list[write.Change], Field(min_length=1, max_length=50)],
        save: Annotated[
            bool, Field(description="false: preview only. true: save, after the user agreed")
        ] = False,
    ) -> write.ChangeResult:
        """Add, update or delete planned workouts, all or none, today or later. Without
        save=true nothing is saved: the answer shows the touched weeks as they would become.
        A workout's steps give its time and load. Each entry needs its kind, for example
        {"kind": "step", "type": "interval", "length": {"unit": "s", "value": 5400}, "target":
        {"kind": "hr", "mode": "zone", "low": 3}} or {"kind": "repeat", "count": 5, "steps":
        [...]}. Length units: s (seconds), m (meters), lap (ends on the lap button)."""
        today = clock().date()
        with session() as s:
            return write.change_workouts(s, changes, save, today)

    @mcp.tool(annotations=WRITE)
    def set_season_weeks(
        weeks: Annotated[list[write.SeasonWeekIn], Field(min_length=1, max_length=53)],
    ) -> list[season.WeekPlanOut]:
        """Set the focus and target time of season weeks, all or none. Saves at once."""
        with session() as s:
            return write.set_season_weeks(s, weeks)

    @mcp.tool(annotations=CREATE)
    def save_event(
        fields: write.EventFields,
        # No default: a misnamed ID would be dropped and create a duplicate.
        event_id: Annotated[int | None, Field(description="null to create an event")],
    ) -> season.EventOut:
        """Create or update a season event (race, trip, camp, illness, other). Saves at once."""
        with session() as s:
            return write.save_event(s, event_id, fields)

    @mcp.tool(annotations=WRITE)
    def save_feedback(activity_id: str, fields: write.FeedbackEdit) -> read.ReadFeedback:
        """Save the user's feedback on an activity: rpe 1-10, feel 1 (very bad) to 5 (very
        good), comment. Only the given fields change; null clears one. Saves at once."""
        with session() as s:
            return write.save_feedback(s, activity_id, fields)

    @mcp.tool(annotations=CREATE)
    def save_goal(
        fields: write.GoalFields,
        # No default, as in save_event: a misnamed ID must not create a duplicate.
        goal_id: Annotated[int | None, Field(description="null to create a goal")],
    ) -> read.ReadGoal:
        """Create a training goal or update one, its status included. Saves at once."""
        today = clock().date()
        with session() as s:
            return write.save_goal(s, goal_id, fields, today)

    @mcp.tool(annotations=OVERWRITE)
    def save_athlete_notes(
        text: Annotated[
            str,
            Field(
                max_length=athlete_notes.MAX_LENGTH,
                description="The whole new text; it replaces the notes, so keep what still holds",
            ),
        ],
    ) -> athlete_notes.NotesOut:
        """Save the athlete's standing facts and preferences (availability, limits, habits,
        injuries). Read the current notes in the training context first. Saves at once."""
        with session() as s:
            return athlete_notes.put_notes(athlete_notes.NotesIn(text=text), s)

    @mcp.tool(annotations=PUSH)
    def push_week(
        week_start: Annotated[date, Field(description="Monday of the week")],
    ) -> plan.PushOut:
        """Send one week's planned workouts to intervals.icu. Only when the user asks."""
        with refusals():
            today = clock().date()
            return plan.push(state.engine, state.intervals, week_start, today, state.settings.env)

    return mcp
