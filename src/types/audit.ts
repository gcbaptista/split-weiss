export type SplitMode = "PERCENTAGE" | "LOCK";

export type ExpenseSplitSnapshot = {
  userId: string;
  userName: string;
  amount: string;
  percentage: string | null;
  isLocked: boolean;
};

export type ExpenseStateSnapshot = {
  title: string;
  amount: string;
  currency: string;
  splitMode: SplitMode;
  /** Absent in snapshots written before this field existed */
  excludeFromBalances?: boolean;
  date: string;
  payerId: string;
  payerName: string;
  splits: ExpenseSplitSnapshot[];
};

/** A single field change: what it was → what it became */
export type FieldChange<T = string> = {
  from: T;
  to: T;
};

/** Delta for an UPDATE: only the fields that actually changed */
export type ExpenseDelta = {
  title?: FieldChange;
  amount?: FieldChange;
  currency?: FieldChange;
  splitMode?: FieldChange<SplitMode>;
  excludeFromBalances?: FieldChange<boolean>;
  date?: FieldChange;
  payerId?: FieldChange;
  payerName?: FieldChange;
  /** If splits changed at all, store old and new arrays in full */
  splits?: FieldChange<ExpenseSplitSnapshot[]>;
};

export type ExpenseSnapshot =
  | { action: "CREATED" }
  | { action: "UPDATED"; delta: ExpenseDelta }
  | { action: "DELETED"; state: ExpenseStateSnapshot }
  | { action: "REVERTED"; delta: ExpenseDelta };

export interface ExpenseAuditLogEntry {
  id: string;
  originalExpenseId: string;
  expenseId: string | null;
  groupId: string;
  action: "CREATED" | "UPDATED" | "DELETED" | "REVERTED";
  snapshot: ExpenseSnapshot;
  createdAt: Date;
  actor: { id: string; name: string } | null;
  expense?: { title: string } | null;
}
