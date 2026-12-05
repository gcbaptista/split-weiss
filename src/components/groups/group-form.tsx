"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import { useForm, useFormContext } from "react-hook-form";
import { toast } from "sonner";

import { createGroup } from "@/app/actions/group.actions";
import { CurrencySelect } from "@/components/shared/currency-select";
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
import { DEFAULT_CURRENCY } from "@/lib/currency/constants";
import { type CreateGroupInput, createGroupSchema } from "@/lib/validations/group.schema";

export function GroupForm() {
  const t = useTranslations("groupForm");
  const router = useRouter();
  const form = useForm<CreateGroupInput>({
    resolver: zodResolver(createGroupSchema),
    defaultValues: {
      creatorName: "",
      name: "",
      currency: DEFAULT_CURRENCY,
      emoji: "",
      password: "",
    },
  });

  async function onSubmit(data: CreateGroupInput) {
    const result = await createGroup(data);
    if (!result.data) {
      toast.error(result.error);
      return;
    }
    toast.success(t("groupCreated"));
    router.push(`/groups/${result.data.id}`);
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <TextField
          name="creatorName"
          label={t("yourName")}
          placeholder={t("yourNamePlaceholder")}
          autoComplete="name"
        />
        <TextField
          name="name"
          label={t("groupName")}
          placeholder={t("groupNamePlaceholder")}
          autoComplete="organization"
        />
        <TextField
          name="emoji"
          label={t("emoji")}
          placeholder={t("emojiPlaceholder")}
          maxLength={4}
        />
        <FormField
          control={form.control}
          name="currency"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("defaultCurrency")}</FormLabel>
              <FormControl>
                <CurrencySelect value={field.value} onChange={field.onChange} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <TextField
          name="password"
          type="password"
          label={t("password")}
          placeholder={t("passwordPlaceholder")}
          hint={t("passwordHint")}
          autoComplete="new-password"
        />
        <Button type="submit" disabled={form.formState.isSubmitting} className="w-full">
          {form.formState.isSubmitting ? t("creating") : t("createGroup")}
        </Button>
      </form>
    </Form>
  );
}

type TextFieldProps = {
  name: "creatorName" | "name" | "emoji" | "password";
  label: string;
  hint?: string;
} & Omit<ComponentProps<typeof Input>, "name">;

function TextField({ name, label, hint, ...inputProps }: TextFieldProps) {
  const { control } = useFormContext<CreateGroupInput>();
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
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </FormItem>
      )}
    />
  );
}
