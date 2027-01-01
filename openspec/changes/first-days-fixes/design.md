# Design

## Context

- A check-in is saved as a whole each time (`PUT /check-in/{date}`); its answers feed the readiness score.
- Past workouts refuse every update, so that a plan is not rewritten after the fact.
- An activity's detail knows its planned workout only through the plan match, which needs steps.

## Goals / Non-Goals

**Goals:** the four fixes with the least new surface.

**Non-Goals:** using alcohol in any score before there is data to judge it by.

## Decisions

**D1. Default range** is a changed start value; the choice is still not remembered.

**D2. Alcohol is stored on the day it is asked**, as 0, 1 or 2 in a nullable column. The question is about yesterday, so the value sits next to the sleep and HRV it may have affected. No answer stays different from "None". It gets no circle in the Planner and no line in the chart: a scale of three steps does not fit the 1-5 ones.

**D3. An own endpoint for the note**, `PUT /plan/workouts/{id}/note`, instead of an exception in the update rules. The revision of a past workout is left alone, so its week does not ask for a push.

**D4. `workout_name` on the activity detail**, independent of the plan match, so that workouts without steps are named too.

**D5. A Livelox link is a column of the user's activity data** with its own endpoint, like the name. Only `https` on livelox.com is accepted, because the page opens it. The link stays when the sport changes, but is shown for orienteering only.

**D6. The week picker is the existing date picker with a `week` mode**: it already walks from year to month to day. A picked week always restarts the list, also when it is loaded, so the result is the same wherever it was.

**D7. VO2 max values are held in the legend, not in the data**, so the lines still show only real readings.

## Risks / Trade-offs

- A note edited after a push differs from the event in intervals.icu → accepted, the app is where it is read.
