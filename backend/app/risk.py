from datetime import timedelta
from decimal import Decimal
from math import ceil


ZERO = Decimal("0.00")


def calculate_tiered_cost(chargeable_days: int, tiers: list) -> Decimal:
    total = ZERO
    previous_limit = 0

    for tier in tiers:
        upper_limit = tier["up_to"]

        if upper_limit is None:
            upper_limit = chargeable_days

        quantity = max(
            0,
            min(chargeable_days, upper_limit) - previous_limit,
        )

        total += Decimal(str(tier["daily_rate"])) * quantity
        previous_limit = upper_limit

    return total.quantize(Decimal("0.01"))


def calculate_charge(start, end, free_days, tiers):
    deadline = start + timedelta(days=free_days)

    elapsed_days = max(
        0,
        ceil((end - start).total_seconds() / 86400),
    )

    chargeable_days = max(0, elapsed_days - free_days)

    return {
        "deadline": deadline,
        "elapsed_days": elapsed_days,
        "chargeable_days": chargeable_days,
        "cost_usd": float(
            calculate_tiered_cost(chargeable_days, tiers)
        ),
    }


def evaluate_eligibility(container):
    checks = [
        (container.customs_release is True, "Customs release missing"),
        (container.customs_blocked is False, "Customs block or unknown status"),
        (container.commercial_release is True, "Commercial release missing"),
        (container.physically_available is True, "Container unavailable"),
        (container.facility_requirements_met is True, "Facility requirements pending"),
    ]

    reasons = [
        reason for passed, reason in checks
        if not passed
    ]

    valid_status = container.status in {
        "discharged",
        "released",
        "appointment_confirmed",
    }

    return {
        "eligible": valid_status and not reasons,
        "reasons": reasons,
    }


def evaluate_risk(container, rules, now, next_appointment=None):
    eligibility = evaluate_eligibility(container)

    if container.picked_up_at:
        projected_pickup = container.picked_up_at
    elif next_appointment and next_appointment.window_start > now:
        projected_pickup = next_appointment.window_start
    else:
        projected_pickup = now + timedelta(
            hours=48 if eligibility["eligible"] else 72
        )

    if container.empty_returned_at:
        projected_return = container.empty_returned_at
    elif container.delivered_at:
        projected_return = now + timedelta(hours=24)
    elif container.picked_up_at:
        projected_return = now + timedelta(hours=36)
    else:
        projected_return = projected_pickup + timedelta(hours=48)

    timestamps = {
        "discharged": container.discharged_at,
        "picked_up": container.picked_up_at,
        "delivered": container.delivered_at,
        "empty_returned": container.empty_returned_at,
    }

    forecasts = {
        "picked_up": projected_pickup,
        "empty_returned": projected_return,
    }

    charges = []
    active_deadlines = []

    for rule in rules:
        start = timestamps.get(rule.start_event)

        if start is None:
            continue

        actual_end = timestamps.get(rule.end_event)

        current_end = actual_end or now

        forecast_end = (
            actual_end
            or forecasts.get(rule.end_event)
            or now
        )

        current = calculate_charge(
            start,
            current_end,
            rule.free_days,
            rule.tiers,
        )

        forecast = calculate_charge(
            start,
            forecast_end,
            rule.free_days,
            rule.tiers,
        )

        if actual_end is None:
            active_deadlines.append(current["deadline"])

        charges.append({
            "charge_type": rule.charge_type,
            "free_days": rule.free_days,
            "closed": actual_end is not None,
            "deadline": current["deadline"],
            "chargeable_days": current["chargeable_days"],
            "current_cost_usd": current["cost_usd"],
            "projected_cost_usd": forecast["cost_usd"],
        })

    deadline = min(active_deadlines) if active_deadlines else None

    remaining_hours = (
        round((deadline - now).total_seconds() / 3600, 1)
        if deadline else None
    )

    current_cost = round(
        sum(charge["current_cost_usd"] for charge in charges),
        2,
    )

    projected_cost = round(
        sum(charge["projected_cost_usd"] for charge in charges),
        2,
    )

    if container.empty_returned_at:
        risk_level = "closed"
    elif container.status == "prearrival":
        risk_level = "prearrival"
    elif deadline is None:
        risk_level = "unknown"
    elif remaining_hours <= 0:
        risk_level = "critical"
    elif remaining_hours <= 24:
        risk_level = "high"
    elif remaining_hours <= 72 or projected_cost > current_cost:
        risk_level = "watch"
    else:
        risk_level = "low"

    return {
        "risk_level": risk_level,
        "deadline": deadline,
        "remaining_hours": remaining_hours,
        "current_cost_usd": current_cost,
        "projected_cost_usd": projected_cost,
        "charges": charges,
        "eligibility": eligibility,
        "forecast_method": "deterministic_demo_baseline",
    }
