import { z } from "zod";

const n = (v: number | bigint) => Number(v).toLocaleString("pt-BR");

z.config(z.locales.ptBR());
z.config({
  customError: (iss) => {
    if (iss.code === "too_big" && iss.origin === "string") {
      const len = typeof iss.input === "string" ? iss.input.length : null;
      return len === null ? `Texto longo demais: o máximo é ${n(iss.maximum)} caracteres.` : `Texto longo demais: ${n(len)} caracteres, o máximo é ${n(iss.maximum)}.`;
    }
    if (iss.code === "too_small" && iss.origin === "string") return `Texto curto demais: escreva pelo menos ${n(iss.minimum)} caracteres.`;
    if (iss.code === "too_big" && iss.origin === "array") return `Itens demais: o máximo é ${n(iss.maximum)}.`;
    return undefined;
  },
});

export { z };
