from datetime import date, datetime, time, timedelta, UTC
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Appointment, Container, Facility, Port


router = APIRouter(
    prefix="/api/v1",
    tags=["Appointments"],
)

LIMA = ZoneInfo("America/Lima")


@router.get("/appointments")
def list_appointments(
    start_date: date | None = None,
    days: int = Query(7, ge=1, le=14),
    db: Session = Depends(get_db),
):
    now = datetime.now(UTC)

    first_date = (
        start_date
        or now.astimezone(LIMA).date()
    )

    last_date = first_date + timedelta(days=days)

    start = datetime.combine(
        first_date,
        time.min,
        tzinfo=LIMA,
    ).astimezone(UTC)

    end = datetime.combine(
        last_date,
        time.min,
        tzinfo=LIMA,
    ).astimezone(UTC)

    query = (
        select(Appointment, Container, Facility, Port)
        .join(
            Container,
            Appointment.container_id == Container.id,
        )
        .join(
            Facility,
            Appointment.facility_id == Facility.id,
        )
        .join(
            Port,
            Facility.port_id == Port.id,
        )
        .where(
            Appointment.window_start < end,
            Appointment.window_end > start,
        )
        .order_by(Appointment.window_start)
    )

    items = []

    for appointment, container, facility, port in db.execute(query):
        display_status = appointment.status

        if (
            appointment.status == "confirmed"
            and appointment.window_end < now
        ):
            display_status = "elapsed"

        items.append({
            "id": appointment.id,
            "container_id": container.id,
            "container_number": container.number,
            "port": port.name,
            "port_code": port.code,
            "terminal": facility.name,
            "appointment_type": appointment.appointment_type,
            "window_start": appointment.window_start,
            "window_end": appointment.window_end,
            "status": appointment.status,
            "display_status": display_status,
            "reference": appointment.external_reference,
        })

    return {
        "simulation": True,
        "generated_at": now,
        "start_date": first_date,
        "end_date": last_date,
        "total": len(items),
        "items": items,
    }
