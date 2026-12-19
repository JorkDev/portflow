from datetime import datetime, time, timedelta, UTC
from types import SimpleNamespace
from zoneinfo import ZoneInfo

from sqlalchemy import select

from app.models import (
    Container,
    Shipment,
    Facility,
    Port,
    Appointment,
    TariffRule,
)

from app.optimizer import maximize_savings
from app.risk import evaluate_eligibility, evaluate_risk


LIMA = ZoneInfo("America/Lima")

SLOT_HOURS = [8, 11, 15]
SLOT_DURATION = timedelta(hours=1)
SLOT_CAPACITY = 1


def generate_windows(now, horizon_hours):
    today = now.astimezone(LIMA).date()
    horizon = now + timedelta(hours=horizon_hours)

    windows = []

    for day_offset in range(horizon_hours // 24 + 2):
        date = today + timedelta(days=day_offset)

        for hour in SLOT_HOURS:
            start = datetime.combine(
                date,
                time(hour),
                tzinfo=LIMA,
            ).astimezone(UTC)

            end = start + SLOT_DURATION

            if start >= now + timedelta(minutes=30) and end <= horizon:
                windows.append((start, end))

    return windows


def available_capacity(
    facility_id,
    start,
    end,
    appointments,
):
    occupied = sum(
        appointment.facility_id == facility_id
        and appointment.window_start < end
        and appointment.window_end > start
        for appointment in appointments
    )

    return max(0, SLOT_CAPACITY - occupied)


def create_plan(db, horizon_hours):
    now = datetime.now(UTC)

    records = list(db.execute(
        select(Container, Shipment, Facility, Port)
        .join(Shipment, Container.shipment_id == Shipment.id)
        .join(Facility, Shipment.terminal_id == Facility.id)
        .join(Port, Facility.port_id == Port.id)
        .where(Container.status.in_([
            "discharged",
            "released",
            "appointment_confirmed",
        ]))
        .order_by(Container.id)
    ))

    confirmed = list(db.scalars(
        select(Appointment).where(
            Appointment.status == "confirmed",
            Appointment.appointment_type == "pickup",
        )
    ))

    booked_ids = {
        appointment.container_id
        for appointment in confirmed
    }

    candidates = []
    blocked_count = 0
    locked_count = 0

    for container, shipment, facility, port in records:
        if not evaluate_eligibility(container)["eligible"]:
            blocked_count += 1
            continue

        if container.id in booked_ids:
            locked_count += 1
            continue

        candidates.append((container, shipment, facility, port))

    slots = []

    facilities = {
        facility.id: facility
        for _, _, facility, _ in candidates
    }

    for facility_id in sorted(facilities):
        for start, end in generate_windows(now, horizon_hours):
            capacity = available_capacity(
                facility_id,
                start,
                end,
                confirmed,
            )

            if capacity:
                slots.append({
                    "facility_id": facility_id,
                    "start": start,
                    "end": end,
                    "capacity": capacity,
                })

    savings_matrix = []
    baseline_costs = []
    projected_costs = {}

    for i, (container, _, facility, _) in enumerate(candidates):
        rules = list(db.scalars(
            select(TariffRule).where(
                TariffRule.container_id == container.id
            )
        ))

        baseline = evaluate_risk(
            container,
            rules,
            now,
        )["projected_cost_usd"]

        baseline_costs.append(baseline)

        savings_row = []

        for j, slot in enumerate(slots):
            if slot["facility_id"] != facility.id:
                savings_row.append(0)
                continue

            proposal = SimpleNamespace(
                window_start=slot["start"],
            )

            projected = evaluate_risk(
                container,
                rules,
                now,
                proposal,
            )["projected_cost_usd"]

            projected_costs[i, j] = projected

            savings_row.append(
                max(0, round((baseline - projected) * 100))
            )

        savings_matrix.append(savings_row)

    assignments = maximize_savings(
        savings_matrix,
        [slot["capacity"] for slot in slots],
    )

    recommendations = []

    for i, j in assignments:
        container, _, facility, port = candidates[i]
        slot = slots[j]

        recommendations.append({
            "container_id": container.id,
            "container_number": container.number,
            "port": port.name,
            "terminal": facility.name,
            "facility_id": facility.id,
            "window_start": slot["start"],
            "window_end": slot["end"],
            "baseline_cost_usd": baseline_costs[i],
            "optimized_cost_usd": projected_costs[i, j],
            "estimated_savings_usd": round(
                baseline_costs[i] - projected_costs[i, j],
                2,
            ),
        })

    recommendations.sort(
        key=lambda item: item["estimated_savings_usd"],
        reverse=True,
    )

    total_savings = round(sum(
        item["estimated_savings_usd"]
        for item in recommendations
    ), 2)

    baseline_total = round(sum(baseline_costs), 2)

    return {
        "simulation": True,
        "algorithm": "minimum_cost_flow",
        "generated_at": now,
        "horizon_hours": horizon_hours,
        "candidate_count": len(candidates),
        "blocked_count": blocked_count,
        "locked_appointments": locked_count,
        "available_slots": len(slots),
        "recommended_count": len(recommendations),
        "unassigned_count": len(candidates) - len(recommendations),
        "baseline_cost_usd": baseline_total,
        "optimized_cost_usd": round(
            baseline_total - total_savings,
            2,
        ),
        "estimated_savings_usd": total_savings,
        "recommendations": recommendations,
    }
