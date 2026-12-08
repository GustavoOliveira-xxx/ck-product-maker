import type { Db } from "../db/driver";
import type { AssetRecord, ProjectSpec } from "../../shared/schema";
import { nowIso, slugify, uid } from "../../shared/ids";
import { sha256 } from "../crypto";
import { badRequest, notFound } from "../errors";

export const assetKinds = ["logo", "reference", "character", "mascot", "inspiration", "brand-principal", "brand-mono", "brand-light", "brand-dark", "brand-symbol", "brand-transparent", "brand-vinheta", "other"] as const;
export type AssetKind = (typeof assetKinds)[number];

const imageTypes = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"];
const videoTypes = ["video/mp4", "video/webm"];
const docTypes = ["application/pdf"];

export function allowedTypes(kind: AssetKind): string[] {
  if (kind === "brand-vinheta") return [...videoTypes, ...imageTypes.filter((t) => t !== "image/svg+xml")];
  if (kind === "reference" || kind === "inspiration") return [...imageTypes, ...docTypes];
  return imageTypes;
}

export function sizeLimit(kind: AssetKind, base: number): number {
  return kind === "brand-vinheta" ? Math.max(base, 60 * 1024 * 1024) : base;
}

export function sniffMime(buf: Buffer): string | null {
  const b = buf.subarray(0, 64);
  const hex = b.toString("hex");
  if (hex.startsWith("89504e470d0a1a0a")) return "image/png";
  if (hex.startsWith("ffd8ff")) return "image/jpeg";
  if (hex.startsWith("47494638")) return "image/gif";
  if (b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  if (b.subarray(0, 5).toString("ascii") === "%PDF-") return "application/pdf";
  if (hex.startsWith("1a45dfa3")) return "video/webm";
  if (b.subarray(4, 8).toString("ascii") === "ftyp") return "video/mp4";
  const head = buf.subarray(0, 2048).toString("utf8").replace(/^﻿/, "").trimStart().toLowerCase();
  if ((head.startsWith("<?xml") || head.startsWith("<svg") || head.startsWith("<!--")) && head.includes("<svg")) return "image/svg+xml";
  return null;
}

export function svgIsSafe(buf: Buffer): boolean {
  const s = buf.toString("utf8").toLowerCase();
  return !/<script|javascript:|on[a-z]+\s*=|<foreignobject|<iframe|<embed|<object/.test(s);
}

interface AssetRow {
  id: string;
  owner_id: string;
  project_id: string | null;
  kind: string;
  name: string;
  mime_type: string;
  size: number;
  label: string;
  notes: string;
  sha256: string;
  created_at: string;
}

const cols = "id, owner_id, project_id, kind, name, mime_type, size, label, notes, sha256, created_at";

export function toAsset(r: AssetRow): AssetRecord {
  return { id: r.id, projectId: r.project_id, kind: r.kind, name: r.name, mimeType: r.mime_type, size: Number(r.size), label: r.label, notes: r.notes, createdAt: r.created_at, url: `/api/assets/${r.id}/file` };
}

export async function listAssets(db: Db, ownerId: string, filter: { projectId?: string | null; kind?: string; library?: boolean } = {}): Promise<AssetRecord[]> {
  const params: string[] = [ownerId];
  let where = "owner_id = ?";
  if (filter.library) where += " AND project_id IS NULL";
  else if (filter.projectId) {
    where += " AND project_id = ?";
    params.push(filter.projectId);
  }
  if (filter.kind) {
    where += " AND kind = ?";
    params.push(filter.kind);
  }
  const rows = await db.all<AssetRow>(`SELECT ${cols} FROM assets WHERE ${where} ORDER BY created_at DESC`, params);
  return rows.map(toAsset);
}

export async function getAssetMeta(db: Db, ownerId: string, id: string): Promise<AssetRecord> {
  const r = await db.get<AssetRow>(`SELECT ${cols} FROM assets WHERE id = ? AND owner_id = ?`, [id, ownerId]);
  if (!r) throw notFound("Arquivo não encontrado.");
  return toAsset(r);
}

export async function getAssetContent(db: Db, ownerId: string, id: string): Promise<{ meta: AssetRecord; content: Buffer; hash: string }> {
  const r = await db.get<AssetRow & { content: Buffer }>("SELECT * FROM assets WHERE id = ? AND owner_id = ?", [id, ownerId]);
  if (!r) throw notFound("Arquivo não encontrado.");
  return { meta: toAsset(r), content: Buffer.isBuffer(r.content) ? r.content : Buffer.from(r.content as unknown as Uint8Array), hash: r.sha256 };
}

export async function createAsset(db: Db, ownerId: string, input: { projectId: string | null; kind: AssetKind; name: string; content: Buffer; label: string; notes: string; declaredMime: string; maxBytes: number }): Promise<AssetRecord> {
  if (!input.content.length) throw badRequest("Arquivo vazio.");
  const limit = sizeLimit(input.kind, input.maxBytes);
  if (input.content.length > limit) throw badRequest(`Arquivo acima do limite de ${Math.round(limit / 1024 / 1024)} MB.`);
  const mime = sniffMime(input.content);
  const allowed = allowedTypes(input.kind);
  if (!mime || !allowed.includes(mime)) throw badRequest(`Tipo de arquivo não permitido para esta categoria. Aceitos: ${allowed.map((t) => t.split("/")[1].replace("svg+xml", "svg")).join(", ")}.`);
  if (mime === "image/svg+xml" && !svgIsSafe(input.content)) throw badRequest("SVG recusado: contém scripts ou elementos ativos.");
  const ext = mime === "image/svg+xml" ? "svg" : mime === "image/jpeg" ? "jpg" : mime.split("/")[1];
  const base = slugify(input.name.replace(/\.[a-z0-9]+$/i, "")) || "arquivo";
  const name = `${base}.${ext}`.slice(0, 160);
  const id = uid("ast");
  await db.run("INSERT INTO assets (id, owner_id, project_id, kind, name, mime_type, size, label, notes, sha256, content, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", [id, ownerId, input.projectId, input.kind, name, mime, input.content.length, input.label.slice(0, 200), input.notes.slice(0, 2000), sha256(input.content), input.content, nowIso()]);
  return getAssetMeta(db, ownerId, id);
}

export async function updateAsset(db: Db, ownerId: string, id: string, patch: { label?: string; notes?: string; kind?: AssetKind }): Promise<AssetRecord> {
  const cur = await getAssetMeta(db, ownerId, id);
  await db.run("UPDATE assets SET label = ?, notes = ?, kind = ? WHERE id = ? AND owner_id = ?", [(patch.label ?? cur.label).slice(0, 200), (patch.notes ?? cur.notes).slice(0, 2000), patch.kind ?? cur.kind, id, ownerId]);
  return getAssetMeta(db, ownerId, id);
}

export async function deleteAsset(db: Db, ownerId: string, id: string): Promise<void> {
  const r = await db.run("DELETE FROM assets WHERE id = ? AND owner_id = ?", [id, ownerId]);
  if (!r.changes) throw notFound("Arquivo não encontrado.");
}

export function referencedAssetIds(spec: ProjectSpec): string[] {
  const id = spec.identity;
  return [...new Set([...id.logoAssetIds, ...id.referenceAssetIds, ...id.characters.flatMap((c) => c.referenceAssetIds)])];
}

export function referencePath(a: AssetRecord, index: number): string {
  const prefix = a.kind.startsWith("brand-") ? "brand" : a.kind;
  return `identity/references/${String(index + 1).padStart(2, "0")}-${prefix}-${a.name}`;
}

export async function docAssets(db: Db, ownerId: string, spec: ProjectSpec) {
  const ids = referencedAssetIds(spec);
  if (!ids.length) return [];
  const rows = await db.all<AssetRow>(`SELECT ${cols} FROM assets WHERE owner_id = ? AND id IN (${ids.map(() => "?").join(",")})`, [ownerId, ...ids]);
  const order = new Map(ids.map((x, i) => [x, i]));
  return rows
    .map(toAsset)
    .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
    .map((a, i) => ({ id: a.id, name: a.name, kind: a.kind, label: a.label, notes: a.notes, path: referencePath(a, i), mimeType: a.mimeType }));
}
