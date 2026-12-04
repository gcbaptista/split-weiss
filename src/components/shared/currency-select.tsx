"use client";
import { useTranslations } from "next-intl";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CURRENCIES, CURRENCY_NAMES } from "@/lib/currency/constants";

interface CurrencySelectProps extends Pick<
  React.ComponentProps<"button">,
  "id" | "aria-invalid" | "aria-describedby"
> {
  value: string;
  onChange: (v: string) => void;
}

/** When there's no linked <label> (no `id`), the trigger is named "Currency". */
export function CurrencySelect({ value, onChange, ...triggerProps }: CurrencySelectProps) {
  const t = useTranslations("common");
  return (
    <Select value={value} onValueChange={(v) => v !== null && onChange(v)}>
      <SelectTrigger
        {...triggerProps}
        aria-label={triggerProps.id ? undefined : t("currency")}
        className="w-28"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="max-h-60">
        {CURRENCIES.map((c) => (
          <SelectItem key={c} value={c}>
            {c} {CURRENCY_NAMES[c] ? `· ${CURRENCY_NAMES[c]}` : ""}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
