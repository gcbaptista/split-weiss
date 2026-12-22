import { describe, expect, it } from "vitest";

import { db } from "@/lib/db";

import { actAsDevice, actFromIp, cookieJar } from "../../../test/device";
import { createExpense, deleteExpense, updateExpense } from "./expense.actions";
import { getExpenseAuditLog, revertExpense } from "./expense-audit.actions";
import { createGroup, rememberRecentGroupVisit, unlockGroup, updateGroup } from "./group.actions";
import { addAndIdentifyAsMember, identifyAsMember, resetIdentity } from "./identity.actions";
import { addMember, removeMember, renameMember } from "./member.actions";
import { createSettlement } from "./settlement.actions";

/** Creates a group from `device`, returning its id and the creator's member id. */
async function groupAs(device: string, name: string, password?: string) {
  actAsDevice(device);
  const result = await createGroup({ creatorName: "Alice", name, currency: "EUR", password });
  if (!result.data) throw new Error(result.error);
  const creator = await db.groupMember.findFirstOrThrow({ where: { groupId: result.data.id } });
  return { groupId: result.data.id, aliceId: creator.id };
}

async function memberIn(groupId: string, name: string) {
  const result = await addMember({ groupId, name });
  if (result.error) throw new Error(result.error);
  return (await db.groupMember.findFirstOrThrow({ where: { groupId, name } })).id;
}

const expenseInput = (groupId: string, payerId: string, userIds: string[]) => ({
  groupId,
  title: "Dinner",
  amount: "100",
  currency: "EUR",
  splitMode: "LOCK" as const,
  excludeFromBalances: false,
  payerId,
  date: "2026-12-01",
  splits: userIds.map((userId) => ({ userId, isLocked: false })),
});

describe("member ids are scoped to the group", () => {
  it("createExpense rejects a payer from another group", async () => {
    const other = await groupAs("device-b", "Other group");
    const { groupId, aliceId } = await groupAs("device-a", "Trip");

    const result = await createExpense(expenseInput(groupId, other.aliceId, [aliceId]));

    expect(result.error).toMatch(/members of this group/);
    expect(await db.expense.count()).toBe(0);
  });

  it("createSettlement rejects a party from another group", async () => {
    const other = await groupAs("device-b", "Other group");
    const { groupId, aliceId } = await groupAs("device-a", "Trip");

    const result = await createSettlement({
      groupId,
      fromUserId: aliceId,
      toUserId: other.aliceId,
      amount: "10",
      currency: "EUR",
      date: "2026-12-01",
    });

    expect(result.error).toBeTruthy();
    expect(await db.settlement.count()).toBe(0);
  });

  it("renameMember and removeMember can't touch another group's members", async () => {
    const other = await groupAs("device-b", "Other group");
    const { groupId } = await groupAs("device-a", "Trip");

    expect((await renameMember(groupId, other.aliceId, "Hacked")).error).toBeTruthy();
    expect((await removeMember(groupId, other.aliceId)).error).toBeTruthy();
    const victim = await db.groupMember.findUnique({ where: { id: other.aliceId } });
    expect(victim?.name).toBe("Alice");
  });

  it("updateExpense can't move an expense into another group", async () => {
    const other = await groupAs("device-b", "Other group");
    const { groupId, aliceId } = await groupAs("device-a", "Trip");
    const created = await createExpense(expenseInput(groupId, aliceId, [aliceId]));

    const result = await updateExpense(created.data!.id, {
      ...expenseInput(other.groupId, aliceId, [aliceId]),
    });

    expect(result.error).toBeTruthy();
    const expense = await db.expense.findUniqueOrThrow({ where: { id: created.data!.id } });
    expect(expense.groupId).toBe(groupId);
  });
});

describe("splits", () => {
  it("saves a 70/30 percentage split as 70/30 with the percentages", async () => {
    const { groupId, aliceId } = await groupAs("device-a", "Trip");
    const bobId = await memberIn(groupId, "Bob");

    const result = await createExpense({
      ...expenseInput(groupId, aliceId, []),
      splitMode: "PERCENTAGE",
      splits: [
        { userId: aliceId, percentage: "70", isLocked: false },
        { userId: bobId, percentage: "30", isLocked: false },
      ],
    });

    expect(result.error).toBeUndefined();
    const splits = await db.expenseSplit.findMany({ orderBy: { amount: "desc" } });
    expect(splits.map((s) => [s.amount.toString(), s.percentage?.toString()])).toEqual([
      ["70", "70"],
      ["30", "30"],
    ]);
  });

  it("rejects percentages that don't add up to 100", async () => {
    const { groupId, aliceId } = await groupAs("device-a", "Trip");
    const bobId = await memberIn(groupId, "Bob");

    const result = await createExpense({
      ...expenseInput(groupId, aliceId, []),
      splitMode: "PERCENTAGE",
      splits: [
        { userId: aliceId, percentage: "10", isLocked: false },
        { userId: bobId, percentage: "10", isLocked: false },
      ],
    });

    expect(result.error).toMatch(/add up to 100/);
    expect(await db.expense.count()).toBe(0);
  });
});

describe("group passwords", () => {
  it("a device that hasn't unlocked can't claim an identity or join", async () => {
    const { groupId, aliceId } = await groupAs("device-a", "Locked", "s3cret");

    actAsDevice("attacker");
    expect((await identifyAsMember(groupId, aliceId)).error).toBeTruthy();
    expect((await addAndIdentifyAsMember(groupId, "Mallory")).error).toBeTruthy();
    expect(await db.deviceAccess.count({ where: { deviceToken: "attacker" } })).toBe(0);
    expect(await db.groupMember.count({ where: { name: "Mallory" } })).toBe(0);
  });

  it("a device that hasn't unlocked can't reset an identity or list the group as recent", async () => {
    const { groupId } = await groupAs("device-a", "Locked", "s3cret");

    actAsDevice("attacker");
    expect((await resetIdentity(groupId)).error).toBe("Can't access this group");
    await rememberRecentGroupVisit(groupId);
    expect(cookieJar.has("split-weiss-recent-groups")).toBe(false);
  });

  it("refuses unlocking after 10 wrong passwords from one client, even with the right one", async () => {
    const { groupId } = await groupAs("device-a", "Locked", "s3cret");

    actAsDevice("guesser");
    actFromIp("203.0.113.7");
    for (let i = 0; i < 10; i++) {
      expect((await unlockGroup({ groupId, password: `wrong-${i}` })).error).toBe("Wrong password");
    }
    expect((await unlockGroup({ groupId, password: "s3cret" })).error).toMatch(/Too many/);

    actAsDevice("friend");
    actFromIp("198.51.100.2");
    expect((await unlockGroup({ groupId, password: "s3cret" })).error).toBeUndefined();
  });

  it("refuses unlocking after 50 wrong passwords across clients", async () => {
    const { groupId } = await groupAs("device-a", "Locked", "s3cret");

    for (let i = 0; i < 50; i++) {
      actAsDevice(`guesser-${i}`);
      actFromIp(`203.0.113.${i}`);
      expect((await unlockGroup({ groupId, password: `wrong-${i}` })).error).toBe("Wrong password");
    }
    actAsDevice("friend");
    actFromIp("198.51.100.2");
    expect((await unlockGroup({ groupId, password: "s3cret" })).error).toMatch(/Too many/);
  });

  it("never returns the password hash", async () => {
    actAsDevice("device-a");
    const created = await createGroup({
      creatorName: "Alice",
      name: "Locked",
      currency: "EUR",
      password: "s3cret",
    });
    const updated = await updateGroup(created.data!.id, { name: "Renamed" });

    expect(Object.keys(created.data!)).toEqual(["id"]);
    expect(Object.keys(updated.data!)).toEqual(["id"]);
  });
});

describe("undo", () => {
  it("restores a deleted expense only once", async () => {
    const { groupId, aliceId } = await groupAs("device-a", "Trip");
    const created = await createExpense(expenseInput(groupId, aliceId, [aliceId]));
    const deleted = await deleteExpense(created.data!.id);

    const [first, second] = [
      await revertExpense(deleted.data!.auditLogId),
      await revertExpense(deleted.data!.auditLogId),
    ];

    expect(first.error).toBeUndefined();
    expect(second.error).toMatch(/already restored/);
    expect(await db.expense.count()).toBe(1);
  });
});

describe("member names", () => {
  it("are trimmed, and a blank name is refused everywhere", async () => {
    const { groupId, aliceId } = await groupAs("device-a", "Trip");

    expect((await addMember({ groupId, name: "   " })).error).toBe("Name must be 1-100 characters");
    expect((await renameMember(groupId, aliceId, " ")).error).toBe("Name must be 1-100 characters");
    expect((await addAndIdentifyAsMember(groupId, "  ")).error).toBe(
      "Name must be 1-100 characters"
    );

    expect((await addMember({ groupId, name: "  Bob  " })).error).toBeUndefined();
    expect(await db.groupMember.count({ where: { groupId, name: "Bob" } })).toBe(1);
  });
});

describe("expense history", () => {
  it("returns only the entry fields, and leaves out an unreadable snapshot", async () => {
    const { groupId, aliceId } = await groupAs("device-a", "Trip");
    const created = await createExpense(expenseInput(groupId, aliceId, [aliceId]));
    const expenseId = created.data!.id;
    await updateExpense(expenseId, {
      ...expenseInput(groupId, aliceId, [aliceId]),
      title: "Lunch",
    });
    const corrupt = await db.expenseAuditLog.create({
      data: {
        originalExpenseId: expenseId,
        expenseId,
        groupId,
        action: "UPDATED",
        snapshot: { action: "UPDATED", delta: { amount: 5 } },
      },
    });

    const history = await getExpenseAuditLog(expenseId);

    expect(history.data!.map((e) => e.snapshot.action)).toEqual(["UPDATED", "CREATED"]);
    expect(Object.keys(history.data![0]!).sort()).toEqual([
      "action",
      "actor",
      "createdAt",
      "expenseId",
      "groupId",
      "id",
      "originalExpenseId",
      "snapshot",
    ]);
    expect((await revertExpense(corrupt.id)).error).toBe("This change can't be reverted");
  });
});

describe("joining as a new member", () => {
  it("links the device to the new member and records it in the group history", async () => {
    const { groupId } = await groupAs("device-a", "Trip");
    actAsDevice("device-b");

    expect((await addAndIdentifyAsMember(groupId, "Bob")).error).toBeUndefined();

    const bob = await db.groupMember.findFirstOrThrow({ where: { groupId, name: "Bob" } });
    const access = await db.deviceAccess.findFirstOrThrow({
      where: { groupId, deviceToken: "device-b" },
    });
    expect(access.memberId).toBe(bob.id);
    const log = await db.groupAuditLog.findFirstOrThrow({
      where: { groupId, action: "MEMBER_ADDED" },
    });
    expect(log.actorId).toBe(bob.id);
  });
});

describe("error language", () => {
  it("follows the locale cookie, for refusals, validation and split errors", async () => {
    const { groupId, aliceId } = await groupAs("device-a", "Locked", "s3cret");
    cookieJar.set("locale", "pt");

    expect((await unlockGroup({ groupId, password: "wrong" })).error).toBe("Palavra-passe errada");
    expect((await addMember({ groupId, name: " " })).error).toBe(
      "O nome tem de ter entre 1 e 100 caracteres"
    );
    const badSplit = await createExpense({
      ...expenseInput(groupId, aliceId, []),
      splitMode: "PERCENTAGE",
      splits: [{ userId: aliceId, percentage: "20" }],
    });
    expect(badSplit.error).toBe("As percentagens têm de somar 100 (neste momento somam 20)");
  });
});
