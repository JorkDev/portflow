"use client";

import { useState } from "react";

import {
  CalendarCheck,
  CheckCircle2,
  Clock3,
  RefreshCw,
  ShieldCheck,
  Workflow,
  X,
  AlertTriangle,
} from "lucide-react";

import { money, formatDate } from "@/lib/api";

type Recommendation = {
  container_id: number;
  container_number: string;
  port: string;
  terminal: string;
  facility_id: number;
  window_start: string;
  window_end: string;
  baseline_cost_usd: number;
  optimized_cost_usd: number;
  estimated_savings_usd: number;
};

type Plan = {
  simulation: boolean;
  algorithm: string;
  confirmation_enabled: boolean;
  generated_at: string;
  horizon_hours: number;
  candidate_count: number;
  blocked_count: number;
  locked_appointments: number;
  available_slots: number;
  recommended_count: number;
  unassigned_count: number;
  baseline_cost_usd: number;
  optimized_cost_usd: number;
  estimated_savings_usd: number;
  recommendations: Recommendation[];
};

type ApplyResult = {
  confirmed_count: number;
  simulation: boolean;
};

async function postJson<T>(
  path: string,
  body: unknown,
): Promise<T> {
  const response = await fetch(`/api/v1${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(
      typeof result.detail === "string"
        ? result.detail
        : `Error HTTP ${response.status}`,
    );
  }

  return result as T;
}

const formatTime = (value: string) =>
  new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));

export default function Planner({
  onApplied,
}: {
  onApplied: () => Promise<void>;
}) {
  const [horizon, setHorizon] = useState(72);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function generatePlan() {
    setLoading(true);
    setError("");
    setSuccess("");
    setReviewing(false);

    try {
      const result = await postJson<Plan>(
        "/plans/optimize",
        { horizon_hours: horizon },
      );

      setPlan(result);

      setSelectedIds(
        result.recommendations.map(
          (item) => item.container_id,
        ),
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No fue posible generar el plan.",
      );
    } finally {
      setLoading(false);
    }
  }

  const selectedRows = plan?.recommendations.filter(
    (item) => selectedIds.includes(item.container_id),
  ) || [];

  const selectedSavings = selectedRows.reduce(
    (total, item) => total + item.estimated_savings_usd,
    0,
  );

  const baseline = plan?.baseline_cost_usd || 0;

  const selectedCost = Math.max(
    0,
    baseline - selectedSavings,
  );

  const selectedPercentage = baseline
    ? selectedSavings / baseline * 100
    : 0;

  const allSelected =
    !!plan?.recommendations.length &&
    selectedIds.length === plan.recommendations.length;

  function toggleSelection(id: number) {
    setReviewing(false);

    setSelectedIds((previous) =>
      previous.includes(id)
        ? previous.filter((value) => value !== id)
        : [...previous, id],
    );
  }

  function toggleAll() {
    setReviewing(false);

    setSelectedIds(
      allSelected
        ? []
        : plan?.recommendations.map(
            (item) => item.container_id,
          ) || [],
    );
  }

  async function applyPlan() {
    if (!plan?.confirmation_enabled || !selectedRows.length) return;

    setApplying(true);
    setError("");
    setSuccess("");

    try {
      const result = await postJson<ApplyResult>(
        "/plans/apply",
        {
          items: selectedRows.map((item) => ({
            container_id: item.container_id,
            window_start: item.window_start,
          })),
        },
      );

      setSuccess(
        `${result.confirmed_count} citas simuladas confirmadas correctamente.`,
      );

      setPlan(null);
      setSelectedIds([]);
      setReviewing(false);

      await onApplied();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No fue posible confirmar las citas.",
      );
      setReviewing(false);
    } finally {
      setApplying(false);
    }
  }

  return (
    <div className="planner">

      <section className="panel planner-config">
        <div className="planner-config-main">

          <div className="planner-emblem">
            <Workflow size={26} />
          </div>

          <div className="planner-config-text">
            <h2>Planificación de retiros</h2>
            <p>
              Asignación de ventanas operativas mediante
              flujo de costo mínimo.
            </p>
          </div>

          <div className="planner-controls">
            <label>
              Horizonte de planificación
              <select
                value={horizon}
                disabled={loading || applying}
                onChange={(event) => {
                  setHorizon(Number(event.target.value));
                  setReviewing(false);
                  setPlan(null);
                  setSelectedIds([]);
                }}
              >
                <option value={24}>Próximas 24 horas</option>
                <option value={48}>Próximas 48 horas</option>
                <option value={72}>Próximas 72 horas</option>
              </select>
            </label>

            <button
              className="primary-button"
              onClick={generatePlan}
              disabled={loading || applying}
            >
              {loading
                ? <RefreshCw size={17} className="spinning" />
                : <Workflow size={17} />}
              {loading ? "Optimizando..." : "Generar plan"}
            </button>
          </div>

        </div>

        <div className="planner-notice">
          <ShieldCheck size={16} />
          Las recomendaciones no realizan reservas externas.
          Solo se aplican sobre los datos de demostración.
        </div>
      </section>

      {error && (
        <div className="error-banner" role="alert">
          <AlertTriangle size={20} />
          {error}
          <button onClick={() => setError("")}>
            Cerrar
          </button>
        </div>
      )}

      {success && (
        <div className="success-banner" role="status">
          <CheckCircle2 size={21} />
          <div>
            <strong>{success}</strong>
            <p>
              La torre de control y la agenda han sido
              actualizadas.
            </p>
          </div>
          <button
            className="icon-button"
            aria-label="Cerrar notificación"
            onClick={() => setSuccess("")}
          >
            <X size={18} />
          </button>
        </div>
      )}

      {!plan && !loading && !success && (
        <section className="panel planner-empty">
          <div className="planner-emblem">
            <CalendarCheck size={30} />
          </div>
          <h2>Genera una propuesta operativa</h2>
          <p>
            El optimizador evaluará los contenedores elegibles,
            las ventanas disponibles y sus costos proyectados.
          </p>
          <button
            className="primary-button"
            onClick={generatePlan}
          >
            <Workflow size={17} />
            Ejecutar optimización
          </button>
        </section>
      )}

      {loading && (
        <section className="panel planner-loading">
          <RefreshCw className="spinning" size={26} />
          <strong>Evaluando combinaciones de citas...</strong>
          <p>Calculando el ahorro marginal por asignación.</p>
        </section>
      )}

      {plan && !loading && (
        <>
          <div className="metrics-grid">
            <div className="metric">
              <div className="metric-head">
                Exposición de referencia
                <div className="metric-icon blue">
                  <Clock3 size={19} />
                </div>
              </div>
              <strong>{money(plan.baseline_cost_usd)}</strong>
              <small>{plan.candidate_count} candidatos elegibles</small>
            </div>

            <div className="metric">
              <div className="metric-head">
                Exposición optimizada
                <div className="metric-icon teal">
                  <Workflow size={19} />
                </div>
              </div>
              <strong>{money(plan.optimized_cost_usd)}</strong>
              <small>Si se aplican todas las recomendaciones</small>
            </div>

            <div className="metric savings-metric">
              <div className="metric-head">
                Ahorro potencial
                <div className="metric-icon teal">
                  <CheckCircle2 size={19} />
                </div>
              </div>
              <strong>{money(plan.estimated_savings_usd)}</strong>
              <small>
                {baseline
                  ? (plan.estimated_savings_usd / baseline * 100).toFixed(2)
                  : 0}% de reducción estimada
              </small>
            </div>

            <div className="metric">
              <div className="metric-head">
                Citas recomendadas
                <div className="metric-icon blue">
                  <CalendarCheck size={19} />
                </div>
              </div>
              <strong>{plan.recommended_count}</strong>
              <small>{plan.unassigned_count} sin asignación rentable</small>
            </div>
          </div>

          <div className="planner-summary-grid">
            <section className="panel planner-comparison">
              <div className="panel-heading">
                <div>
                  <h2>Impacto de las citas seleccionadas</h2>
                  <p>Comparación económica de los candidatos</p>
                </div>
                <span className="savings-label">
                  −{selectedPercentage.toFixed(2)}%
                </span>
              </div>

              <div className="comparison-body">
                <div className="comparison-row">
                  <span>Escenario de referencia</span>
                  <strong>{money(baseline)}</strong>
                </div>

                <div className="comparison-track">
                  <div
                    className="comparison-baseline"
                    style={{ width: baseline ? "100%" : "0%" }}
                  />
                </div>

                <div className="comparison-row">
                  <span>Escenario seleccionado</span>
                  <strong>{money(selectedCost)}</strong>
                </div>

                <div className="comparison-track">
                  <div
                    className="comparison-optimized"
                    style={{
                      width: `${baseline
                        ? selectedCost / baseline * 100
                        : 0}%`,
                    }}
                  />
                </div>

                <div className="comparison-footer">
                  Ahorro potencial seleccionado
                  <strong>{money(selectedSavings)}</strong>
                </div>
              </div>
            </section>

            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>Restricciones operativas</h2>
                  <p>Condiciones respetadas por el algoritmo</p>
                </div>
                <ShieldCheck size={21} className="muted" />
              </div>

              <div className="constraint-list">
                <div>
                  <span>Contenedores con restricciones</span>
                  <strong className="negative">
                    {plan.blocked_count}
                  </strong>
                </div>
                <div>
                  <span>Citas existentes preservadas</span>
                  <strong>{plan.locked_appointments}</strong>
                </div>
                <div>
                  <span>Ventanas disponibles</span>
                  <strong>{plan.available_slots}</strong>
                </div>
                <div>
                  <span>Candidatos sin asignar</span>
                  <strong>{plan.unassigned_count}</strong>
                </div>
              </div>
            </section>
          </div>

          <section className="panel planner-results">
            <div className="panel-heading">
              <div>
                <h2>Citas propuestas</h2>
                <p>
                  Selecciona las recomendaciones que deseas
                  confirmar.
                </p>
              </div>

              <span className="selection-count">
                {selectedIds.length} seleccionadas
              </span>
            </div>

            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>
                      <input
                        type="checkbox"
                        aria-label="Seleccionar todas las recomendaciones"
                        checked={allSelected}
                        disabled={applying}
                        onChange={toggleAll}
                      />
                    </th>
                    <th>Contenedor</th>
                    <th>Terminal / Puerto</th>
                    <th>Ventana propuesta</th>
                    <th className="numeric">Costo base</th>
                    <th className="numeric">Optimizado</th>
                    <th className="numeric">Ahorro</th>
                  </tr>
                </thead>

                <tbody>
                  {plan.recommendations.map((item) => (
                    <tr key={item.container_id}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Seleccionar ${item.container_number}`}
                          checked={selectedIds.includes(item.container_id)}
                          disabled={applying}
                          onChange={() =>
                            toggleSelection(item.container_id)
                          }
                        />
                      </td>

                      <td className="cell-primary">
                        {item.container_number}
                      </td>

                      <td>
                        <div className="cell-primary">
                          {item.terminal}
                        </div>
                        <div className="cell-secondary">
                          {item.port}
                        </div>
                      </td>

                      <td>
                        <div className="cell-primary">
                          {formatDate(item.window_start)}
                        </div>
                        <div className="cell-secondary">
                          Hasta {formatTime(item.window_end)}
                        </div>
                      </td>

                      <td className="numeric">
                        {money(item.baseline_cost_usd)}
                      </td>

                      <td className="numeric">
                        {money(item.optimized_cost_usd)}
                      </td>

                      <td className="numeric positive">
                        {money(item.estimated_savings_usd)}
                      </td>
                    </tr>
                  ))}

                  {!plan.recommendations.length && (
                    <tr>
                      <td colSpan={7} className="empty-state">
                        No se encontraron nuevas asignaciones
                        con ahorro positivo.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="planner-action-bar">
              <div>
                <strong>
                  {selectedIds.length} citas seleccionadas
                </strong>
                <p>
                  Ahorro potencial:{" "}
                  <span className="positive">
                    {money(selectedSavings)}
                  </span>
                </p>
              </div>

              {plan.confirmation_enabled ? (
                <button
                  className="primary-button"
                  disabled={!selectedRows.length || applying}
                  onClick={() => setReviewing(true)}
                >
                  <CalendarCheck size={17} />
                  Revisar confirmación
                </button>
              ) : (
                <span className="muted">
                  Demo pública · Confirmación deshabilitada
                </span>
              )}
            </div>
          </section>

          {reviewing && (
            <section className="panel confirmation-panel">
              <div>
                <h2>Confirmar citas simuladas</h2>
                <p>
                  Se actualizarán {selectedIds.length} ciclos
                  y se volverá a comprobar su elegibilidad
                  y capacidad disponible.
                </p>
                <p className="muted">
                  Esta operación no realiza reservas en
                  ningún terminal real.
                </p>
              </div>

              <div className="confirmation-actions">
                <button
                  className="secondary-button"
                  disabled={applying}
                  onClick={() => setReviewing(false)}
                >
                  Cancelar
                </button>

                <button
                  className="primary-button"
                  onClick={applyPlan}
                  disabled={applying}
                >
                  {applying
                    ? <RefreshCw size={17} className="spinning" />
                    : <CheckCircle2 size={17} />}
                  {applying
                    ? "Confirmando..."
                    : "Confirmar simulación"}
                </button>
              </div>
            </section>
          )}

          <div className="planner-meta">
            <span>
              Plan generado: {formatDate(plan.generated_at)}
            </span>
            <span>Algoritmo: flujo de costo mínimo</span>
          </div>
        </>
      )}

    </div>
  );
}
