import type { LocalDb } from "./db";

const toB64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};

const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export class Vault {
  private key: Promise<CryptoKey> | null = null;

  constructor(private db: LocalDb) {}

  private getKey(): Promise<CryptoKey> {
    if (!this.key) {
      this.key = (async () => {
        const meta = this.db.table<{ key: CryptoKey }>("meta");
        const existing = await meta.get("vault");
        if (existing?.key) return existing.key;
        const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
        await meta.put({ key }, "vault");
        return key;
      })();
    }
    return this.key;
  }

  async encrypt(plain: string): Promise<string> {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await this.getKey(), new TextEncoder().encode(plain));
    return `v1.${toB64(iv)}.${toB64(data)}`;
  }

  async decrypt(token: string): Promise<string> {
    const [v, iv, data] = token.split(".");
    if (v !== "v1" || !iv || !data) throw new Error("Formato de chave inválido.");
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(iv) }, await this.getKey(), fromB64(data));
    return new TextDecoder().decode(plain);
  }
}

export function maskKey(key: string): string {
  if (!key) return "";
  return key.length <= 8 ? "••••" : `${key.slice(0, 4)}••••${key.slice(-4)}`;
}

export async function sha256Hex(data: Uint8Array): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", data as BufferSource);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
