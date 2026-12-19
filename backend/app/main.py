from collections import Counter, defaultdict
from datetime import datetime, UTC

from fastapi import Depends, FastAPI, HTTPException, Query
from sqlalchemy import select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    Appointment,
    Container,
    Facility,
    OperationalEvent,
    Port,
    Shipment,
    ShippingLine,
    TariffRule,
)
from app.risk import evaluate_risk


app = FastAPI(
    title="PortFlow API",
    description="Port appointment orchestration and demurrage prevention",
    version="0.1.0",
)


RISK_ORDER = {
    "critical": 0,
    "high": 1,
    "watch": 2,
    "unknown": 3,
    "low": 4,
    "prearrival": 5,
    "closed": 6,
}


@app.get("/api/v1/health", tags=["System"])
def health():
    return {
        "service": "portflow",
        "status": "healthy",
        "version": "0.1.0",
    }


@app.get("/api/v1/health/database", tags=["System"])
def database_health(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        raise HTTPException(503, "Database unavailable")

    return {
        "database": "postgresql",
        "status": "healthy",
    }


def load_containers(db: Session):
    now = datetime.now(UTC)

    query = (
        select(Container, Shipment, Facility, Port, ShippingLine)
        .join(Shipment, Container.shipment_id == Shipment.id)
        .join(Facility, Shipment.terminal_id == Facility.id)
        .join(Port, Facility.port_id == Port.id)
        .join(ShippingLine, Shipment.shipping_line_id == ShippingLine.id)
    )

    tariffs = defaultdict(list)

    for rule in db.scalars(select(TariffRule)):
        tariffs[rule.container_id].append(rule)

    appointments = {}

    appointment_query = (
        select(Appointment)
        .where(
            Appointment.status == "confirmed",
            Appointment.appointment_type == "pickup",
            Appointment.window_start >= now,
        )
        .order_by(Appointment.window_start)
    )

    for appointment in db.scalars(appointment_query):
        appointments.setdefault(
            appointment.container_id,
            appointment,
        )

    result = []

    for container, shipment, facility, port, shipping_line in db.execute(query):
        risk = evaluate_risk(
            container,
            tariffs[container.id],
            now,
            appointments.get(container.id),
        )

        appointment = appointments.get(container.id)

        result.append({
            "id": container.id,
            "number": container.number,
            "iso_type": container.iso_type,
            "status": container.status,
            "port": port.name,
            "port_code": port.code,
            "terminal": facility.name,
            "shipping_line": shipping_line.name,
            "bill_of_lading": shipment.bill_of_lading,
            "vessel_name": shipment.vessel_name,
            "discharged_at": container.discharged_at,
            "appointment_at": (
                appointment.window_start if appointment else None
            ),
            **risk,
        })

    result.sort(key=lambda item: (
        RISK_ORDER.get(item["risk_level"], 99),
        item["remaining_hours"]
        if item["remaining_hours"] is not None else float("inf"),
    ))

    return result


@app.get("/api/v1/ports", tags=["Catalogs"])
def list_ports(db: Session = Depends(get_db)):
    return [
        {
            "id": port.id,
            "code": port.code,
            "name": port.name,
        }
        for port in db.scalars(select(Port).order_by(Port.name))
    ]


@app.get("/api/v1/containers", tags=["Operations"])
def list_containers(
    search: str | None = Query(None, max_length=100),
    port_code: str | None = None,
    risk_level: str | None = None,
    limit: int = Query(100, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    rows = load_containers(db)

    if search:
        value = search.lower()

        rows = [
            row for row in rows
            if value in row["number"].lower()
            or value in row["bill_of_lading"].lower()
        ]

    if port_code:
        rows = [
            row for row in rows
            if row["port_code"] == port_code
        ]

    if risk_level:
        rows = [
            row for row in rows
            if row["risk_level"] == risk_level
        ]

    return {
        "total": len(rows),
        "items": rows[offset:offset + limit],
    }


@app.get("/api/v1/containers/{container_id}", tags=["Operations"])
def container_detail(
    container_id: int,
    db: Session = Depends(get_db),
):
    container = next(
        (
            row for row in load_containers(db)
            if row["id"] == container_id
        ),
        None,
    )

    if container is None:
        raise HTTPException(404, "Container not found")

    events = db.scalars(
        select(OperationalEvent)
        .where(OperationalEvent.container_id == container_id)
        .order_by(OperationalEvent.occurred_at)
    )

    return {
        **container,
        "events": [
            {
                "id": event.id,
                "event_type": event.event_type,
                "occurred_at": event.occurred_at,
                "source": event.source,
                "payload": event.payload,
            }
            for event in events
        ],
    }


@app.get("/api/v1/dashboard", tags=["Analytics"])
def dashboard(db: Session = Depends(get_db)):
    rows = load_containers(db)

    active = [
        row for row in rows
        if row["risk_level"] not in {"closed", "prearrival"}
    ]

    risk_counts = Counter(row["risk_level"] for row in rows)

    by_port = defaultdict(lambda: {
        "total": 0,
        "critical": 0,
        "current_cost_usd": 0.0,
        "projected_cost_usd": 0.0,
    })

    for row in rows:
        port = by_port[row["port"]]

        port["total"] += 1

        if row["risk_level"] == "critical":
            port["critical"] += 1

        if row["risk_level"] not in {"closed", "prearrival"}:
            port["current_cost_usd"] += row["current_cost_usd"]
            port["projected_cost_usd"] += row["projected_cost_usd"]

    return {
        "simulation": True,
        "generated_at": datetime.now(UTC),
        "total_containers": len(rows),
        "active_containers": len(active),
        "critical_containers": risk_counts["critical"],
        "high_risk_containers": risk_counts["high"],
        "eligible_containers": sum(
            row["eligibility"]["eligible"] for row in active
        ),
        "current_exposure_usd": round(sum(
            row["current_cost_usd"] for row in active
        ), 2),
        "projected_exposure_usd": round(sum(
            row["projected_cost_usd"] for row in active
        ), 2),
        "risk_distribution": dict(risk_counts),
        "ports": [
            {"name": name, **values}
            for name, values in by_port.items()
        ],
        "priority_containers": [
            row for row in rows
            if row["risk_level"] in {"critical", "high"}
        ][:10],
    }


from app.planning_routes import router as planning_router

app.include_router(planning_router)


from app.agenda_routes import router as agenda_router

app.include_router(agenda_router)
