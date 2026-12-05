"use client";

import { Eye, EyeOff, Lock, LockOpen } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { toast } from "sonner";

import { updateGroupPassword } from "@/app/actions/group.actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MIN_PASSWORD_LENGTH } from "@/lib/validations/group.schema";

interface GroupPasswordSettingsProps {
  groupId: string;
  hasPassword: boolean;
}

export function GroupPasswordSettings({ groupId, hasPassword }: GroupPasswordSettingsProps) {
  const t = useTranslations("settings");
  const tc = useTranslations("common");
  const [password, setPassword] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const isValid = password.length >= MIN_PASSWORD_LENGTH;

  /** Sets the password, or removes it with `null`. The page re-renders with the new state. */
  async function save(newPassword: string | null) {
    setIsSaving(true);
    const result = await updateGroupPassword(groupId, { password: newPassword });
    setIsSaving(false);
    if (result.error) {
      toast.error(result.error);
      return;
    }
    toast.success(newPassword ? t("passwordSaved") : t("passwordRemoved"));
    setPassword("");
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm">
        {hasPassword ? (
          <Lock className="h-4 w-4 text-green-800 dark:text-green-400" />
        ) : (
          <LockOpen className="h-4 w-4 text-muted-foreground" />
        )}
        <span className="font-medium">{hasPassword ? t("passwordRequired") : t("noPassword")}</span>
      </div>

      <PasswordField
        label={hasPassword ? t("changePassword") : t("addPassword")}
        placeholder={hasPassword ? t("newPasswordPlaceholder") : t("passwordPlaceholder")}
        hint={hasPassword ? t("changePasswordHint") : t("addPasswordHint")}
        value={password}
        onChange={setPassword}
      />

      <div className="flex gap-2">
        <Button onClick={() => save(password)} disabled={!isValid || isSaving} size="sm">
          {isSaving ? tc("saving") : hasPassword ? t("savePassword") : t("addPassword")}
        </Button>
        {hasPassword && (
          <Button onClick={() => save(null)} disabled={isSaving} variant="outline" size="sm">
            {t("removePassword")}
          </Button>
        )}
      </div>
    </div>
  );
}

function PasswordField({
  label,
  placeholder,
  hint,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const t = useTranslations("settings");
  const id = useId();
  const [isVisible, setIsVisible] = useState(false);

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={isVisible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete="new-password"
          maxLength={100}
        />
        <button
          type="button"
          onClick={() => setIsVisible((v) => !v)}
          aria-label={isVisible ? t("hidePassword") : t("showPassword")}
          aria-pressed={isVisible}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
        >
          {isVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}
