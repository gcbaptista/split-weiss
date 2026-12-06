"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { type ComponentProps, useState } from "react";
import { useForm, useFormContext, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { createExpense, updateExpense } from "@/app/actions/expense.actions";
import { AmountInput } from "@/components/shared/amount-input";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useGroupContext } from "@/contexts/group-context";
import { useSplitInputs } from "@/hooks/use-split-inputs";
import { getLastCurrency, setLastCurrency } from "@/lib/currency/last-currency";
import { dayKey, todayLocalDate } from "@/lib/dates";
import { type CreateExpenseInput, createExpenseSchema } from "@/lib/validations/expense.schema";
import type { ExpenseWithSplitsClient, MemberSummary } from "@/types/database";

import { SplitEditor } from "./split-editor";

interface ExpenseFormProps {
  onSuccess?: () => void;
  expenseId?: string | undefined;
  initialExpense?: ExpenseWithSplitsClient | undefined;
}

/** Form values for a new expense, or for editing or duplicating `initialExpense`. */
function initialValues({
  groupId,
  currency,
  defaultPayerId,
  initialExpense,
}: {
  groupId: string;
  currency: string;
  defaultPayerId: string;
  initialExpense: ExpenseWithSplitsClient | undefined;
}): CreateExpenseInput {
  if (!initialExpense) {
    return {
      groupId,
      title: "",
      amount: "",
      currency,
      splitMode: "LOCK",
      excludeFromBalances: false,
      payerId: defaultPayerId,
      date: todayLocalDate(),
      splits: [],
    };
  }
  return {
    groupId,
    title: initialExpense.title,
    amount: initialExpense.amount,
    currency,
    splitMode: initialExpense.splitMode,
    excludeFromBalances: initialExpense.excludeFromBalances,
    payerId: initialExpense.payerId,
    date: dayKey(initialExpense.date),
    splits: [],
  };
}

export function ExpenseForm({ onSuccess, expenseId, initialExpense }: ExpenseFormProps) {
  const { groupId, members, groupCurrency, defaultPayerId } = useGroupContext();
  const t = useTranslations("expenses");
  const [currency, setCurrency] = useState<string>(
    () => initialExpense?.currency ?? getLastCurrency(groupId) ?? groupCurrency
  );
  const form = useForm<CreateExpenseInput>({
    resolver: zodResolver(createExpenseSchema),
    defaultValues: initialValues({ groupId, currency, defaultPayerId, initialExpense }),
  });

  const watchAmount = useWatch({ control: form.control, name: "amount" });
  const { splitMode, splitInputs, splits, splitError, ...splitActions } = useSplitInputs({
    members,
    initialExpense,
    amount: watchAmount,
    errorMessage: t("includeAtLeastOne"),
    genericErrorMessage: t("splitError"),
  });

  async function onSubmit(data: CreateExpenseInput) {
    if (!splits) {
      toast.error(splitError ?? t("invalidSplit"));
      return;
    }
    const splitData = splits.map((s) => ({
      userId: s.userId,
      amount: s.amount.toFixed(2),
      percentage: s.percentage?.toString(),
      isLocked: s.isLocked,
    }));
    const payload = { ...data, currency, splitMode, splits: splitData };
    const result = expenseId
      ? await updateExpense(expenseId, payload)
      : await createExpense(payload);
    if (result.error) {
      toast.error(result.error);
      return;
    }
    setLastCurrency(groupId, currency);
    toast.success(expenseId ? t("expenseUpdated") : t("expenseAdded"));
    onSuccess?.();
  }

  const isEditing = expenseId !== undefined;
  const submitLabel = form.formState.isSubmitting
    ? t(isEditing ? "savingExpense" : "addingExpense")
    : t(isEditing ? "saveChanges" : "addExpense");

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
        <TextField
          name="title"
          label={t("description")}
          placeholder={t("descriptionPlaceholder")}
        />
        <AmountField
          currency={currency}
          onCurrencyChange={setCurrency}
          groupCurrency={groupCurrency}
        />
        <TextField name="date" type="date" label={t("date")} />
        <PayerField members={members} />

        <SplitEditor
          members={members}
          splitMode={splitMode}
          splitInputs={splitInputs}
          actions={splitActions}
          splits={splits}
          splitError={splitError}
          currency={currency}
          hasAmount={!!watchAmount}
        />
        <ExcludeFromBalancesField />
        <Button type="submit" disabled={form.formState.isSubmitting} className="w-full">
          {submitLabel}
        </Button>
      </form>
    </Form>
  );
}

function PayerField({ members }: { members: MemberSummary[] }) {
  const t = useTranslations("expenses");
  const { control } = useFormContext<CreateExpenseInput>();
  return (
    <FormField
      control={control}
      name="payerId"
      render={({ field }) => (
        <FormItem>
          <FormLabel>{t("paidBy")}</FormLabel>
          <Select value={field.value} onValueChange={field.onChange}>
            <FormControl>
              <SelectTrigger>
                <SelectValue>
                  {members.find((m) => m.id === field.value)?.name ?? t("selectMember")}
                </SelectValue>
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {members.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormItem>
      )}
    />
  );
}

function ExcludeFromBalancesField() {
  const t = useTranslations("expenses");
  const { control } = useFormContext<CreateExpenseInput>();
  return (
    <FormField
      control={control}
      name="excludeFromBalances"
      render={({ field }) => (
        <FormItem className="flex items-center justify-between gap-3 rounded-lg border p-3">
          <div className="space-y-0.5">
            <FormLabel>{t("excludeFromBalances")}</FormLabel>
            <p className="text-xs text-muted-foreground">{t("excludeFromBalancesHint")}</p>
          </div>
          <FormControl>
            <Switch checked={field.value} onCheckedChange={field.onChange} />
          </FormControl>
        </FormItem>
      )}
    />
  );
}

function AmountField({
  currency,
  onCurrencyChange,
  groupCurrency,
}: {
  currency: string;
  onCurrencyChange: (currency: string) => void;
  groupCurrency: string;
}) {
  const t = useTranslations("expenses");
  const { control, setValue } = useFormContext<CreateExpenseInput>();
  const amount = useWatch({ control, name: "amount" });
  return (
    <FormField
      control={control}
      name="amount"
      render={() => (
        <FormItem>
          <FormLabel>{t("amount")}</FormLabel>
          <FormControl>
            <AmountInput
              value={amount}
              onChange={(v) => setValue("amount", v)}
              currency={currency}
              onCurrencyChange={onCurrencyChange}
            />
          </FormControl>
          {currency !== groupCurrency && (
            <p className="text-xs text-yellow-700 dark:text-yellow-300">
              ⚠️ {t("foreignCurrencyWarning")}
            </p>
          )}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function TextField({
  name,
  label,
  ...inputProps
}: { name: "title" | "date"; label: string } & Omit<ComponentProps<typeof Input>, "name">) {
  const { control } = useFormContext<CreateExpenseInput>();
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input {...inputProps} {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
