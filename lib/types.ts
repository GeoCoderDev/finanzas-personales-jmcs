export type TxType = "ingreso" | "egreso";
export const TAGS = ["planificado", "impulsivo", "imprevisto", "emergencia"] as const;
export type Tag = (typeof TAGS)[number];
export type Source = "manual" | "voz" | "texto" | "boleta" | "excel";

export interface Category { id: number; name: string; type: TxType; budget: number | null; isSavings: boolean; archived: boolean }
/** Los montos siempre van en céntimos. */
export interface Tx { id: number; date: string; type: TxType; categoryId: number; concept: string; amount: number; note: string; tag: Tag; source: Source }
export interface Goal { id: number; name: string; target: number; targetDate: string | null }
export interface Contribution { id: number; goalId: number; date: string; amount: number }
export interface Recurring { id: number; concept: string; categoryId: number; amount: number; day: number }
export interface Widget { id: string; visible: boolean; wide: boolean }
export interface Settings { initialBalance: number; smallExpense: number; dashboard: Widget[] }
export interface AppState {
  today: string;
  aiEnabled: boolean;
  categories: Category[];
  transactions: Tx[];
  goals: Goal[];
  contributions: Contribution[];
  recurring: Recurring[];
  settings: Settings;
}
/** Movimiento propuesto por la IA, antes de guardarse. */
export interface Draft {
  date: string; type: TxType; categoryId: number; concept: string; amount: number;
  note: string; tag: Tag; matched: boolean; doubt: string; duplicate: boolean;
}
