from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    JSON,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Port(Base):
    __tablename__ = "ports"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(10), unique=True)
    name: Mapped[str] = mapped_column(String(100))
    country: Mapped[str] = mapped_column(String(2), default="PE")


class Facility(Base):
    __tablename__ = "facilities"

    id: Mapped[int] = mapped_column(primary_key=True)

    port_id: Mapped[int] = mapped_column(
        ForeignKey("ports.id"), index=True
    )

    code: Mapped[str] = mapped_column(String(30), unique=True)
    name: Mapped[str] = mapped_column(String(150))
    facility_type: Mapped[str] = mapped_column(String(30))
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class ShippingLine(Base):
    __tablename__ = "shipping_lines"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(15), unique=True)
    name: Mapped[str] = mapped_column(String(150))


class Shipment(Base):
    __tablename__ = "shipments"

    id: Mapped[int] = mapped_column(primary_key=True)

    shipping_line_id: Mapped[int] = mapped_column(
        ForeignKey("shipping_lines.id"), index=True
    )

    terminal_id: Mapped[int] = mapped_column(
        ForeignKey("facilities.id"), index=True
    )

    bill_of_lading: Mapped[str] = mapped_column(
        String(50), index=True
    )

    vessel_name: Mapped[str] = mapped_column(String(100))
    voyage: Mapped[str] = mapped_column(String(30))

    estimated_arrival: Mapped[datetime] = mapped_column(
        DateTime(timezone=True)
    )


class Container(Base):
    __tablename__ = "containers"

    __table_args__ = (
        UniqueConstraint("shipment_id", "number"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)

    shipment_id: Mapped[int] = mapped_column(
        ForeignKey("shipments.id"), index=True
    )

    number: Mapped[str] = mapped_column(String(11), index=True)
    iso_type: Mapped[str] = mapped_column(String(4), default="22G1")
    customs_declaration: Mapped[str | None] = mapped_column(String(50))

    status: Mapped[str] = mapped_column(
        String(30), default="prearrival", index=True
    )

    customs_release: Mapped[bool | None] = mapped_column(Boolean)
    customs_blocked: Mapped[bool | None] = mapped_column(Boolean)
    commercial_release: Mapped[bool | None] = mapped_column(Boolean)
    physically_available: Mapped[bool | None] = mapped_column(Boolean)
    facility_requirements_met: Mapped[bool | None] = mapped_column(Boolean)

    discharged_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True)
    )

    picked_up_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True)
    )

    delivered_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True)
    )

    empty_returned_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True)
    )

    return_facility_id: Mapped[int | None] = mapped_column(
        ForeignKey("facilities.id")
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class TariffRule(Base):
    __tablename__ = "tariff_rules"

    __table_args__ = (
        CheckConstraint("free_days >= 0"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)

    container_id: Mapped[int] = mapped_column(
        ForeignKey("containers.id"), index=True
    )

    charge_type: Mapped[str] = mapped_column(String(30))
    free_days: Mapped[int] = mapped_column(Integer)
    currency: Mapped[str] = mapped_column(String(3), default="USD")
    start_event: Mapped[str] = mapped_column(String(40))
    end_event: Mapped[str] = mapped_column(String(40))

    tiers: Mapped[list] = mapped_column(JSON)
    version: Mapped[int] = mapped_column(Integer, default=1)


class Appointment(Base):
    __tablename__ = "appointments"

    __table_args__ = (
        CheckConstraint("window_end > window_start"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)

    container_id: Mapped[int] = mapped_column(
        ForeignKey("containers.id"), index=True
    )

    facility_id: Mapped[int] = mapped_column(
        ForeignKey("facilities.id"), index=True
    )

    appointment_type: Mapped[str] = mapped_column(
        String(30), default="pickup"
    )

    window_start: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), index=True
    )

    window_end: Mapped[datetime] = mapped_column(
        DateTime(timezone=True)
    )

    status: Mapped[str] = mapped_column(
        String(30), default="proposed"
    )

    external_reference: Mapped[str | None] = mapped_column(String(100))
    vehicle_plate: Mapped[str | None] = mapped_column(String(10))


class OperationalEvent(Base):
    __tablename__ = "operational_events"

    id: Mapped[int] = mapped_column(primary_key=True)

    container_id: Mapped[int] = mapped_column(
        ForeignKey("containers.id"), index=True
    )

    event_type: Mapped[str] = mapped_column(String(50))

    occurred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True)
    )

    received_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    source: Mapped[str] = mapped_column(String(50), default="demo")
    payload: Mapped[dict] = mapped_column(JSON, default=dict)
