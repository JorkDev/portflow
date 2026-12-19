from datetime import datetime, timedelta, UTC
from decimal import Decimal
from types import SimpleNamespace

from app.risk import (
    calculate_tiered_cost,
    calculate_charge,
    evaluate_eligibility,
)


TIERS = [
    {"up_to": 3, "daily_rate": "80.00"},
    {"up_to": None, "daily_rate": "125.00"},
]


def test_no_charge():
    assert calculate_tiered_cost(0, TIERS) == Decimal("0.00")


def test_first_tier():
    assert calculate_tiered_cost(3, TIERS) == Decimal("240.00")


def test_progressive_tiers():
    assert calculate_tiered_cost(4, TIERS) == Decimal("365.00")


def test_free_time_calculation():
    start = datetime(2026, 1, 1, tzinfo=UTC)

    result = calculate_charge(
        start,
        start + timedelta(days=9),
        5,
        TIERS,
    )

    assert result["chargeable_days"] == 4
    assert result["cost_usd"] == 365.0


def test_unknown_customs_state_blocks_pickup():
    container = SimpleNamespace(
        customs_release=None,
        customs_blocked=False,
        commercial_release=True,
        physically_available=True,
        facility_requirements_met=True,
        status="released",
    )

    assert evaluate_eligibility(container)["eligible"] is False


def test_valid_release():
    container = SimpleNamespace(
        customs_release=True,
        customs_blocked=False,
        commercial_release=True,
        physically_available=True,
        facility_requirements_met=True,
        status="released",
    )

    assert evaluate_eligibility(container)["eligible"] is True
