import type { LocalDb } from "../db";
import type { AssetRecord, ProjectSpec } from "../../shared/schema";
import { nowIso, slugify, uid } from "../../shared/ids";
import { sha256Hex } from "../vault";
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

const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, to));

export function sniffMime(buf: Uint8Array): string | null {
  const hex = [...buf.subarray(0, 16)].map((x) => x.toString(16).padStart(2, "0")).join("");
  if (hex.startsWith("89504e470d0a1a0a")) return "image/png";
  if (hex.startsWith("ffd8ff")) return "image/jpeg";
  if (hex.startsWith("47494638")) return "image/gif";
  if (ascii(buf, 0, 4) === "RIFF" && ascii(buf, 8, 12) === "WEBP") return "image/webp";
  if (ascii(buf, 0, 5) === "%PDF-") return "application/pdf";
  if (hex.startsWith("1a45dfa3")) return "video/webm";
  if (ascii(buf, 4, 8) === "ftyp") return "video/mp4";
  const head = new TextDecoder().decode(buf.subarray(0, 2048)).replace(/^﻿/, "").trimStart().toLowerCase();
  if ((head.startsWith("<?xml") || head.startsWith("<svg") || head.startsWith("<!--")) && head.includes("<svg")) return "image/svg+xml";
  return null;
}

export function svgIsSafe(buf: Uint8Array): boolean {
  const s = new TextDecoder().decode(buf).toLowerCase();
  return !/<script|javascript:|on[a-z]+\s*=|<foreignobject|<iframe|<embed|<object/.test(s);
}

export interface AssetRow {
  id: string;
  projectId: string | null;
  kind: string;
  name: string;
  mimeType: string;
  size: number;
  label: string;
  notes: string;
  sha256: string;
  createdAt: string;
}

export interface AssetDataRow {
  id: string;
  bytes: ArrayBuffer;
}

const metaTable = (db: LocalDb) => db.table<AssetRow>("assets");
const dataTable = (db: LocalDb) => db.table<AssetDataRow>("assetData");

const urlCache = new Map<string, string>();

async function assetUrl(db: LocalDb, r: AssetRow): Promise<string> {
  const key = `${r.id}:${r.sha256}`;
  const hit = urlCache.get(key);
  if (hit) return hit;
  const data = await dataTable(db).get(r.id);
  if (!data) return "";
  const url = URL.createObjectURL(new Blob([data.bytes], { type: r.mimeType }));
  urlCache.set(key, url);
  return url;
}

async function toAsset(db: LocalDb, r: AssetRow): Promise<AssetRecord> {
  return { id: r.id, projectId: r.projectId, kind: r.kind, name: r.name, mimeType: r.mimeType, size: r.size, label: r.label, notes: r.notes, createdAt: r.createdAt, url: await assetUrl(db, r) };
}

export async function listAssets(db: LocalDb, filter: { projectId?: string | null; kind?: string; library?: boolean } = {}): Promise<AssetRecord[]> {
  const rows = (await metaTable(db).all()).filter((r) => (filter.library ? r.projectId === null : filter.projectId ? r.projectId === filter.projectId : true) && (!filter.kind || r.kind === filter.kind));
  rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return Promise.all(rows.map((r) => toAsset(db, r)));
}

export async function getAssetMeta(db: LocalDb, id: string): Promise<AssetRecord> {
  const r = await metaTable(db).get(id);
  if (!r) throw notFound("Arquivo não encontrado.");
  return toAsset(db, r);
}

export async function getAssetContent(db: LocalDb, id: string): Promise<{ meta: AssetRecord; content: Uint8Array }> {
  const r = await metaTable(db).get(id);
  const d = await dataTable(db).get(id);
  if (!r || !d) throw notFound("Arquivo não encontrado.");
  return { meta: await toAsset(db, r), content: new Uint8Array(d.bytes) };
}

export async function createAsset(db: LocalDb, input: { projectId: string | null; kind: AssetKind; name: string; content: Uint8Array; label: string; notes: string; maxBytes: number; id?: string; createdAt?: string }): Promise<AssetRecord> {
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
  const id = input.id ?? uid("ast");
  const bytes = input.content.slice().buffer as ArrayBuffer;
  await dataTable(db).put({ id, bytes });
  await metaTable(db).put({ id, projectId: input.projectId, kind: input.kind, name, mimeType: mime, size: input.content.length, label: input.label.slice(0, 200), notes: input.notes.slice(0, 20000), sha256: await sha256Hex(input.content), createdAt: input.createdAt ?? nowIso() });
  return getAssetMeta(db, id);
}

export async function updateAsset(db: LocalDb, id: string, patch: { label?: string; notes?: string; kind?: AssetKind }): Promise<AssetRecord> {
  const cur = await metaTable(db).get(id);
  if (!cur) throw notFound("Arquivo não encontrado.");
  await metaTable(db).put({ ...cur, label: (patch.label ?? cur.label).slice(0, 200), notes: (patch.notes ?? cur.notes).slice(0, 20000), kind: patch.kind ?? cur.kind });
  return getAssetMeta(db, id);
}

export async function deleteAsset(db: LocalDb, id: string): Promise<void> {
  const cur = await metaTable(db).get(id);
  if (!cur) throw notFound("Arquivo não encontrado.");
  await metaTable(db).delete(id);
  await dataTable(db).delete(id);
  const key = `${cur.id}:${cur.sha256}`;
  const url = urlCache.get(key);
  if (url) URL.revokeObjectURL(url);
  urlCache.delete(key);
}

export function referencedAssetIds(spec: ProjectSpec): string[] {
  const id = spec.identity;
  return [...new Set([...id.logoAssetIds, ...id.referenceAssetIds, ...id.characters.flatMap((c) => c.referenceAssetIds)])];
}

export function referencePath(a: { kind: string; name: string }, index: number): string {
  const prefix = a.kind.startsWith("brand-") ? "brand" : a.kind;
  return `identity/references/${String(index + 1).padStart(2, "0")}-${prefix}-${a.name}`;
}

export async function docAssets(db: LocalDb, spec: ProjectSpec) {
  const ids = referencedAssetIds(spec);
  if (!ids.length) return [];
  const rows = (await metaTable(db).all()).filter((r) => ids.includes(r.id));
  const order = new Map(ids.map((x, i) => [x, i]));
  return rows
    .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
    .map((a, i) => ({ id: a.id, name: a.name, kind: a.kind, label: a.label, notes: a.notes, path: referencePath(a, i), mimeType: a.mimeType }));
}
