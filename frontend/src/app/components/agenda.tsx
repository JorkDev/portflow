"use client";

import { useEffect, useState } from "react";

import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  RefreshCw,
  MapPin,
} from "lucide-react";

import { getJson } from "@/lib/api";

type Appointment = {
  id: number;
  container_id: number;
  container_number: string;
  port: string;
  port_code: string;
  terminal: string;
  appointment_type: string;
  window_start: string;
  window_end: string;
  status: string;
  display_status: string;
  reference: string | null;
};

type AgendaResponse = {
  total: number;
  start_date: string;
  end_date: string;
  generated_at: string;
  items: Appointment[];
};

const portColors: Record<string, string> = {
  CALLAO: "var(--port-callao)",
  CHANCAY: "var(--port-chancay)",
  PAITA: "var(--port-paita)",
  MATARANI: "var(--port-matarani)",
};

const statusLabels: Record<string, string> = {
  confirmed: "Confirmada",
  elapsed: "Ventana transcurrida",
  proposed: "Propuesta",
  cancelled: "Cancelada",
};


function localDate(value: Date | string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));

  const read = (type: string) =>
    parts.find((part) => part.type === type)?.value;

  return `${read("year")}-${read("month")}-${read("day")}`;
}

function addDays(value: string, days: number) {
  const date = new Date(`${value}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function formatDay(value: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("es-PE", {
    ...options,
    timeZone: "UTC",
  }).format(new Date(`${value}T12:00:00Z`));
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

export default function Agenda({
  ports,
  onSelect,
  refreshToken,
}: {
  ports: [string, string][];
  onSelect: (id: number) => void;
  refreshToken: string;
}) {
  const [startDate, setStartDate] = useState(() =>
    localDate(new Date()),
  );

  const [appointmentData, setAppointmentData] =
    useState<AgendaResponse | null>(null);

  const [port, setPort] = useState("all");
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    getJson<AgendaResponse>(
      `/appointments?start_date=${startDate}&days=7`,
      controller.signal,
    )
      .then((result) => {
        setAppointmentData(result);
        setError("");
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError("No se pudo cargar la agenda.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [startDate, revision, refreshToken]);

  function navigate(date: string) {
    setLoading(true);
    setStartDate(date);
    setRevision((previous) => previous + 1);
  }

  const dates = Array.from(
    { length: 7 },
    (_, index) => addDays(startDate, index),
  );

  const today = localDate(
    appointmentData?.generated_at || new Date(),
  );

  const appointments = (appointmentData?.items || []).filter(
    (item) => port === "all" || item.port_code === port,
  );

  return (
    <section className="panel agenda-panel">

      <div className="agenda-header">
        <div className="agenda-title">
          <div className="agenda-icon">
            <CalendarDays size={24} />
          </div>
          <div>
            <h2>Calendario operativo</h2>
            <p>
              {formatDay(startDate, {
                day: "numeric",
                month: "long",
              })}
              {" – "}
              {formatDay(addDays(startDate, 6), {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </p>
          </div>
        </div>

        <div className="agenda-controls">

          <select
            aria-label="Puerto"
            value={port}
            onChange={(event) =>
              setPort(event.target.value)
            }
          >
            <option value="all">Todos los puertos</option>

            {ports.map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>

          <div className="calendar-navigation">
            <button
              className="icon-button"
              aria-label="Semana anterior"
              onClick={() =>
                navigate(addDays(startDate, -7))
              }
            >
              <ChevronLeft size={19} />
            </button>

            <button
              className="today-button"
              onClick={() =>
                navigate(localDate(new Date()))
              }
            >
              Hoy
            </button>

            <button
              className="icon-button"
              aria-label="Semana siguiente"
              onClick={() =>
                navigate(addDays(startDate, 7))
              }
            >
              <ChevronRight size={19} />
            </button>
          </div>

          <button
            className="icon-button"
            aria-label="Actualizar agenda"
            onClick={() => {
              setLoading(true);
              setRevision((value) => value + 1);
            }}
          >
            <RefreshCw
              size={18}
              className={loading ? "spinning" : ""}
            />
          </button>
        </div>
      </div>

      <div className="agenda-info">
        <strong>{appointments.length} citas registradas</strong>

        <div className="agenda-legend">
          {ports.map(([code, name]) => (
            <span key={code}>
              <i style={{
                background: portColors[code] || "#64748b",
              }} />
              {name}
            </span>
          ))}
        </div>
      </div>

      {error && (
        <div className="error-banner" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="agenda-loading">
          <RefreshCw className="spinning" size={25} />
          Cargando calendario...
        </div>
      ) : (
        <div className="calendar-scroll">
          <div className="calendar-grid">

            {dates.map((date) => {
              const items = appointments.filter(
                (item) =>
                  localDate(item.window_start) === date,
              );

              const isToday = date === today;

              return (
                <div
                  key={date}
                  className={`calendar-day ${isToday ? "calendar-today" : ""}`}
                >
                  <div className="calendar-day-header">
                    <span className="calendar-weekday">
                      {formatDay(date, { weekday: "short" })}
                    </span>

                    <div className="calendar-date-row">
                      <strong>
                        {formatDay(date, { day: "numeric" })}
                      </strong>

                      <small>{items.length}</small>
                    </div>
                  </div>

                  <div className="calendar-events">
                    {items.map((item) => (

                      <button
                        key={item.id}
                        className="calendar-event"
                        style={{
                          borderLeftColor:
                            portColors[item.port_code] || "#64748b",
                        }}
                        onClick={() =>
                          onSelect(item.container_id)
                        }
                      >
                        <div className="event-time">
                          <Clock3 size={12} />
                          {formatTime(item.window_start)}
                          {"–"}
                          {formatTime(item.window_end)}
                        </div>

                        <strong>{item.container_number}</strong>

                        <div className="event-terminal">
                          {item.terminal}
                        </div>

                        <span className="event-port">
                          <MapPin size={11} />
                          {item.port}
                        </span>

                        <span className={`event-status event-${item.display_status}`}>
                          {statusLabels[item.display_status]
                            || item.display_status}
                        </span>
                      </button>

                    ))}

                    {!items.length && (
                      <div className="calendar-day-empty">
                        Sin citas
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

          </div>
        </div>
      )}

      <div className="agenda-footer">
        Horario de Lima (UTC−5) · Citas de demostración
      </div>

    </section>
  );
}
