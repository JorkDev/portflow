# PortFlow — Port Logistics Control Tower

[English](README.md) | [Español](README.es.md)

PortFlow is a logistics intelligence and operational planning platform designed to monitor container movements, anticipate demurrage and detention costs, and optimize pickup appointments within the Peruvian port ecosystem.

Developed as an independent engineering project by Jorkaef Jarez — DevJork.

## Overview

Container logistics operations involve multiple organizations, operational restrictions, deadlines, appointment availability and financial risks.

PortFlow addresses these challenges through a centralized control tower that combines operational monitoring, financial projections and mathematical optimization.

The platform currently models operations across four Peruvian ports:

- Callao
- Chancay
- Paita
- Matarani

<!-- SCREENSHOTS START -->
## Application Screenshots

### Control Tower

![Control Tower](docs/screenshots/dashboard-light.png)

### Optimization Engine

![Optimization Engine](docs/screenshots/optimization.png)

### Appointment Calendar

![Appointment Calendar](docs/screenshots/appointments.png)

### Dark Mode

![Dark Mode](docs/screenshots/dashboard-dark.png)

<!-- SCREENSHOTS END -->

## Core Features

| Module | Description |
|---|---|
| Control Tower | Centralized operational and financial indicators |
| Container Management | Container tracking, status, deadlines and operational history |
| Appointment Calendar | Visibility into scheduled pickup appointments |
| Risk Management | Automated classification of operational exposure |
| Cost Analysis | Estimated current and projected logistics charges |
| Optimization Engine | Cost-efficient allocation of pickup appointments |
| CSV Export | Export of operational information |
| Theme System | Light and dark interfaces |
| Demo Protection | Backend-controlled write permissions |

## Business Problem

Delayed container pickups can generate additional logistics costs, including:

- Demurrage
- Detention
- Temporary storage
- Operational delays
- Missed appointment opportunities

Traditional operational workflows often rely on fragmented information and manual prioritization.

PortFlow provides a unified environment for identifying high-risk containers and evaluating alternative operational decisions.

## Optimization Engine

The optimization engine models container pickup planning as a Minimum Cost Flow problem.

Its objective is to minimize projected operational costs while respecting the modeled assignment constraints.

### Constraints

- Container eligibility
- Terminal assignment
- Appointment availability
- Facility capacity
- Existing confirmed appointments
- Operational restrictions
- Planning horizon
- Positive estimated financial benefit

The engine produces recommendations without automatically modifying operational records.

Recommendations can be reviewed individually before confirmation when demo write permissions are enabled.

### Example Results

The following results were obtained from a simulated dataset using a 72-hour planning horizon.

| Indicator | Result |
|---|---:|
| Eligible containers | 12 |
| Available appointment slots | 40 |
| Recommended appointments | 12 |
| Unassigned candidates | 0 |
| Baseline projected cost | USD 11,395 |
| Optimized projected cost | USD 7,570 |
| Estimated savings | USD 3,825 |
| Estimated cost reduction | 33.57% |

These values are generated from synthetic demonstration data. They do not represent actual financial savings or verified commercial tariffs.

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Backend | Python, FastAPI |
| Database | PostgreSQL 17 |
| ORM | SQLAlchemy |
| Database migrations | Alembic |
| Optimization | Minimum Cost Flow |
| Interface | Custom CSS design system |
| Infrastructure | Docker, Docker Compose |
| Development | Coder |
| Version control | Git, GitHub |
| Backend testing | Pytest |
| Frontend validation | TypeScript |

## System Architecture

PortFlow follows a modular architecture.

    Browser
       |
       v
    Next.js Frontend
       |
       | HTTP / REST API
       v
    FastAPI Backend
       |
       +-- Operational Services
       |
       +-- Risk Calculation
       |
       +-- Cost Projection
       |
       +-- Optimization Engine
       |
       v
    PostgreSQL

The frontend communicates with the backend through a same-origin API proxy.

Business rules, financial calculations, optimization and database transactions are executed on the backend.

## Project Structure

    portflow/
    ├── backend/
    │   ├── app/
    │   │   ├── agenda_routes.py
    │   │   ├── config.py
    │   │   ├── database.py
    │   │   ├── main.py
    │   │   ├── models.py
    │   │   ├── optimizer.py
    │   │   ├── planner.py
    │   │   ├── planning_routes.py
    │   │   ├── reset_demo.py
    │   │   ├── risk.py
    │   │   └── seed.py
    │   ├── migrations/
    │   ├── tests/
    │   ├── alembic.ini
    │   └── requirements.txt
    ├── frontend/
    │   ├── public/
    │   ├── src/
    │   │   ├── app/
    │   │   └── lib/
    │   ├── next.config.ts
    │   └── package.json
    ├── compose.yaml
    ├── dev.sh
    ├── .env.example
    ├── README.md
    └── README.es.md

## Data Model

| Entity | Responsibility |
|---|---|
| ports | Geographic port locations |
| facilities | Terminals, storage facilities and depots |
| shipping_lines | Maritime shipping companies |
| shipments | Shipment information |
| containers | Container operational lifecycle |
| tariff_rules | Simulated financial charging rules |
| appointments | Operational appointment scheduling |
| operational_events | Container operational history |

Database schema changes are managed through Alembic migrations.

## REST API

Base path: /api/v1

| Method | Endpoint | Description |
|---|---|---|
| GET | /health | Application health |
| GET | /health/database | Database connectivity |
| GET | /dashboard | Operational indicators |
| GET | /ports | Available ports |
| GET | /containers | Container listing and filters |
| GET | /containers/{id} | Container details |
| GET | /appointments | Appointment calendar |
| POST | /plans/optimize | Generate optimization recommendations |
| POST | /plans/apply | Confirm selected recommendations |

Interactive API documentation is available through FastAPI at /docs on the backend service.

### Generate an Optimization Plan

    curl -fsS -X POST \
      http://127.0.0.1:8010/api/v1/plans/optimize \
      -H "Content-Type: application/json" \
      -d '{"horizon_hours":72}'

Generating an optimization plan does not modify appointment records.

## Development Setup

### Requirements

- Node.js
- npm
- Python
- Docker
- Docker Compose
- Git

The project has been developed using Node.js 26, Python 3.14 and PostgreSQL 17.

### Clone the Repository

    git clone https://github.com/JorkDev/portflow.git
    cd portflow

### Configure Environment

    cp .env.example .env

Review the environment configuration before starting the application.

Configure a unique COMPOSE_PROJECT_NAME and secure database credentials.

Never commit the .env file.

### Install Backend Dependencies

    python3 -m venv backend/.venv
    backend/.venv/bin/python -m pip install \
      -r backend/requirements.txt

### Install Frontend Dependencies

    cd frontend
    npm ci
    cd ..

### Start Development Services

    chmod +x dev.sh
    ./dev.sh start

### Initialize Demonstration Data

    cd backend
    .venv/bin/python -m app.seed
    cd ..

### Development Services

| Service | Port |
|---|---:|
| Frontend | 3010 |
| Backend | 8010 |
| PostgreSQL | 5432 |

When running inside Coder, access the frontend through the workspace's forwarded port.

The PostgreSQL service must remain private.

### Stop Development Services

    ./dev.sh stop

## Testing

Run the project validation suite:

    ./dev.sh test

Backend tests cover risk calculations, optimization behavior and demonstration write permissions.

Frontend validation includes TypeScript type checking.

## Deployment Architecture

The intended production architecture consists of:

- HTTPS reverse proxy
- Next.js application server
- FastAPI application server
- PostgreSQL database
- Persistent database storage
- Isolated Docker networks
- Database migration process
- Application health checks

Only the frontend should be exposed through the public reverse proxy.

The API and PostgreSQL services should not publish public ports.

## Security and Demonstration Mode

Public demonstrations must run with:

    PORTFLOW_ALLOW_DEMO_WRITES=false

This setting prevents visitors from confirming or modifying demonstration appointments through the planning API.

Additional production requirements include:

- HTTPS encryption
- Private database connectivity
- Secure environment configuration
- Request rate limiting
- Database backups
- Restricted administrative access
- Dependency updates
- Operational monitoring

The current MVP does not implement production-grade user authentication, multi-tenancy or role-based access control.

## Known Limitations

PortFlow is an independent engineering demonstration.

The current implementation:

- Uses synthetic operational information.
- Uses simulated tariff rules.
- Does not connect directly to external maritime systems.
- Does not reserve real terminal appointments.
- Does not integrate with SUNAT.
- Does not model vehicle routing, truck fleets or driver availability.
- Does not currently implement machine learning predictions.

Estimated savings should not be interpreted as guaranteed financial outcomes.

## Roadmap

- External system integrations
- Automated operational event ingestion
- Historical analytics
- Predictive risk modeling
- Advanced tariff configuration
- Role-based access control
- Multi-company support
- Audit trails and notifications
- Fleet and transport constraints
- Advanced scenario simulation

## Author

Jorkaef Jarez  
Systems Analyst & Software Developer

DevJork  
https://www.devjork.com

GitHub: https://github.com/JorkDev

## Disclaimer

PortFlow is an independent portfolio project and is not affiliated with any port authority, maritime terminal, shipping company or government institution.

All demonstration data and financial projections are simulated.

Copyright © 2026 Jorkaef Jarez.

## Architecture Documentation

- [System architecture and technical diagrams](docs/architecture.md)
