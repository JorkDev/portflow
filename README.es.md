# PortFlow — Torre de Control Logístico Portuario

[English](README.md) | [Español](README.es.md)

PortFlow es una plataforma de inteligencia logística y planificación operativa diseñada para supervisar movimientos de contenedores, anticipar costos de sobrestadía y optimizar citas de retiro dentro del ecosistema portuario peruano.

Desarrollado como proyecto independiente de ingeniería por Jorkaef Jarez — DevJork.

## Descripción General

Las operaciones logísticas de contenedores involucran múltiples organizaciones, restricciones operativas, vencimientos, disponibilidad de citas y riesgos financieros.

PortFlow aborda estos desafíos mediante una torre de control centralizada que combina monitoreo operativo, proyecciones económicas y optimización matemática.

Actualmente contempla operaciones en cuatro puertos peruanos:

- Callao
- Chancay
- Paita
- Matarani

<!-- SCREENSHOTS START -->
## Capturas de pantalla

### Torre de control

![Torre de control](docs/screenshots/dashboard-light.png)

### Motor de optimización

![Motor de optimización](docs/screenshots/optimization.png)

### Agenda de citas

![Agenda de citas](docs/screenshots/appointments.png)

### Modo oscuro

![Modo oscuro](docs/screenshots/dashboard-dark.png)

<!-- SCREENSHOTS END -->

## Funcionalidades

| Módulo | Descripción |
|---|---|
| Torre de control | Indicadores operativos y financieros centralizados |
| Contenedores | Seguimiento, estados, vencimientos e historial |
| Agenda de citas | Visualización de citas de retiro programadas |
| Gestión de riesgos | Clasificación automática de exposición operativa |
| Análisis de costos | Estimación de cargos actuales y proyectados |
| Orquestador | Asignación optimizada de citas de retiro |
| Exportación CSV | Exportación de información operativa |
| Temas visuales | Interfaces clara y oscura |
| Protección de demo | Permisos de escritura controlados por el backend |

## Problema de Negocio

Los retrasos en el retiro de contenedores pueden generar costos logísticos adicionales:

- Sobrestadía
- Detención de contenedores
- Almacenamiento temporal
- Retrasos operativos
- Pérdida de oportunidades de retiro

Los procesos tradicionales suelen depender de información fragmentada y priorización manual.

PortFlow centraliza esta información para identificar contenedores en riesgo y evaluar alternativas de planificación.

## Motor de Optimización

El motor de optimización representa la planificación de retiros como un problema de flujo de costo mínimo (Minimum Cost Flow).

Su objetivo es minimizar los costos operativos proyectados respetando las restricciones representadas en el modelo.

### Restricciones

- Elegibilidad del contenedor
- Terminal correspondiente
- Disponibilidad de citas
- Capacidad de las instalaciones
- Citas previamente confirmadas
- Restricciones operativas
- Horizonte de planificación
- Beneficio económico estimado positivo

El motor genera recomendaciones sin modificar automáticamente los registros operativos.

Las recomendaciones pueden revisarse individualmente antes de confirmarse cuando los permisos de escritura están habilitados.

### Resultados de Ejemplo

Resultados obtenidos utilizando datos simulados y un horizonte de planificación de 72 horas.

| Indicador | Resultado |
|---|---:|
| Contenedores elegibles | 12 |
| Ventanas disponibles | 40 |
| Citas recomendadas | 12 |
| Candidatos sin asignación | 0 |
| Costo proyectado de referencia | USD 11,395 |
| Costo proyectado optimizado | USD 7,570 |
| Ahorro potencial | USD 3,825 |
| Reducción estimada | 33.57% |

Estos resultados corresponden a datos sintéticos y no representan ahorros financieros reales ni tarifas comerciales verificadas.

## Stack Tecnológico

| Capa | Tecnología |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Backend | Python, FastAPI |
| Base de datos | PostgreSQL 17 |
| ORM | SQLAlchemy |
| Migraciones | Alembic |
| Optimización | Minimum Cost Flow |
| Diseño | Sistema de diseño CSS personalizado |
| Infraestructura | Docker, Docker Compose |
| Desarrollo | Coder |
| Control de versiones | Git, GitHub |
| Pruebas backend | Pytest |
| Validación frontend | TypeScript |

## Arquitectura del Sistema

PortFlow utiliza una arquitectura modular.

    Navegador
       |
       v
    Frontend Next.js
       |
       | HTTP / REST API
       v
    Backend FastAPI
       |
       +-- Servicios operativos
       |
       +-- Cálculo de riesgos
       |
       +-- Proyección de costos
       |
       +-- Motor de optimización
       |
       v
    PostgreSQL

El frontend se comunica con el backend mediante un proxy de API bajo el mismo origen.

Las reglas de negocio, los cálculos financieros, la optimización y las transacciones se ejecutan en el backend.

## Estructura del Proyecto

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

## Modelo de Datos

| Entidad | Responsabilidad |
|---|---|
| ports | Ubicaciones portuarias |
| facilities | Terminales, almacenes y depósitos |
| shipping_lines | Líneas navieras |
| shipments | Información de embarques |
| containers | Ciclo operativo de contenedores |
| tariff_rules | Reglas tarifarias simuladas |
| appointments | Programación de citas |
| operational_events | Historial operativo |

Los cambios en el esquema de datos se gestionan mediante migraciones de Alembic.

## API REST

Ruta base: /api/v1

| Método | Endpoint | Descripción |
|---|---|---|
| GET | /health | Estado de la aplicación |
| GET | /health/database | Conectividad con la base de datos |
| GET | /dashboard | Indicadores operativos |
| GET | /ports | Puertos disponibles |
| GET | /containers | Listado y filtros de contenedores |
| GET | /containers/{id} | Detalle del contenedor |
| GET | /appointments | Agenda de citas |
| POST | /plans/optimize | Generar recomendaciones |
| POST | /plans/apply | Confirmar recomendaciones seleccionadas |

La documentación interactiva de FastAPI está disponible en /docs dentro del servicio backend.

### Generar un Plan de Optimización

    curl -fsS -X POST \
      http://127.0.0.1:8010/api/v1/plans/optimize \
      -H "Content-Type: application/json" \
      -d '{"horizon_hours":72}'

La generación de planes no modifica los registros de citas.

## Instalación y Desarrollo

### Requisitos

- Node.js
- npm
- Python
- Docker
- Docker Compose
- Git

El proyecto fue desarrollado utilizando Node.js 26, Python 3.14 y PostgreSQL 17.

### Clonar el Repositorio

    git clone https://github.com/JorkDev/portflow.git
    cd portflow

### Configurar el Entorno

    cp .env.example .env

Revisar las variables de entorno antes de iniciar.

Configurar un COMPOSE_PROJECT_NAME único y credenciales seguras para PostgreSQL.

Nunca incluir el archivo .env en Git.

### Instalar Dependencias del Backend

    python3 -m venv backend/.venv
    backend/.venv/bin/python -m pip install \
      -r backend/requirements.txt

### Instalar Dependencias del Frontend

    cd frontend
    npm ci
    cd ..

### Iniciar Servicios

    chmod +x dev.sh
    ./dev.sh start

### Inicializar Datos de Demostración

    cd backend
    .venv/bin/python -m app.seed
    cd ..

### Puertos de Desarrollo

| Servicio | Puerto |
|---|---:|
| Frontend | 3010 |
| Backend | 8010 |
| PostgreSQL | 5432 |

Dentro de Coder se debe acceder al frontend mediante el puerto expuesto por el workspace.

PostgreSQL debe permanecer privado.

### Detener Servicios

    ./dev.sh stop

## Pruebas

Ejecutar la suite de validación:

    ./dev.sh test

Las pruebas del backend cubren cálculos de riesgo, comportamiento del optimizador y permisos de escritura de la demostración.

La validación del frontend incluye comprobación de tipos con TypeScript.

## Arquitectura de Producción

La arquitectura de producción propuesta contempla:

- Proxy inverso HTTPS
- Servidor de aplicaciones Next.js
- Servidor de aplicaciones FastAPI
- Base de datos PostgreSQL
- Almacenamiento persistente
- Redes Docker aisladas
- Migraciones de base de datos
- Verificaciones de salud

Únicamente el frontend debe exponerse mediante el proxy inverso público.

La API y PostgreSQL no deben publicar puertos hacia Internet.

## Seguridad y Modo Demostración

Las demostraciones públicas deben utilizar:

    PORTFLOW_ALLOW_DEMO_WRITES=false

Esta configuración impide que los visitantes confirmen o modifiquen citas mediante la API de planificación.

Los requisitos adicionales de producción incluyen:

- Cifrado HTTPS
- Conectividad privada a la base de datos
- Gestión segura de variables de entorno
- Limitación de solicitudes
- Copias de seguridad
- Acceso administrativo restringido
- Actualización de dependencias
- Monitoreo operativo

El MVP actual no implementa autenticación empresarial, soporte multiempresa ni control de acceso basado en roles.

## Limitaciones Conocidas

PortFlow es una demostración independiente de ingeniería.

La implementación actual:

- Utiliza información operativa sintética.
- Utiliza reglas tarifarias simuladas.
- No se conecta directamente a sistemas marítimos externos.
- No reserva citas reales en terminales.
- No está integrada con SUNAT.
- No contempla rutas de transporte, flotas ni disponibilidad de conductores.
- No implementa actualmente predicciones mediante aprendizaje automático.

Los ahorros estimados no constituyen resultados financieros garantizados.

## Hoja de Ruta

- Integraciones con sistemas externos
- Ingesta automática de eventos operativos
- Analítica histórica
- Modelos predictivos de riesgo
- Configuración avanzada de tarifas
- Control de acceso basado en roles
- Soporte multiempresa
- Auditoría y notificaciones
- Restricciones de flota y transporte
- Simulación avanzada de escenarios

## Autor

Jorkaef Jarez  
Analista de Sistemas y Desarrollador de Software

DevJork  
https://www.devjork.com

GitHub: https://github.com/JorkDev

## Aviso

PortFlow es un proyecto independiente de portafolio y no está afiliado a autoridades portuarias, terminales marítimos, líneas navieras ni instituciones gubernamentales.

Los datos de demostración y las proyecciones económicas son simulados.

Copyright © 2026 Jorkaef Jarez.

## Documentación de Arquitectura

- [Arquitectura del sistema y diagramas técnicos](docs/architecture.md)
