-- Run against the database BEFORE `prisma db push` with the group-scoped
-- foreign keys (Expense.payer, Settlement.fromUser/toUser). Read-only.
-- Every query must return 0 rows, otherwise adding the constraints fails.

-- 1. The constraints reference GroupMember("groupId", "id"); this unique index must exist.
SELECT 'missing GroupMember(groupId, id) unique index' AS problem
WHERE NOT EXISTS (
  SELECT 1 FROM pg_indexes
  WHERE tablename = 'GroupMember' AND indexname = 'GroupMember_groupId_id_key'
);

-- 2. Expenses whose payer belongs to another group.
SELECT e.id AS expense_id, e."groupId", e."payerId"
FROM "Expense" e
JOIN "GroupMember" m ON m.id = e."payerId"
WHERE m."groupId" <> e."groupId";

-- 3. Settlements with a party from another group.
SELECT s.id AS settlement_id, s."groupId", s."fromUserId", s."toUserId"
FROM "Settlement" s
JOIN "GroupMember" f ON f.id = s."fromUserId"
JOIN "GroupMember" t ON t.id = s."toUserId"
WHERE f."groupId" <> s."groupId" OR t."groupId" <> s."groupId";

-- 4. Not enforced by a constraint (ExpenseSplit has no groupId), but should also be 0.
SELECT sp.id AS split_id, e."groupId", sp."userId"
FROM "ExpenseSplit" sp
JOIN "Expense" e ON e.id = sp."expenseId"
JOIN "GroupMember" m ON m.id = sp."userId"
WHERE m."groupId" <> e."groupId";
