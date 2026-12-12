import { describe, expect, it, vi } from "vitest";
import { withFallback } from "@/lib/gemini";

const fail = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status });
const opts = { models: ["a", "b", "c"], budgetMs: 48000, retryDelayMs: 0, sleep: async () => {}, now: () => 0 };

describe("withFallback", () => {
  it("reintenta una vez el mismo modelo ante 503 y se recupera", async () => {
    const call = vi.fn().mockRejectedValueOnce(fail(503)).mockResolvedValueOnce("ok");
    expect(await withFallback(call, opts)).toBe("ok");
    expect(call.mock.calls.map((c) => c[0])).toEqual(["a", "a"]);
  });
  it("pasa al modelo de respaldo cuando el principal sigue saturado", async () => {
    const call = vi.fn(async (m: string) => { if (m === "a") throw fail(503); return `de ${m}`; });
    expect(await withFallback(call, opts)).toBe("de b");
    expect(call.mock.calls.map((c) => c[0])).toEqual(["a", "a", "b"]);
  });
  it("ante 429 o timeout salta directo al siguiente modelo, sin reintentar", async () => {
    const call = vi.fn(async (m: string) => { if (m === "a") throw fail(429); if (m === "b") throw new Error("timeout"); return "c ok"; });
    expect(await withFallback(call, opts)).toBe("c ok");
    expect(call.mock.calls.map((c) => c[0])).toEqual(["a", "b", "c"]);
  });
  it("salta un modelo de respaldo que no existe (404)", async () => {
    const call = vi.fn(async (m: string) => { if (m === "a") throw fail(503); if (m === "b") throw fail(404); return "c ok"; });
    expect(await withFallback(call, opts)).toBe("c ok");
  });
  it("corta de inmediato con errores de clave (401/403) y 400 del modelo principal", async () => {
    for (const s of [401, 403, 400]) {
      const call = vi.fn().mockRejectedValue(fail(s));
      await expect(withFallback(call, opts)).rejects.toMatchObject({ status: s });
      expect(call).toHaveBeenCalledTimes(1);
    }
  });
  it("si todos fallan, lanza el último error", async () => {
    const call = vi.fn().mockRejectedValue(fail(503));
    await expect(withFallback(call, opts)).rejects.toMatchObject({ status: 503 });
    expect(call).toHaveBeenCalledTimes(6);
  });
  it("respeta el presupuesto de tiempo y reparte el timeout entre modelos", async () => {
    let t = 0;
    const timeouts: number[] = [];
    const call = vi.fn(async (_m: string, timeout: number) => { timeouts.push(timeout); t += timeout; throw new Error("timeout"); });
    await expect(withFallback(call, { ...opts, now: () => t })).rejects.toThrow("timeout");
    expect(timeouts).toEqual([16000, 16000, 16000]);
    expect(t).toBeLessThanOrEqual(48000);
  });
});
<<<<<<< HEAD
=======

import { modelChain, pickModels } from "@/lib/gemini";

describe("modelos vigentes", () => {
  it("los respaldos por defecto ya no incluyen modelos 2.5 retirados", () => {
    expect(modelChain({} as NodeJS.ProcessEnv)).toEqual(["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-3.1-flash-lite"]);
  });
  it("descubre modelos de texto estables, del más nuevo al más viejo, sin preview/tts/imagen", () => {
    const list = ["gemini-3.1-flash-lite", "gemini-3.8-flash", "gemini-3.8-flash-tts", "gemini-3.5-flash-lite", "gemini-3.1-flash-image", "gemini-3.1-pro-preview", "gemini-2.5-flash", "text-embedding-005", "gemini-3.6-flash"]
      .map((n) => ({ name: `models/${n}`, supportedActions: n.includes("embedding") ? ["embedContent"] : ["generateContent"] }));
    expect(pickModels(list, ["gemini-3.5-flash-lite"])).toEqual(["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.1-flash-lite"]);
  });
});
>>>>>>> 9763dea (Se agregan funcionalidades de modificacion de movimientos por ia)
