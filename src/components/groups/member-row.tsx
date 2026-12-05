"use client";
import { Check, History, MoreVertical, Pencil, Trash2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import type { MemberSummary } from "@/types/database";

interface MemberRowProps {
  member: MemberSummary;
  isMe: boolean;
  /** Resolves to true when the rename was saved. */
  onRename: (name: string) => Promise<boolean>;
  onShowHistory: () => void;
  onRemove: () => void;
}

export function MemberRow({ member, isMe, onRename, onShowHistory, onRemove }: MemberRowProps) {
  const t = useTranslations("settings");
  const tc = useTranslations("common");
  const [draft, setDraft] = useState<string | null>(null);
  const isEditing = draft !== null;

  async function save() {
    if (draft === null) return;
    if (!draft.trim() || draft.trim() === member.name) {
      setDraft(null);
      return;
    }
    if (await onRename(draft)) setDraft(null);
  }

  return (
    <li className="flex items-center gap-4 rounded-lg border p-4">
      <Avatar className="h-10 w-10 shrink-0">
        <AvatarFallback>{(draft ?? member.name)[0]?.toUpperCase() ?? "?"}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        {isEditing ? (
          <Input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void save();
              if (e.key === "Escape") setDraft(null);
            }}
            aria-label={t("actionEdit")}
            className="h-8 text-sm"
          />
        ) : (
          <p className="text-sm font-medium truncate">
            {member.name}
            {isMe && <span className="text-muted-foreground font-normal"> {t("youLabel")}</span>}
          </p>
        )}
      </div>
      {isEditing ? (
        <div className="flex gap-1 shrink-0">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => void save()}
            disabled={!draft.trim()}
            aria-label={tc("save")}
          >
            <Check className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setDraft(null)}
            aria-label={tc("cancel")}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      ) : (
        <MemberActionsMenu
          onEdit={() => setDraft(member.name)}
          onShowHistory={onShowHistory}
          onRemove={onRemove}
        />
      )}
    </li>
  );
}

function MemberActionsMenu({
  onEdit,
  onShowHistory,
  onRemove,
}: {
  onEdit: () => void;
  onShowHistory: () => void;
  onRemove: () => void;
}) {
  const t = useTranslations("settings");
  const tc = useTranslations("common");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
            aria-label={t("memberActions")}
          />
        }
      >
        <MoreVertical className="h-4 w-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem onClick={onEdit}>
          <Pencil />
          {t("actionEdit")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onShowHistory}>
          <History />
          {t("actionHistory")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem destructive onClick={onRemove}>
          <Trash2 />
          {tc("delete")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
