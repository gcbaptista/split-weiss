"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { addMember, removeMember, renameMember } from "@/app/actions/member.actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useGroupContext } from "@/contexts/group-context";
import type { MemberSummary } from "@/types/database";

import { MemberAuditSheet } from "./member-audit-sheet";
import { MemberRow } from "./member-row";

export function MemberList() {
  const { members, groupId, currentMemberId } = useGroupContext();
  const t = useTranslations("settings");
  const tc = useTranslations("common");
  const [name, setName] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [auditMember, setAuditMember] = useState<MemberSummary | null>(null);

  async function handleAdd() {
    setIsAdding(true);
    const result = await addMember({ groupId, name });
    setIsAdding(false);
    if (result.error) {
      toast.error(result.error);
      return;
    }
    toast.success(t("addedToGroup"));
    setName("");
  }

  async function handleRename(memberId: string, newName: string) {
    const result = await renameMember(groupId, memberId, newName);
    if (result.error) {
      toast.error(result.error);
      return false;
    }
    toast.success(t("nameUpdated"));
    return true;
  }

  async function handleRemove(memberId: string) {
    const result = await removeMember(groupId, memberId);
    if (result.error) {
      toast.error(result.error);
      return;
    }
    toast.success(t("removedFromGroup"));
  }

  return (
    <div className="space-y-4">
      <ul className="space-y-2">
        {members.map((m) => (
          <MemberRow
            key={m.id}
            member={m}
            isMe={m.id === currentMemberId}
            onRename={(newName) => handleRename(m.id, newName)}
            onShowHistory={() => setAuditMember(m)}
            onRemove={() => void handleRemove(m.id)}
          />
        ))}
      </ul>
      <div className="flex gap-2 pt-2">
        <Input
          placeholder={t("namePlaceholder")}
          aria-label={t("namePlaceholder")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && name.trim() && void handleAdd()}
          className="flex-1"
        />
        <Button onClick={() => void handleAdd()} disabled={isAdding || !name.trim()}>
          {isAdding ? tc("adding") : tc("add")}
        </Button>
      </div>
      {auditMember && (
        <MemberAuditSheet
          groupId={groupId}
          member={auditMember}
          onOpenChange={(open) => !open && setAuditMember(null)}
        />
      )}
    </div>
  );
}
