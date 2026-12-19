"use client";
import { useCallback, useEffect, useState } from "react";
import Planner from "@/app/components/planner";
import ThemeToggle from "@/app/components/theme-toggle";
import Agenda from "@/app/components/agenda";

import {
  Activity,
  Workflow,
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  DollarSign,
  LayoutDashboard,
  RefreshCw,
  Search,
  Ship,
  X,
} from "lucide-react";

import {
  BarChart,
  Bar,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  type Container,
  type ContainerDetail,
  type Dashboard,
  getJson,
  money,
  formatDate,
} from "@/lib/api";


type View = "overview" | "containers" | "appointments" | "planner" | "exceptions" | "costs";

const navigation = [
  { id: "overview", label: "Torre de control", icon: LayoutDashboard },
  { id: "containers", label: "Contenedores", icon: Boxes },
  { id: "appointments", label: "Agenda de citas", icon: CalendarDays },
  { id: "planner", label: "Orquestador", icon: Workflow },
  { id: "exceptions", label: "Excepciones", icon: AlertTriangle },
  { id: "costs", label: "Análisis de costos", icon: DollarSign },
] as const;

const riskLabels: Record<string, string> = {
  critical: "Crítico",
  high: "Alto",
  watch: "Vigilancia",
  low: "Bajo",
  unknown: "Desconocido",
  prearrival: "Prearribo",
  closed: "Cerrado",
};

const riskColors: Record<string, string> = {
  critical: "var(--risk-critical)",
  high: "var(--risk-high)",
  watch: "var(--risk-watch)",
  low: "var(--risk-low)",
  unknown: "var(--risk-unknown)",
  prearrival: "var(--risk-prearrival)",
  closed: "var(--risk-closed)",
};

const statusLabels: Record<string, string> = {
  prearrival: "Prearribo",
  discharged: "Descargado",
  released: "Liberado",
  appointment_confirmed: "Cita confirmada",
  picked_up: "Retirado",
  delivered: "Entregado",
  empty_returned: "Ciclo cerrado",
};

const eventLabels: Record<string, string> = {
  discharged: "Descarga del contenedor",
  gate_out: "Retiro del terminal",
  delivered: "Entrega al cliente",
  empty_returned: "Devolución del vacío",
  appointment_confirmed_simulated: "Cita confirmada (simulación)",
};

const reasonLabels: Record<string, string> = {
  "Customs release missing": "Levante aduanero pendiente",
  "Customs block or unknown status": "Bloqueo o estado aduanero desconocido",
  "Commercial release missing": "Liberación comercial pendiente",
  "Container unavailable": "Contenedor no disponible",
  "Facility requirements pending": "Requisitos del recinto pendientes",
};

const awaitingPickup = (row: Container) =>
  ["discharged", "released", "appointment_confirmed"].includes(row.status);

function RiskBadge({ risk }: { risk: string }) {
  return (
    <span className={`risk-badge risk-${risk}`}>
      <span className="risk-dot" />
      {riskLabels[risk] || risk}
    </span>
  );
}

function remainingText(hours: number | null) {
  if (hours === null) return "—";

  const absolute = Math.floor(Math.abs(hours));
  const days = Math.floor(absolute / 24);
  const remainder = absolute % 24;

  const duration =
    days > 0 ? `${days}d ${remainder}h` : `${remainder}h`;

  return hours <= 0 ? `Vencido ${duration}` : `En ${duration}`;
}

function downloadCsv(rows: Container[]) {
  const data = [
    ["Contenedor", "Puerto", "Terminal", "Estado", "Riesgo",
      "Costo actual USD", "Proyeccion USD"],
    ...rows.map((row) => [
      row.number,
      row.port,
      row.terminal,
      statusLabels[row.status] || row.status,
      riskLabels[row.risk_level] || row.risk_level,
      String(row.current_cost_usd),
      String(row.projected_cost_usd),
    ]),
  ];

  const csv = data.map((row) =>
    row.map((value) => {
      const safe = /^[=+@-]/.test(value) ? `'${value}` : value;
      return `"${safe.replaceAll('"', '""')}"`;
    }).join(";"),
  ).join("\n");

  const blob = new Blob(["\uFEFF", csv], {
    type: "text/csv;charset=utf-8",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "portflow-contenedores.csv";
  link.click();
  URL.revokeObjectURL(url);
}

export default function Page() {
  const [view, setView] = useState<View>("overview");
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [containers, setContainers] = useState<Container[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [port, setPort] = useState("all");
  const [risk, setRisk] = useState("all");
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<Container | null>(null);
  const [detail, setDetail] = useState<ContainerDetail | null>(null);
  const [detailError, setDetailError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [summary, result] = await Promise.all([
        getJson<Dashboard>("/dashboard"),
        getJson<{ total: number; items: Container[] }>("/containers?limit=100"),
      ]);

      setDashboard(summary);
      setContainers(result.items);
    } catch {
      setError("No fue posible conectar con el servidor de PortFlow.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!selected) return;

    const controller = new AbortController();

    getJson<ContainerDetail>(
      `/containers/${selected.id}`,
      controller.signal,
    )
      .then(setDetail)
      .catch(() => {
        if (!controller.signal.aborted) {
          setDetailError("No se pudo cargar la trazabilidad.");
        }
      });

    return () => controller.abort();
  }, [selected]);

  useEffect(() => {
    if (!selected) return;

    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelected(null);
    };

    window.addEventListener("keydown", handler);

    return () => window.removeEventListener("keydown", handler);
  }, [selected]);

  function changeView(next: View) {
    setView(next);
    setSearch("");
    setPort("all");
    setRisk("all");
    setPage(1);
  }

  function openContainer(row: Container) {
    setDetail(null);
    setDetailError("");
    setSelected(row);
  }

  const filtered = containers.filter((row) => {
    if (view === "appointments" && !row.appointment_at) return false;

    if (
      view === "exceptions" &&
      !["critical", "high", "unknown"].includes(row.risk_level) &&
      !(awaitingPickup(row) && !row.eligibility.eligible)
    ) return false;

    if (port !== "all" && row.port_code !== port) return false;
    if (risk !== "all" && row.risk_level !== risk) return false;

    const query = search.toLowerCase().trim();

    return !query || [
      row.number,
      row.bill_of_lading,
      row.terminal,
      row.shipping_line,
    ].some((value) => value.toLowerCase().includes(query));
  });

  if (view === "costs") {
    filtered.sort((a, b) =>
      b.projected_cost_usd - a.projected_cost_usd,
    );
  }

  const pageSize = 8;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);

  const displayed = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  const title = navigation.find((item) => item.id === view)?.label;
  const activeDetail = detail || selected;

  const ports = Array.from(
    new Map(containers.map((row) => [row.port_code, row.port])).entries(),
  );

  return (
    <div className="app-shell">

      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon"><Ship size={25} /></div>
          <div>
            <strong>Port<span>Flow</span></strong>
            <small>Control Tower</small>
          </div>
        </div>

        <div className="nav-heading">OPERACIONES</div>

        <nav className="navigation" aria-label="Navegación principal">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => changeView(id)}
              className={`nav-item ${view === id ? "active" : ""}`}
              aria-current={view === id ? "page" : undefined}
            >
              <Icon size={19} strokeWidth={1.8} />
              <span>{label}</span>
              {id === "exceptions" && dashboard && (
                <small className="nav-count">
                  {dashboard.critical_containers}
                </small>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="workspace">
            <div className="workspace-avatar">DJ</div>
            <div>
              <strong>DevJork Lab</strong>
              <small>Entorno de demostración</small>
            </div>
          </div>
          <div className="system-version">PortFlow · v0.1.0</div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="breadcrumb">
            Operaciones <ChevronRight size={13} /> <strong>{title}</strong>
          </div>

          <div className="topbar-right">
            <span className="live-status">
              <span /> Datos simulados
            </span>
            <ThemeToggle />
            <button
              className="icon-button"
              onClick={loadData}
              disabled={loading}
              aria-label="Actualizar datos"
              title="Actualizar datos"
            >
              <RefreshCw size={19} className={loading ? "spinning" : ""} />
            </button>
          </div>
        </header>

        <div className="content">
          <div className="page-heading">
            <div>
              <h1>{title}</h1>
              <p>
                {view === "overview"
                  ? "Supervisa operaciones, vencimientos y exposición económica."
                  : view === "appointments"
                  ? "Ventanas de retiro confirmadas en el escenario de demostración."
                  : view === "planner"
                  ? "Optimiza la asignación de citas y reduce la exposición económica."
                  : view === "exceptions"
                  ? "Contenedores críticos y restricciones operativas pendientes."
                  : view === "costs"
                  ? "Compara costos devengados con la proyección operativa."
                  : "Seguimiento y trazabilidad de los ciclos de importación."}
              </p>
            </div>
            {view !== "planner" && view !== "appointments" && (
              <button
                className="secondary-button"
                onClick={() => downloadCsv(filtered)}
                disabled={!filtered.length}
              >
                <ArrowDownToLine size={17} /> Exportar CSV
              </button>
            )}
          </div>

          {error && (
            <div className="error-banner" role="alert">
              <AlertTriangle size={19} />
              {error}
              <button onClick={loadData}>Reintentar</button>
            </div>
          )}

          {!dashboard && loading && (
            <div className="loading-panel">
              <RefreshCw className="spinning" size={23} />
              Cargando operaciones...
            </div>
          )}

          {dashboard && (
            <>
              {view === "overview" && (
                <div className="metrics-grid">
                  <div className="metric">
                    <div className="metric-head">
                      <span>Contenedores activos</span>
                      <div className="metric-icon blue"><Boxes size={20} /></div>
                    </div>
                    <strong>{dashboard.active_containers}</strong>
                    <small>De {dashboard.total_containers} registrados</small>
                  </div>

                  <div className="metric">
                    <div className="metric-head">
                      <span>Riesgo crítico</span>
                      <div className="metric-icon red"><AlertTriangle size={20} /></div>
                    </div>
                    <strong className="negative">{dashboard.critical_containers}</strong>
                    <small>{dashboard.high_risk_containers} con riesgo alto adicional</small>
                  </div>

                  <div className="metric">
                    <div className="metric-head">
                      <span>Exposición actual</span>
                      <div className="metric-icon amber"><DollarSign size={20} /></div>
                    </div>
                    <strong>{money(dashboard.current_exposure_usd)}</strong>
                    <small>Cargos estimados acumulados</small>
                  </div>

                  <div className="metric">
                    <div className="metric-head">
                      <span>Exposición proyectada</span>
                      <div className="metric-icon teal"><ArrowUpRight size={20} /></div>
                    </div>
                    <strong>{money(dashboard.projected_exposure_usd)}</strong>
                    <small>Según planificación vigente</small>
                  </div>
                </div>
              )}

              {(view === "overview" || view === "costs") && (
                <div className="analytics-grid">
                  <section className="panel">
                    <div className="panel-heading">
                      <div>
                        <h2>Exposición por puerto</h2>
                        <p>Comparación de costos estimados en USD</p>
                      </div>
                    </div>

                    <div className="chart-legend">
                      <span><i className="legend-current" /> Actual</span>
                      <span><i className="legend-projected" /> Proyectada</span>
                    </div>

                    <div className="chart">
                      <ResponsiveContainer width="100%" height={235}>
                        <BarChart
                          data={dashboard.ports}
                          margin={{ left: -8, top: 8, right: 5, bottom: 0 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--chart-grid)" />
                          <XAxis
                            dataKey="name"
                            axisLine={false}
                            tickLine={false}
                            tick={{ fontSize: 12, fill: "var(--chart-tick)" }}
                          />
                          <YAxis
                            axisLine={false}
                            tickLine={false}
                            tick={{ fontSize: 11, fill: "var(--chart-tick)" }}
                            tickFormatter={(value) => `$${value / 1000}k`}
                          />
                          <Tooltip
      formatter={(value) => money(Number(value))}
      contentStyle={{
        backgroundColor: "var(--chart-tooltip)",
        border: "1px solid var(--line-strong)",
        borderRadius: "12px",
        color: "var(--text)",
      }}
      labelStyle={{ color: "var(--text)" }}
      itemStyle={{ color: "var(--text)" }}
      cursor={{ fill: "var(--chart-cursor)" }}
    />
                          <Bar
                            dataKey="current_cost_usd"
                            name="Actual"
                            fill="var(--chart-current)"
                            radius={[4, 4, 0, 0]}
                            maxBarSize={32}
                          />
                          <Bar
                            dataKey="projected_cost_usd"
                            name="Proyectada"
                            fill="var(--chart-projected)"
                            radius={[4, 4, 0, 0]}
                            maxBarSize={32}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </section>

                  <section className="panel">
                    <div className="panel-heading">
                      <div>
                        <h2>Distribución de riesgo</h2>
                        <p>{dashboard.total_containers} ciclos registrados</p>
                      </div>
                      <Activity size={19} className="muted" />
                    </div>

                    <div className="risk-summary">
                      <div className="risk-summary-number">
                        {dashboard.critical_containers + dashboard.high_risk_containers}
                        <small>Requieren atención prioritaria</small>
                      </div>
                      <div className="stacked-bar">
                        {Object.entries(dashboard.risk_distribution).map(([key, value]) => (
                          <div
                            key={key}
                            title={`${riskLabels[key]}: ${value}`}
                            style={{
                              width: `${value / dashboard.total_containers * 100}%`,
                              background: riskColors[key],
                            }}
                          />
                        ))}
                      </div>

                      <div className="risk-list">
                        {Object.keys(riskLabels).map((key) => (
                          <div key={key} className="risk-list-item">
                            <span><i style={{ background: riskColors[key] }} />
                              {riskLabels[key]}
                            </span>
                            <strong>{dashboard.risk_distribution[key] || 0}</strong>
                          </div>
                        ))}
                      </div>
                    </div>
                  </section>
                </div>
              )}

              {view === "planner" ? (
                <Planner onApplied={loadData} />
              ) : view === "appointments" ? (
                <Agenda
                  ports={ports}
                  refreshToken={dashboard.generated_at}
                  onSelect={(id) => {
                    const row = containers.find(
                      (item) => item.id === id
                    );
                    if (row) openContainer(row);
                  }}
                />
              ) : (
              <section className="panel table-panel">
                <div className="panel-heading table-heading">
                  <div>
                    <h2>Cola operativa</h2>
                    <p>{filtered.length} contenedores encontrados</p>
                  </div>
                  {view === "overview" && (
                    <button
                      className="text-button"
                      onClick={() => changeView("containers")}
                    >
                      Ver todos <ArrowRight size={16} />
                    </button>
                  )}
                </div>

                <div className="filters">
                  <label className="search-field">
                    <Search size={17} />
                    <input
                      placeholder="Buscar contenedor, BL o terminal"
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value);
                        setPage(1);
                      }}
                    />
                  </label>

                  <select
                    aria-label="Filtrar por puerto"
                    value={port}
                    onChange={(event) => {
                      setPort(event.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="all">Todos los puertos</option>
                    {ports.map(([code, name]) => (
                      <option key={code} value={code}>{name}</option>
                    ))}
                  </select>

                  <select
                    aria-label="Filtrar por riesgo"
                    value={risk}
                    onChange={(event) => {
                      setRisk(event.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="all">Todos los riesgos</option>
                    {Object.entries(riskLabels).map(([key, label]) => (
                      <option key={key} value={key}>{label}</option>
                    ))}
                  </select>
                </div>

                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Contenedor</th>
                        <th>Terminal / Puerto</th>
                        <th>Estado</th>
                        <th>Riesgo</th>
                        <th>Vencimiento</th>
                        <th className="numeric">Costo actual</th>
                        <th className="numeric">Proyectado</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayed.map((row) => (
                        <tr key={row.id}>
                          <td>
                            <button
                              className="container-link"
                              onClick={() => openContainer(row)}
                            >
                              {row.number}
                            </button>
                            <div className="cell-secondary">{row.iso_type}</div>
                          </td>
                          <td>
                            <div className="cell-primary">{row.terminal}</div>
                            <div className="cell-secondary">{row.port}</div>
                          </td>
                          <td>
                            <div>{statusLabels[row.status] || row.status}</div>
                            {awaitingPickup(row) && !row.eligibility.eligible && (
                              <div className="blocked">Restricción pendiente</div>
                            )}
                          </td>
                          <td><RiskBadge risk={row.risk_level} /></td>
                          
<td>
  <div className={
    row.remaining_hours !== null &&
    row.remaining_hours <= 0
      ? "negative"
      : ""
  }>
    {remainingText(row.remaining_hours)}
  </div>
  <div className="cell-secondary">
    {formatDate(row.deadline)}
  </div>
</td>

                          <td className="numeric">{money(row.current_cost_usd)}</td>
                          <td className="numeric cell-primary">
                            {money(row.projected_cost_usd)}
                          </td>
                          <td>
                            <button
                              className="icon-button"
                              aria-label={`Ver ${row.number}`}
                              onClick={() => openContainer(row)}
                            >
                              <ChevronRight size={18} />
                            </button>
                          </td>
                        </tr>
                      ))}
                      {!displayed.length && (
                        <tr><td colSpan={8} className="empty-state">
                          No hay contenedores que coincidan con los filtros.
                        </td></tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="pagination">
                  <span>
                    {filtered.length ? (currentPage - 1) * pageSize + 1 : 0}
                    {"–"}
                    {Math.min(currentPage * pageSize, filtered.length)}
                    {" de "}{filtered.length}
                  </span>

                  <div>
                    <button
                      className="icon-button"
                      disabled={currentPage <= 1}
                      onClick={() => setPage(currentPage - 1)}
                      aria-label="Página anterior"
                    >
                      <ChevronLeft size={19} />
                    </button>
                    <span>{currentPage} / {pageCount}</span>
                    <button
                      className="icon-button"
                      disabled={currentPage >= pageCount}
                      onClick={() => setPage(currentPage + 1)}
                      aria-label="Página siguiente"
                    >
                      <ChevronRight size={19} />
                    </button>
                  </div>
                </div>
              </section>
              )}

              <footer className="content-footer">
                <span>Última actualización: {formatDate(dashboard.generated_at)} · Lima (UTC−5)</span>
                <span>Tarifas y proyecciones simuladas</span>
              </footer>
            </>
          )}
        </div>
      </main>

      {selected && activeDetail && (
        <div className="drawer-backdrop" onClick={() => setSelected(null)}>
          <aside
            className="drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Expediente del contenedor"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="drawer-heading">
              <div>
                <p>Expediente del contenedor</p>
                <h2>{activeDetail.number}</h2>
                <RiskBadge risk={activeDetail.risk_level} />
              </div>
              <button
                className="icon-button"
                aria-label="Cerrar expediente"
                onClick={() => setSelected(null)}
              >
                <X size={22} />
              </button>
            </div>

            <div className="drawer-content">
              <h3>Información operativa</h3>

              <div className="detail-grid">
                {[
                  ["Estado", statusLabels[activeDetail.status]],
                  ["Puerto", activeDetail.port],
                  ["Terminal", activeDetail.terminal],
                  ["Naviera", activeDetail.shipping_line],
                  ["Bill of Lading", activeDetail.bill_of_lading],
                  ["Buque", activeDetail.vessel_name],
                  ["Descarga", formatDate(activeDetail.discharged_at)],
                  ["Cita", formatDate(activeDetail.appointment_at)],
                ].map(([label, value]) => (
                  <div key={label}>
                    <span>{label}</span>
                    <strong>{value || "—"}</strong>
                  </div>
                ))}
              </div>

              <h3>Elegibilidad de retiro</h3>

              <div className={`eligibility-box ${activeDetail.eligibility.eligible ? "eligible" : ""}`}>
                {activeDetail.eligibility.eligible
                  ? <CheckCircle2 size={20} />
                  : <AlertTriangle size={20} />}
                <div>
                  <strong>
                    {activeDetail.eligibility.eligible
                      ? "Contenedor elegible"
                      : awaitingPickup(activeDetail)
                        ? "Requiere revisión"
                        : "Retiro no aplicable al estado actual"}
                  </strong>
                  {awaitingPickup(activeDetail) &&
                    activeDetail.eligibility.reasons.map((reason) => (
                      <p key={reason}>{reasonLabels[reason] || reason}</p>
                    ))}
                </div>
              </div>

              <h3>Desglose de cargos</h3>

              {activeDetail.charges.map((charge) => (
                <div className="charge-card" key={charge.charge_type}>
                  <strong>
                    {charge.charge_type === "storage"
                      ? "Almacenaje"
                      : "Demurrage & Detention"}
                  </strong>
                  <p>{charge.free_days} días libres · {charge.chargeable_days} días facturables</p>
                  <p>Vencimiento: {formatDate(charge.deadline)}</p>
                  <div className="charge-values">
                    <div><span>Actual</span>{money(charge.current_cost_usd)}</div>
                    <div><span>Proyectado</span>{money(charge.projected_cost_usd)}</div>
                  </div>
                </div>
              ))}

              {!activeDetail.charges.length && <p className="muted">Sin cargos calculables.</p>}

              <h3>Trazabilidad</h3>

              {detailError && <p className="negative">{detailError}</p>}

              {!detail && !detailError && <p className="muted">Cargando eventos...</p>}

              {detail && (
                <div className="timeline">
                  {detail.events.map((event) => (
                    <div className="timeline-event" key={event.id}>
                      <div className="timeline-dot"><Clock3 size={14} /></div>
                      <div>
                        <strong>{eventLabels[event.event_type] || event.event_type}</strong>
                        <p>{formatDate(event.occurred_at)}</p>
                      </div>
                    </div>
                  ))}
                  {!detail.events.length && <p className="muted">Sin eventos registrados.</p>}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
