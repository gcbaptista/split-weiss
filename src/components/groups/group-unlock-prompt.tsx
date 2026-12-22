"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { unlockGroup } from "@/app/actions/group.actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { errorKey } from "@/lib/validations/common";

const passwordSchema = z.object({
  password: z.string().min(1, errorKey("passwordRequired")),
});

type PasswordFormData = z.infer<typeof passwordSchema>;

export function GroupUnlockPrompt({ groupId }: { groupId: string }) {
  const t = useTranslations("unlock");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const form = useForm<PasswordFormData>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: "" },
  });

  async function onSubmit(data: PasswordFormData) {
    setIsSubmitting(true);

    try {
      const result = await unlockGroup({ groupId, password: data.password });

      if (result.error) {
        toast.error(result.error);
        setIsSubmitting(false);
        return;
      }

      // The action sets the device cookie, which re-renders the route.
      toast.success(t("unlocked"));
    } catch {
      toast.error(t("couldNotOpen"));
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center py-8">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{t("enterPassword")}</CardTitle>
          <CardDescription>{t("lockedDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("password")}</FormLabel>
                    <FormControl>
                      <Input
                        type="password"
                        placeholder={t("passwordPlaceholder")}
                        autoComplete="current-password"
                        autoFocus
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <Button type="submit" disabled={isSubmitting} className="w-full">
                {isSubmitting ? t("checking") : t("unlock")}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
