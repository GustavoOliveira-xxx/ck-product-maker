import type { AssetRecord, AuditIssue, Identity, ProjectRecord, ProjectSummary, Severity, VersionSummary } from "../../shared/schema";
import type { PhaseProgress } from "../../shared/progress";

export type { AssetRecord, Identity, ProjectRecord, ProjectSummary, VersionSummary };

export interface User {
  id: string;
  name: string;
  email: string;
  role: "admin" | "member";
}

export interface AiStatus {
  available: boolean;
  enabled: boolean;
  provider: { id: string; label: string; provider: string; model: string; origin: "user" | "env" } | null;
}

export interface Dashboard {
  totals: { projects: number; pending: number; documents: number; avgProgress: number };
  byStatus: Record<string, number>;
  recent: ProjectSummary[];
  attention: ProjectSummary[];
  activity: Array<{ id: string; project_id: string | null; type: string; message: string; created_at: string }>;
  ai: AiStatus;
}

export interface DimensionInfo {
  id: string;
  label: string;
  group: string;
  required: boolean;
  state: "covered" | "pending" | "partial" | "open";
  count: number;
}

export interface ProjectResponse {
  project: ProjectRecord;
  phases?: PhaseProgress[];
  dimensions?: DimensionInfo[];
  engine?: "local" | "ai";
  warning?: string | null;
  report?: Record<string, unknown> | null;
}

export interface UiSettings {
  motion: "full" | "reduced" | "off";
  background: "aurora" | "particles" | "grid" | "minimal";
  three: boolean;
  density: "comfortable" | "compact";
}

export interface VinhetaSettings {
  enabled: boolean;
  source: "official" | "custom";
  frequency: "session" | "daily" | "always" | "never";
  durationMs: number;
  sound: boolean;
}

export interface ExportSettings {
  includeReferences: boolean;
  targets: string[];
}

export interface Settings {
  ui: UiSettings;
  vinheta: VinhetaSettings;
  export: ExportSettings;
  brand: { logos: Partial<Record<LogoVariant, string | null>>; vinhetaAssetId: string | null };
  limits: { maxUploadMb: number };
}

export type LogoVariant = "principal" | "mono" | "light" | "dark" | "symbol" | "transparent";

export interface Brand {
  official: { principal: string; principalPng: string; symbol: string; vinheta: string; emblem: string };
  logos: Record<LogoVariant, { source: "custom"; url: string; assetId: string } | null>;
  vinheta: { source: "official" } | { source: "custom"; url: string; mimeType: string; assetId: string };
}

export interface Meta {
  framework: string;
  documents: Array<{ key: string; path: string; title: string; group: string; phase?: string; description: string }>;
  agents: Record<string, { title: string; focus: string[] }>;
  deliveryTargets: Array<{ id: string; label: string; file: string; kind: string; note: string }>;
  templates: Array<{ id: string; name: string; tagline: string; description: string; productType: string; icon: string; modules: string[]; roles: string[]; features: number; requirements: number; entities: string[] }>;
  patterns: Array<{ id: string; name: string; category: string; description: string; module: string; requirements: number; features: string[]; entities: string[] }>;
}

export interface AuditResult {
  runAt: string;
  score: number;
  issues: AuditIssue[];
  counts: Record<Severity, number>;
  ready: boolean;
}

export interface DocListItem {
  key: string;
  path: string;
  title: string;
  edited: boolean;
  size: number;
  group?: string;
  description?: string;
}
