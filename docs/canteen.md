# Canteen operating scope

## Included
- Live POS cash / prepaid student and employee wallets; optional walk-in cash customer. No credit or pre-orders.
- Menu prices, cost, allergens, availability, reorder levels, finished-food receipts, waste and physical counts.
- Store receipts require a slip reference, but do not automatically debit the Operations store. Record the matching issue there separately.
- Cash-only recharges, unique receipt references, freezes, daily wallet limits and blocked items.
- Full-sale refund requests, independent approval, original payment method reversal and optional safe-food restocking. No partial refunds.
- Cash shifts, opening float, expected cash, physical count, discrepancy note and closed snapshots.
- One-time positive reconciled settlement submitted to Accounts as pending cash-clearing income; opening float excluded. Deposits are shown separately as wallet liabilities. This is not a double-entry ledger.
- Guardian read-only wallet/purchase history and student master record; employee purchases keyed by Employee ID.
- Starting menu, photos, prices and stock are illustrative demo data, not school-supplied values.

## Permissions
Chairman has all access. Other roles need `module.canteen` and explicit action permissions from Roles & Access; none is silently granted access. Cashiers need sell, recharge needs wallet, menu/stock needs stock, refund checker needs refund plus finance approval, reporting/settlement needs reports; settlement additionally needs finance entry. Refund checker cannot be the cashier or requester.

## Before real operation
The school API must authenticate operators, enforce permissions/accounting locks, use atomic stock/wallet transactions and idempotency keys, protect child data, reconcile prepaid liability and clearing accounts, and retain immutable reversals. Remote sync, payment gateways, real storage and hardware configuration remain part of school-server deployment. A keyboard-wedge scanner may populate the ID field, but has not been hardware-tested. Existing production cutover and backup-restore blockers remain.