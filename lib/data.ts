import { db } from "./db";
import { todayIn } from "./format";
import type { AppState, Category, Settings, Tx } from "./types";

export const timeZone = () => process.env.APP_TIMEZONE || "America/Lima";
export const DEFAULT_SETTINGS: Settings = { initialBalance: 0, smallExpense: 1000, dashboard: [], caps: {}, tags: [] };

/** Etiquetas que creó el usuario (las base no se guardan). */
export async function customTags(): Promise<string[]> {
  const r = await db().query(`SELECT value FROM settings WHERE key = 'tags'`);
  return Array.isArray(r.rows[0]?.value) ? r.rows[0].value.filter((t: unknown) => typeof t === "string") : [];
}

export async function customRules(): Promise<import("./types").Rule[]> {
  const r = await db().query(`SELECT value FROM settings WHERE key = 'rules'`);
  return Array.isArray(r.rows[0]?.value) ? r.rows[0].value : [];
}

export async function categories(): Promise<Category[]> {
  const r = await db().query(`SELECT id, name, type, budget_cents AS budget, is_savings AS "isSavings", archived FROM categories ORDER BY type, id`);
  return r.rows;
}
export async function transactions(): Promise<Tx[]> {
  const r = await db().query(`SELECT id, date, type, category_id AS "categoryId", concept, amount_cents AS amount, note, tag, source FROM transactions ORDER BY date DESC, id DESC`);
  return r.rows;
}

export async function loadState(): Promise<AppState> {
  const q = async (sql: string) => (await db().query(sql)).rows;
  const [cats, txs, goals, contributions, recurring, settings] = await Promise.all([
    categories(),
    transactions(),
    q(`SELECT id, name, kind, target_cents AS target, target_date AS "targetDate" FROM goals ORDER BY id`),
    q(`SELECT id, goal_id AS "goalId", date, amount_cents AS amount FROM contributions ORDER BY date DESC, id DESC`),
    q(`SELECT id, concept, category_id AS "categoryId", amount_cents AS amount, day_of_month AS day FROM recurring ORDER BY day_of_month`),
    q(`SELECT key, value FROM settings`),
  ]);
  return {
    today: todayIn(timeZone()),
    aiEnabled: !!process.env.GEMINI_API_KEY,
    categories: cats, transactions: txs, goals, contributions, recurring,
    settings: { ...DEFAULT_SETTINGS, ...Object.fromEntries(settings.map((s) => [s.key, s.value])) },
  };
}
