from datetime import datetime, timedelta, UTC
from decimal import Decimal

from sqlalchemy import func, select

from app.database import SessionLocal
from app.models import (
    Port,
    Facility,
    ShippingLine,
    Shipment,
    Container,
    TariffRule,
    Appointment,
    OperationalEvent,
)


PORTS = [
    ("CALLAO", "Callao", ["DP World", "APM Terminals"]),
    ("CHANCAY", "Chancay", ["COSCO Chancay"]),
    ("PAITA", "Paita", ["Terminales Portuarios Euroandinos"]),
    ("MATARANI", "Matarani", ["TISUR"]),
]

STATES = [
    "prearrival",
    "discharged",
    "discharged",
    "released",
    "released",
    "released",
    "appointment_confirmed",
    "appointment_confirmed",
    "picked_up",
    "delivered",
    "delivered",
    "empty_returned",
]


def container_number(sequence: int) -> str:
    letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    values = [
        value for value in range(10, 39)
        if value % 11 != 0
    ]

    mapping = dict(zip(letters, values))

    code = f"PFLU{sequence:06d}"

    total = sum(
        (int(char) if char.isdigit() else mapping[char]) * (2 ** index)
        for index, char in enumerate(code)
    )

    return f"{code}{(total % 11) % 10}"


def seed():
    now = datetime.now(UTC).replace(second=0, microsecond=0)

    with SessionLocal.begin() as db:
        if db.scalar(select(func.count()).select_from(Port)):
            print("Seed skipped: existing data detected.")
            return

        shipping_lines = []

        for code, name in [
            ("PDL", "Pacific Demo Lines"),
            ("ODC", "Ocean Demo Cargo"),
            ("ASL", "Andean Simulation Logistics"),
        ]:
            line = ShippingLine(code=code, name=name)
            db.add(line)
            shipping_lines.append(line)

        db.flush()

        sequence = 0

        for port_index, (code, name, terminals) in enumerate(PORTS):
            port = Port(code=code, name=name, country="PE")
            db.add(port)
            db.flush()

            facilities = []

            for terminal_index, terminal_name in enumerate(terminals):
                facility = Facility(
                    port_id=port.id,
                    code=f"{code}-T{terminal_index + 1}",
                    name=terminal_name,
                    facility_type="terminal",
                )

                db.add(facility)
                facilities.append(facility)

            depot = Facility(
                port_id=port.id,
                code=f"{code}-E1",
                name=f"{name} Empty Depot DEMO",
                facility_type="empty_depot",
            )

            storage = Facility(
                port_id=port.id,
                code=f"{code}-S1",
                name=f"{name} Temporary Storage DEMO",
                facility_type="temporary_storage",
            )

            db.add_all([depot, storage])
            db.flush()

            for index, state in enumerate(STATES):
                sequence += 1

                terminal = facilities[index % len(facilities)]
                line = shipping_lines[index % len(shipping_lines)]

                discharged_at = None
                picked_up_at = None
                delivered_at = None
                empty_returned_at = None

                if state != "prearrival":
                    discharged_at = now - timedelta(
                        days=2 + ((index + port_index) % 8),
                        hours=index,
                    )

                if state in {
                    "picked_up",
                    "delivered",
                    "empty_returned",
                }:
                    picked_up_at = discharged_at + timedelta(days=1)

                if state in {"delivered", "empty_returned"}:
                    delivered_at = picked_up_at + timedelta(hours=6)

                if state == "empty_returned":
                    empty_returned_at = delivered_at + timedelta(hours=18)

                shipment = Shipment(
                    shipping_line_id=line.id,
                    terminal_id=terminal.id,
                    bill_of_lading=f"DEMO-BL-{sequence:06d}",
                    vessel_name=f"DEMO Vessel {port_index + 1}",
                    voyage=f"DEMO-{port_index + 1:03d}",
                    estimated_arrival=(
                        discharged_at - timedelta(hours=8)
                        if discharged_at
                        else now + timedelta(days=1)
                    ),
                )

                db.add(shipment)
                db.flush()

                cleared = state not in {"prearrival", "discharged"}

                container = Container(
                    shipment_id=shipment.id,
                    number=container_number(sequence),
                    iso_type="22G1" if index % 2 == 0 else "42G1",
                    customs_declaration=f"DEMO-DAM-{sequence:06d}",
                    status=state,
                    customs_release=cleared if state != "prearrival" else None,
                    customs_blocked=(
                        None if state == "prearrival" else index == 1
                    ),
                    commercial_release=cleared if state != "prearrival" else None,
                    physically_available=(
                        state != "prearrival"
                        if state != "prearrival"
                        else None
                    ),
                    facility_requirements_met=(
                        cleared if state != "prearrival" else None
                    ),
                    discharged_at=discharged_at,
                    picked_up_at=picked_up_at,
                    delivered_at=delivered_at,
                    empty_returned_at=empty_returned_at,
                    return_facility_id=depot.id,
                )

                db.add(container)
                db.flush()

                db.add_all([
                    TariffRule(
                        container_id=container.id,
                        charge_type="storage",
                        free_days=3 + index % 2,
                        currency="USD",
                        start_event="discharged",
                        end_event="picked_up",
                        tiers=[
                            {"up_to": 3, "daily_rate": "45.00"},
                            {"up_to": None, "daily_rate": "65.00"},
                        ],
                    ),
                    TariffRule(
                        container_id=container.id,
                        charge_type="combined_dd",
                        free_days=5 + index % 3,
                        currency="USD",
                        start_event="discharged",
                        end_event="empty_returned",
                        tiers=[
                            {"up_to": 3, "daily_rate": "80.00"},
                            {"up_to": None, "daily_rate": "125.00"},
                        ],
                    ),
                ])

                for event_type, timestamp in [
                    ("discharged", discharged_at),
                    ("gate_out", picked_up_at),
                    ("delivered", delivered_at),
                    ("empty_returned", empty_returned_at),
                ]:
                    if timestamp:
                        db.add(OperationalEvent(
                            container_id=container.id,
                            event_type=event_type,
                            occurred_at=timestamp,
                            source="demo",
                            payload={"simulated": True},
                        ))

                if state == "appointment_confirmed":
                    start = now + timedelta(hours=12 + index)

                    db.add(Appointment(
                        container_id=container.id,
                        facility_id=terminal.id,
                        appointment_type="pickup",
                        window_start=start,
                        window_end=start + timedelta(hours=1),
                        status="confirmed",
                        external_reference=f"DEMO-APT-{sequence}",
                    ))

        print(f"Created {sequence} synthetic container cycles.")


if __name__ == "__main__":
    seed()
