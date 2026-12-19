from datetime import datetime, UTC
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, AwareDatetime, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.config import settings
from app.models import (
    Appointment,
    Container,
    Facility,
    OperationalEvent,
    Shipment,
)
from app.planner import (
    SLOT_DURATION,
    available_capacity,
    create_plan,
    generate_windows,
)
from app.risk import evaluate_eligibility


router = APIRouter(
    prefix="/api/v1",
    tags=["Planning"],
)


class OptimizeRequest(BaseModel):
    horizon_hours: int = Field(
        default=72,
        ge=24,
        le=72,
    )


class PlanItem(BaseModel):
    container_id: int
    window_start: AwareDatetime


class ApplyRequest(BaseModel):
    items: list[PlanItem] = Field(
        min_length=1,
        max_length=100,
    )


@router.post("/plans/optimize")
def optimize(
    request: OptimizeRequest,
    db: Session = Depends(get_db),
):
    plan = create_plan(
        db,
        request.horizon_hours,
    )

    plan["confirmation_enabled"] = settings.portflow_allow_demo_writes

    return plan


@router.post("/plans/apply")
def apply_plan(
    request: ApplyRequest,
    db: Session = Depends(get_db),
):
    if not settings.portflow_allow_demo_writes:
        raise HTTPException(
            403,
            "Appointment confirmation is disabled in public demo mode",
        )

    now = datetime.now(UTC)

    ids = [
        item.container_id
        for item in request.items
    ]

    if len(ids) != len(set(ids)):
        raise HTTPException(
            422,
            "Duplicate containers in plan",
        )

    valid_windows = {
        start
        for start, _ in generate_windows(now, 72)
    }

    created = []

    with db.begin():
        records = list(db.execute(
            select(Container, Shipment)
            .join(
                Shipment,
                Container.shipment_id == Shipment.id,
            )
            .where(Container.id.in_(ids))
            .order_by(Container.id)
            .with_for_update(of=Container)
        ))

        record_map = {
            container.id: (container, shipment)
            for container, shipment in records
        }

        facility_ids = {
            shipment.terminal_id
            for _, shipment in records
        }

        db.execute(
            select(Facility)
            .where(Facility.id.in_(facility_ids))
            .order_by(Facility.id)
            .with_for_update()
        ).all()

        confirmed = list(db.scalars(
            select(Appointment).where(
                Appointment.status == "confirmed",
                Appointment.appointment_type == "pickup",
            )
        ))

        for item in request.items:
            record = record_map.get(item.container_id)

            if record is None:
                raise HTTPException(404, "Container not found")

            container, shipment = record

            if not evaluate_eligibility(container)["eligible"]:
                raise HTTPException(
                    409,
                    f"{container.number}: not eligible for pickup",
                )

            if any(
                a.container_id == container.id
                for a in confirmed
            ):
                raise HTTPException(
                    409,
                    f"{container.number}: appointment already exists",
                )

            start = item.window_start.astimezone(UTC)
            end = start + SLOT_DURATION

            if start not in valid_windows:
                raise HTTPException(
                    409,
                    "Invalid or expired appointment window",
                )

            if available_capacity(
                shipment.terminal_id,
                start,
                end,
                confirmed,
            ) <= 0:
                raise HTTPException(
                    409,
                    "Appointment capacity exhausted",
                )

            reference = f"DEMO-{uuid4().hex[:12].upper()}"

            appointment = Appointment(
                container_id=container.id,
                facility_id=shipment.terminal_id,
                appointment_type="pickup",
                window_start=start,
                window_end=end,
                status="confirmed",
                external_reference=reference,
            )

            previous_status = container.status
            container.status = "appointment_confirmed"

            db.add(appointment)

            db.add(OperationalEvent(
                container_id=container.id,
                event_type="appointment_confirmed_simulated",
                occurred_at=now,
                source="demo",
                payload={
                    "simulated": True,
                    "reference": reference,
                    "previous_status": previous_status,
                    "window_start": start.isoformat(),
                    "window_end": end.isoformat(),
                },
            ))

            confirmed.append(appointment)

            created.append({
                "container_id": container.id,
                "container_number": container.number,
                "reference": reference,
                "window_start": start,
                "window_end": end,
            })

    return {
        "simulation": True,
        "confirmed_count": len(created),
        "appointments": created,
    }
