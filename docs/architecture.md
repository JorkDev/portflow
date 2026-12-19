# PortFlow — System Architecture

## 1. System Overview

PortFlow implements a modular full-stack architecture that
separates the presentation layer, business logic, mathematical
optimization and data persistence.

```mermaid
flowchart TB
    USER["Operator / Analyst"]

    subgraph FRONTEND["Presentation Layer"]
        UI["Next.js + React"]
        DASH["Control Tower"]
        CONT["Container Management"]
        AGENDA["Appointment Calendar"]
        PLAN["Optimization Interface"]
        COST["Cost Analysis"]

        UI --- DASH
        UI --- CONT
        UI --- AGENDA
        UI --- PLAN
        UI --- COST
    end

    subgraph BACKEND["Application Layer"]
        API["FastAPI REST API"]
        OPS["Operational Services"]
        RISK["Risk Engine"]
        FIN["Cost Projection"]
        OPT["Minimum Cost Flow"]
        APP["Appointment Service"]

        API --> OPS
        API --> RISK
        API --> FIN
        API --> OPT
        API --> APP

        OPT --> FIN
        OPT --> APP
    end

    subgraph DATA["Persistence Layer"]
        ORM["SQLAlchemy"]
        DB[("PostgreSQL 17")]
        MIG["Alembic Migrations"]

        ORM --> DB
        MIG --> DB
    end

    USER --> UI
    UI -->|"REST API"| API
    OPS --> ORM
    RISK --> ORM
    FIN --> ORM
    APP --> ORM
```

## 2. Logical Data Model

The following diagram represents the main domain entities
and their conceptual relationships.

```mermaid
erDiagram
    PORTS ||--o{ FACILITIES : contains
    FACILITIES ||--o{ SHIPMENTS : handles
    SHIPPING_LINES ||--o{ SHIPMENTS : transports
    SHIPMENTS ||--o{ CONTAINERS : includes
    CONTAINERS ||--o{ APPOINTMENTS : schedules
    FACILITIES ||--o{ APPOINTMENTS : hosts
    CONTAINERS ||--o{ OPERATIONAL_EVENTS : records
    CONTAINERS }o..o{ TARIFF_RULES : applies
```

Tariff applicability is represented as a logical relationship.
Refer to the SQLAlchemy models and Alembic migrations for
physical database constraints.

## 3. Optimization Workflow

The optimization engine evaluates eligible containers,
operational restrictions and available appointment windows.

```mermaid
flowchart TD
    START(["Generate optimization plan"])
    LOAD["Load containers and appointments"]
    VALIDATE["Evaluate operational restrictions"]
    ELIGIBLE{"Container eligible?"}
    BLOCKED["Exclude blocked container"]
    SLOTS["Identify available appointment slots"]
    BASE["Calculate baseline projected costs"]
    GRAPH["Build minimum cost flow graph"]
    SOLVE["Execute optimization"]
    CHECK{"Positive estimated savings?"}
    SKIP["Leave candidate unassigned"]
    RESULT["Generate recommendations"]
    REVIEW["Operator reviews proposed appointments"]

    START --> LOAD
    LOAD --> VALIDATE
    VALIDATE --> ELIGIBLE
    ELIGIBLE -->|No| BLOCKED
    ELIGIBLE -->|Yes| SLOTS
    SLOTS --> BASE
    BASE --> GRAPH
    GRAPH --> SOLVE
    SOLVE --> CHECK
    CHECK -->|No| SKIP
    CHECK -->|Yes| RESULT
    RESULT --> REVIEW
```

### Mathematical Objective

Minimize the total projected cost of assigning containers
to available appointment windows.

For each eligible container i and feasible appointment slot j:

- x(i,j): binary assignment decision.
- c(i,j): projected operational cost.
- b(i): baseline projected cost without intervention.

The objective is to minimize assigned costs plus the
baseline costs of unassigned containers.

Operational constraints include eligibility, facility
compatibility, available capacity and existing confirmed
appointments.

Estimated savings equal baseline projected cost minus
optimized projected cost.

## 4. Appointment Confirmation

Plan generation is non-mutating. Appointment confirmation
requires explicit user action and enabled demo permissions.

```mermaid
sequenceDiagram
    actor Operator
    participant UI as Next.js
    participant API as FastAPI
    participant OPT as Optimization Engine
    participant DB as PostgreSQL

    Operator->>UI: Generate plan
    UI->>API: POST /plans/optimize
    API->>DB: Read operational information
    DB-->>API: Containers and appointments
    API->>OPT: Evaluate planning scenario
    OPT-->>API: Recommendations and savings
    API-->>UI: Optimization result
    UI-->>Operator: Present recommendations

    Operator->>UI: Confirm selected appointments
    UI->>API: POST /plans/apply

    alt Demo writes disabled
        API-->>UI: Reject modification
    else Demo writes enabled
        API->>DB: Validate and lock records
        API->>DB: Recheck eligibility and capacity
        API->>DB: Save appointments and events
        DB-->>API: Transaction committed
        API-->>UI: Confirmation result
        UI-->>Operator: Updated operational state
    end
```

## 5. Proposed Production Architecture

Production services are designed to operate within isolated
Docker networks.

```mermaid
flowchart TB
    INTERNET(("Internet"))
    PROXY["HTTPS Reverse Proxy"]

    subgraph DOCKER["PortFlow Production Stack"]

        subgraph APP_NETWORK["Application Network"]
            NEXT["Next.js Server"]
            API["FastAPI Server"]
        end

        subgraph DATA_NETWORK["Private Data Network"]
            DB[("PostgreSQL 17")]
            MIG["Alembic Migration Job"]
        end

        VOLUME[("Persistent Database Volume")]

        NEXT -->|"Internal HTTP"| API
        API -->|"Private DB connection"| DB
        MIG --> DB
        DB --> VOLUME
    end

    INTERNET -->|"HTTPS"| PROXY
    PROXY --> NEXT
```

### Deployment Principles

- Only the frontend is publicly exposed.
- Backend and database services remain private.
- Database credentials are supplied through environment variables.
- Database data is persisted in a dedicated Docker volume.
- Public demo write operations remain disabled.
- Production and development use independent Compose project names.

## 6. Architectural Decisions

| Decision | Rationale |
|---|---|
| Next.js frontend | Modular interfaces and same-origin API proxy |
| FastAPI backend | Typed API and separation of business logic |
| PostgreSQL | Relational integrity and transactional consistency |
| SQLAlchemy | Explicit domain models and database abstraction |
| Alembic | Versioned database schema management |
| Minimum Cost Flow | Constraint-based appointment optimization |
| Docker Compose | Reproducible service orchestration |
| Read-only public demo | Protects demonstration data from modification |

## 7. Current Scope

The current system is a portfolio-grade MVP using synthetic
operational data and simulated tariff rules.

External integrations, authentication, multi-tenancy,
predictive machine learning and fleet routing are future
architectural extensions.

The production deployment diagram represents the proposed
topology, not an independently verified live deployment.
