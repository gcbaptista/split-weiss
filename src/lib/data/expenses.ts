import "server-only";

import { db } from "@/lib/db";
import { canAccessGroup } from "@/lib/group-access";
import { memberSelect } from "@/lib/prisma-selects";
import type { ExpenseBreakdownClient, ExpenseWithSplitsClient } from "@/types/database";

// Data Access Layer for expenses: server-only reads used by Server Components.
// Kept out of "use server" files so they aren't exposed as public endpoints.

export async function getGroupExpenses(groupId: string): Promise<ExpenseWithSplitsClient[]> {
  if (!(await canAccessGroup(groupId))) {
    return [];
  }

  const expenses = await db.expense.findMany({
    where: { groupId },
    include: {
      splits: { include: { user: { select: memberSelect } } },
      payer: { select: memberSelect },
    },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }],
  });

  // Convert Decimal to string for Client Components
  return expenses.map((e) => ({
    ...e,
    amount: e.amount.toString(),
    splits: e.splits.map((s) => ({
      ...s,
      amount: s.amount.toString(),
      percentage: s.percentage?.toString() ?? null,
    })),
  }));
}

export async function getGroupExpensesForCalculation(groupId: string) {
  if (!(await canAccessGroup(groupId))) {
    return [];
  }

  return db.expense.findMany({
    where: { groupId, excludeFromBalances: false },
    select: {
      payerId: true,
      currency: true,
      date: true,
      amount: true,
      splits: {
        select: {
          userId: true,
          amount: true,
        },
      },
    },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }],
  });
}

export async function getGroupExpensesForBreakdown(
  groupId: string
): Promise<ExpenseBreakdownClient[]> {
  if (!(await canAccessGroup(groupId))) {
    return [];
  }

  const expenses = await db.expense.findMany({
    where: { groupId, excludeFromBalances: false },
    select: {
      id: true,
      title: true,
      payerId: true,
      currency: true,
      date: true,
      amount: true,
      payer: { select: memberSelect },
      splits: {
        select: {
          userId: true,
          amount: true,
        },
      },
    },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }],
  });

  return expenses.map((expense) => ({
    ...expense,
    amount: expense.amount.toString(),
    splits: expense.splits.map((split) => ({
      ...split,
      amount: split.amount.toString(),
    })),
  }));
}
