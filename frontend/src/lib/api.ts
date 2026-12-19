export type Charge = {
  charge_type: string;
  free_days: number;
  deadline: string;
  closed: boolean;
  chargeable_days: number;
  current_cost_usd: number;
  projected_cost_usd: number;
};

export type Container = {
  id: number;
  number: string;
  iso_type: string;
  status: string;
  port: string;
  port_code: string;
  terminal: string;
  shipping_line: string;
  bill_of_lading: string;
  vessel_name: string;
  discharged_at: string | null;
  appointment_at: string | null;
  risk_level: string;
  deadline: string | null;
  remaining_hours: number | null;
  current_cost_usd: number;
  projected_cost_usd: number;
  charges: Charge[];
  eligibility: {
    eligible: boolean;
    reasons: string[];
  };
};

export type ContainerDetail = Container & {
  events: {
    id: number;
    event_type: string;
    occurred_at: string;
    source: string;
  }[];
};

export type Dashboard = {
  simulation: boolean;
  generated_at: string;
  total_containers: number;
  active_containers: number;
  critical_containers: number;
  high_risk_containers: number;
  eligible_containers: number;
  current_exposure_usd: number;
  projected_exposure_usd: number;
  risk_distribution: Record<string, number>;
  ports: {
    name: string;
    total: number;
    critical: number;
    current_cost_usd: number;
    projected_cost_usd: number;
  }[];
  priority_containers: Container[];
};

export async function getJson<T>(
  path: string,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(`/api/v1${path}`, {
    cache: "no-store",
    signal,
  });

  if (!response.ok) {
    throw new Error(`Error HTTP ${response.status}`);
  }

  return response.json() as Promise<T>;
}

export const money = (value: number) =>
  new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);

export const formatDate = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("es-PE", {
        timeZone: "America/Lima",
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(value))
    : "—";
