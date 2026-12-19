import argparse

from datetime import datetime, UTC

from sqlalchemy import select, text

from app.database import SessionLocal

from app.models import (
    Appointment,
    Container,
    OperationalEvent,
    Shipment,
)


def reset_demo(confirm: bool):
    now = datetime.now(UTC).replace(
        second=0,
        microsecond=0,
    )

    with SessionLocal.begin() as db:
        database_name = db.execute(
            text("SELECT current_database()")
        ).scalar_one()

        if database_name != "portflow":
            raise RuntimeError(
                "Unexpected database. Reset aborted."
            )

        shipments = list(db.scalars(
            select(Shipment).order_by(Shipment.id)
        ))

        containers = list(db.scalars(
            select(Container)
            .order_by(Container.id)
            .with_for_update()
        ))

        appointments = list(db.scalars(
            select(Appointment).order_by(Appointment.id)
        ))

        events = list(db.scalars(
            select(OperationalEvent).order_by(
                OperationalEvent.id
            )
        ))

        if not shipments or not containers:
            raise RuntimeError("Demo dataset not found.")

        if any(
            not shipment.bill_of_lading.startswith("DEMO-BL-")
            for shipment in shipments
        ):
            raise RuntimeError(
                "Non-demo shipments detected. Reset aborted."
            )

        if any(
            not container.number.startswith("PFLU")
            for container in containers
        ):
            raise RuntimeError(
                "Non-demo containers detected. Reset aborted."
            )

        if any(
            not appointment.external_reference
            or not appointment.external_reference.startswith("DEMO-")
            for appointment in appointments
        ):
            raise RuntimeError(
                "Non-demo appointments detected. Reset aborted."
            )

        if any(
            event.source != "demo"
            or not event.payload.get("simulated")
            for event in events
        ):
            raise RuntimeError(
                "Non-demo events detected. Reset aborted."
            )

        confirmations = {
            event.payload.get("reference"): event
            for event in events
            if event.event_type == "appointment_confirmed_simulated"
        }

        generated_appointments = [
            appointment
            for appointment in appointments
            if appointment.external_reference in confirmations
        ]

        original_appointments = [
            appointment
            for appointment in appointments
            if appointment.external_reference not in confirmations
        ]

        if len(generated_appointments) != len(confirmations):
            raise RuntimeError(
                "Appointment/event mismatch. Reset aborted."
            )

        print(f"Database: {database_name}")
        print(f"Containers preserved: {len(containers)}")
        print(f"Original appointments preserved: {len(original_appointments)}")
        print(f"Generated appointments to reset: {len(generated_appointments)}")

        if not confirm:
            print("Preview only. Use --confirm to apply.")
            return

        container_map = {
            container.id: container
            for container in containers
        }

        for appointment in generated_appointments:
            event = confirmations[
                appointment.external_reference
            ]

            if event.container_id != appointment.container_id:
                raise RuntimeError(
                    "Event ownership mismatch. Reset aborted."
                )

            container = container_map[appointment.container_id]

            if container.status != "appointment_confirmed":
                raise RuntimeError(
                    f"Unexpected status for {container.number}"
                )

            previous_status = event.payload.get(
                "previous_status",
                "released",
            )

            if previous_status not in {
                "released",
                "discharged",
            }:
                raise RuntimeError(
                    f"Unexpected previous status: {previous_status}"
                )

            container.status = previous_status

            db.delete(appointment)
            db.delete(event)

        # Rebase all synthetic timestamps to the current date.

        anchor = max(
            container.created_at
            for container in containers
        )

        delta = now - anchor

        for shipment in shipments:
            shipment.estimated_arrival += delta

        timestamp_fields = [
            "created_at",
            "discharged_at",
            "picked_up_at",
            "delivered_at",
            "empty_returned_at",
        ]

        for container in containers:
            for field in timestamp_fields:
                value = getattr(container, field)

                if value is not None:
                    setattr(container, field, value + delta)

        for appointment in original_appointments:
            appointment.window_start += delta
            appointment.window_end += delta

        for event in events:
            if event.event_type == "appointment_confirmed_simulated":
                continue

            event.occurred_at += delta
            event.received_at += delta

    print("Demo scenario reset successfully.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--confirm",
        action="store_true",
    )

    args = parser.parse_args()

    reset_demo(args.confirm)
