FROM python:3.14-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

COPY requirements.txt .

RUN python -m pip install --upgrade pip \
    && python -m pip install -r requirements.txt

RUN groupadd --system portflow \
    && useradd --system --gid portflow portflow

COPY --chown=portflow:portflow app ./app
COPY --chown=portflow:portflow migrations ./migrations
COPY --chown=portflow:portflow alembic.ini .

USER portflow

EXPOSE 8010

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8010"]
