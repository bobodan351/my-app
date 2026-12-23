import type { LeaderboardFilters } from "@/services/leaderboard.service";

export type ParsedLeaderboardFilters = {
  search: string;
  from: string;
  to: string;
  filters: LeaderboardFilters;
};

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function parseDateBound(value: string | undefined, endOfDay: boolean) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return undefined;
  }
  const date = new Date(`${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export function parseLeaderboardFilters(query: {
  q?: string | string[];
  from?: string | string[];
  to?: string | string[];
}): ParsedLeaderboardFilters {
  const search = (firstValue(query.q) ?? "").trim().slice(0, 100);
  const fromValue = (firstValue(query.from) ?? "").trim();
  const toValue = (firstValue(query.to) ?? "").trim();
  const from = parseDateBound(fromValue, false);
  const to = parseDateBound(toValue, true);

  return {
    search,
    from: from ? fromValue : "",
    to: to ? toValue : "",
    filters: { search: search || undefined, from, to },
  };
}

export function buildLeaderboardQueryString(
  filters: ParsedLeaderboardFilters,
  extra: Record<string, number | undefined> = {},
) {
  const params = new URLSearchParams();
  if (filters.search) params.set("q", filters.search);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  for (const [key, value] of Object.entries(extra)) {
    if (value !== undefined) params.set(key, String(value));
  }
  return params.toString();
}

export function escapeCsvValue(value: string | number | null | undefined) {
  const text = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function toCsv(header: string[], rows: (string | number | null)[][]) {
  return [header, ...rows]
    .map((row) => row.map(escapeCsvValue).join(","))
    .join("\r\n");
}
