# Order Book Bug Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix 22 confirmed order book bugs, plus the hidden OCO/STP one, without breaking v10 integrations.

**Architecture:** `OrderBook` stays the engine. Stop execution moves out of matching: an operation finishes first, then one settle step drains a queue of triggered stops, each with its own response, and merges them into the operation's response. `StopBook` gains an index of pending stops by ID.

**Tech Stack:** TypeScript, node:test through tsx, biome, denque, functional-red-black-tree.

**Spec:** `docs/superpowers/specs/2026-12-30-order-book-bugs-design.md` (bug numbers below refer to its table)

## Global Constraints

- Node 18+. No new dependencies. Biome style (tabs, double quotes).
- Commit as `fasenderos` (already in git config). No `Co-Authored-By`, no tool attribution, no mention of Claude. Conventional commit messages.
- Never push, never touch `CHANGELOG.md` or the package version.
- Existing tests keep passing. A test may change only if it asserts a listed bug, and the commit must say so. The only known case is in Task 3.
- `ORDER_ALREDY_EXISTS` is misspelled in the public API: keep it.
- Out of scope: decimal size rounding (16, 17), reading or modifying pending stops, PR #603.
- Every task ends with `npm run lint` and `npm run test:ci` green. The pre-commit hook runs both. `npx tsc --noEmit -p test/tsconfig.json` already reports errors on `main`: add no new ones.
- All commands run from the worktree root. Tasks are sequential: they all edit `src/orderbook.ts`.

## Review Focus

1. Numeric IDs from plain JS: `limit({id: 1})` then `stopLimit({id: 1})` is a duplicate, and `cancel("1")` finds the order (Tasks 1 and 6).
2. A restored snapshot still protects the IDs of its pending stops, and an old snapshot holding duplicate stop IDs does not hang (Task 1).
3. An ID is reusable once its order is filled, cancelled or triggered and gone (Tasks 1, 3 and 6).
4. Buy and sell stops that keep triggering each other terminate, each running once (Task 3).
5. A stop triggered with no liquidity left reports its whole size in `quantityLeft`, with `err: null` and no `NaN` (Task 3).

## Files

- `src/errors.ts`: three new error codes.
- `src/types.ts`: `IStopResult`, `IProcessOrder.stopResults`, optional `ICancelOrder.order`.
- `src/stopqueue.ts`, `src/orderqueue.ts`: null-prototype index.
- `src/stopbook.ts`: ID index, `get`, `takeTriggered`.
- `src/orderbook.ts`: validation, settle step, OCO, modify, cancel, journal.
- `src/index.ts`: exports.
- `test/helpers.ts`: shared book builder. `test/ids.test.ts`, `test/validation.test.ts`, `test/stops.test.ts`, `test/oco.test.ts`, `test/modify.test.ts`, `test/cancel.test.ts`, `test/journal.test.ts`, `test/random.test.ts`: new tests, one file per task.
- `README.md`: last task.

---

### Task 1: Unique and safe IDs (bugs 1, 2, 3, 24)

**Files:** Modify `src/errors.ts`, `src/stopqueue.ts`, `src/orderqueue.ts`, `src/stopbook.ts`, `src/orderbook.ts`. Create `test/helpers.ts`, `test/ids.test.ts`.

**Interfaces:**
- Produces, in `StopBook`: `get(id: string): StopOrder | undefined`, kept in step by `add`, `remove` and the draining of triggered stops.
- Produces, in `ERROR`: `INVALID_ORDER_ID`, code 1111, message `Invalid order ID: must be provided`.
- Produces, in `test/helpers.ts`:
  - `bookAt(price?: number, options?: OrderBookOptions): OrderBook`: a book whose last trade is `price` (default 100) and which is otherwise empty. The seed order has ID `seed`.
  - `stopIds(ob: OrderBook): string[]`: IDs of pending stops, from `snapshot()`.
  - `isolated(body: string): { status: number | null; stdout: string }`: runs `body` with `OrderBook` and `bookAt` in scope, in a child `node --import=tsx` process with a 5 s timeout. `status` is `null` on a hang.

- [ ] **Step 1: Save a benchmark baseline.** Run `npm run build`, then copy `dist` and `benchmarks` into `.bench-base/`, and add `.bench-base/` to the file printed by `git rev-parse --git-path info/exclude`. Task 8 uses it.

- [ ] **Step 2: Write the failing tests** in `test/ids.test.ts`:

| Test | Assertions |
|---|---|
| duplicate stop IDs are rejected | second `stopMarket` `a` returns `ORDER_ALREDY_EXISTS`; same for two `stopLimit` and for one of each; triggering afterwards does not hang (`isolated`, `status === 0`) |
| a limit cannot reuse a pending stop's ID | stop-limit `x`, then `limit` `x` and `oco` `x` return `ORDER_ALREDY_EXISTS` |
| a stop cannot reuse a resting order's ID | `limit` `x`, then `stopMarket` `x` and `stopLimit` `x` return `ORDER_ALREDY_EXISTS` |
| a missing ID is rejected | `limit`, `stopLimit`, `oco` with `id` `undefined` and `null` return code 1111 and leave `depth()` as `[[], []]`; `stopMarket` without one succeeds and `done[0].id` is a string |
| built-in property names are ordinary IDs | for `constructor`, `__proto__`, `toString`: `order(id)` and `cancel(id)` are `undefined` before use; the limit rests, is returned by `order`, and is cancelled |
| a `__proto__` stop triggers | `isolated`, `status === 0`, one activated stop |
| numeric IDs collide with their string form | `limit` 1, then `stopLimit` 1 and `"1"` are duplicates; `cancel("1")` returns the order |
| a restored snapshot protects stop IDs | after a JSON round trip, reusing a pending stop's ID is rejected |
| a snapshot with duplicate stop IDs does not hang | duplicate the stop inside the snapshot, restore, trigger: `isolated`, `status === 0` |
| an ID is free again after a fill or cancel | `limit` `a` filled, then accepted again; the same after `cancel` |

- [ ] **Step 3: Run** `node --import=tsx --test test/ids.test.ts`. Expected: failures, with the hang cases reporting `status` `null`.

- [ ] **Step 4: Implement.**
  - Use `Object.create(null)` for `OrderBook.orders`, both `_ordersMap` fields and the new `StopBook` index. Do not use `Map`: numeric IDs rely on key coercion.
  - `StopQueue.removeFromHead` removes index 0 whatever the index map says, so it always shrinks the queue.
  - In `validateLimitOrder`, check the missing ID before the duplicate. The duplicate check covers `orders` and `stopBook.get`. `_stopMarket` runs the same duplicate check when an ID is given.
  - The draining code in `executeConditionalOrder` must also clear the `StopBook` index.

- [ ] **Step 5: Run** the file, then `npm run lint` and `npm run test:ci`. Expected: all pass.

- [ ] **Step 6: Commit** `fix: require unique order IDs across resting and stop orders`

---

### Task 2: Option validation and exports (bugs 19, 20, 21, 22)

**Files:** Modify `src/errors.ts`, `src/orderbook.ts`, `src/index.ts`. Create `test/validation.test.ts`.

**Interfaces:**
- Produces, in `ERROR`: `INVALID_STP_MODE` (1112, `Invalid stpMode: must be one of 'NONE', 'EXPIRE_TAKER', 'EXPIRE_MAKER' or 'EXPIRE_BOTH'`) and `INVALID_POST_ONLY` (1113, `postOnly is not supported on stop-limit orders`).
- Produces, from `src/index.ts`: value exports `TimeInForce` and `ErrorCodes`.

- [ ] **Step 1: Write the failing tests:**

| Test | Assertions |
|---|---|
| unknown `stpMode` is rejected | `"expire_taker"` returns 1112 on `market`, `limit`, `stopMarket`, `stopLimit`, `oco`; the book is unchanged; `null` and `undefined` are accepted |
| `postOnly` on a stop-limit is rejected | `true` returns 1113; `false` is accepted; `oco` with `true` is not rejected by this check |
| OCO checks its stop leg's time in force | `stopLimitTimeInForce: "XYZ"` returns `INVALID_TIF`; no order rests and no stop is pending |
| OCO checks its stop leg's price | at 100, buy with stop 110 and stop-limit 109, and sell with stop 90 and stop-limit 91, return `INVALID_CONDITIONAL_ORDER`; equal prices are accepted |
| public exports | `index.ts` exports `TimeInForce.IOC === "IOC"` and `ErrorCodes.STP_TRIGGERED === 1202` |

- [ ] **Step 2: Run** `node --import=tsx --test test/validation.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Checks run before the book is touched. The OCO price rule reuses the comparison in `StopBook.validConditionalOrder`; do not write it twice.
- [ ] **Step 4: Run** the file, lint and all tests. Expected: PASS.
- [ ] **Step 5: Commit** `fix: validate stpMode, stop-limit postOnly and OCO stop leg options`

---

### Task 3: Settle stops after the order (bugs 8, 9, 11, 15, 23)

**Files:** Modify `src/types.ts`, `src/index.ts`, `src/stopbook.ts`, `src/orderbook.ts`, `test/orderbook.test.ts`. Create `test/stops.test.ts`.

**Interfaces:**
- Produces, in `src/types.ts` and exported from `src/index.ts`:

```ts
export interface IStopResult {
	order: IStopOrder;
	done: IOrder[];
	partial: ILimitOrder | null;
	partialQuantityProcessed: number;
	quantityLeft: number;
	err: OrderBookError | null;
	stpExpired?: IOrder[];
}
// IProcessOrder gains: stopResults?: IStopResult[];
```

- Produces, in `StopBook`: `takeTriggered(side: Side, low: number, high: number): StopOrder[]`. It removes and returns the triggered stops of one side: buy stops with `stopPrice <= high`, sell stops with `stopPrice >= low`, in today's order (furthest first, then time). It can reuse `getConditionalOrders(Side.BUY, 0, high)` and `(Side.SELL, low, Infinity)`.
- Produces, in `OrderBook`: `private settleStops(side: Side, response: IProcessOrder): void`. Every public operation that can trade calls it exactly once, after its own order is concluded and before its log is built. `side` is the submitted order's side.

- [ ] **Step 1: Write the failing tests.** Prices start at 100.

| Test | Assertions |
|---|---|
| a sell stop triggers when a buy trades below it | sell stop 95, ask 90, `market` buy 1: stop activated |
| a buy stop triggers when a sell trades above it | buy stop 110, bid 120, `market` sell 1: stop activated |
| a stop does not trigger in the wrong direction | sell stop 90, trade at 120: still pending |
| every traded price counts | sell stop 95, asks 1@90 and 1@110, `market` buy 2: activated although the last trade is 110 |
| no trade, no trigger | resting a limit activates nothing, and `stopResults` is `undefined` |
| a failing stop does not affect the others | FOK stop-limit 50@105 and stop-market 1@104; asks 1@105 and 5@106; `limit` buy `T` 1@105: `err` is `null`, the FOK entry's `err` has code 1106, the stop-market filled 1@106, ask 106 has 4 left |
| a stop failing on STP does not affect the others | same shape, with an `EXPIRE_TAKER` stop hitting its own account's ask: that entry has code 1202, top-level `err` is `null`, the other stop still runs |
| stops run after an STP error | buy stop 105; asks 1@110 (account `b`) and 1@111 (`a`); `market` buy 2 from `a` with `EXPIRE_TAKER`: `err` 1202 and the stop activated |
| the submitted order's price ignores stop fills | asks 1@110 and 1@200, stop-market buy 1@110, `limit` buy `T` 1@110: `T` has price 110 in `done`, and the stop's fill at 200 is in `stopResults[0].done` |
| the price is never `NaN` | the stop expires the maker through `EXPIRE_MAKER` after `T` took 4 of 10: `T` has price 110 |
| `partial` belongs to the submitted order | asks 1@111 and 5@112, stop-limit buy 3@110, `market` buy 2: `partial` is the 112 maker with size 4 and `partialQuantityProcessed` 1; `stopResults[0].partial` is `null`; the stop rests at 110 |
| `partial` falls back to a resting stop | the submitted order has no partial: `partial` is the resting stop with `partialQuantityProcessed` 0 |
| an untraded IOC stop is not reported as `partial` | `partial` is `null` and `order(id)` is `undefined` |
| each stop has its own maker partial | ask 5@110, stop-market buy 2@110, `market` buy 1: top-level partial size 4 and processed 1; `stopResults[0]` partial size 2 and processed 2 |
| the remainder rests before stops run | `limit` buy `T` 3@110 fills 1 and triggers stop-limit buy `S` 5@110: bids at 110 are `T`, `S` |
| a stop can trade against the remainder | sell stop 95; `limit` buy `T` 5@90 fills 1: the sell stop hits `T`; top-level `quantityLeft` is still 4 |
| an OCO stop cancels its limit leg when triggered | the same event triggers another stop first, whose fill would hit the OCO limit leg: that leg does not trade |
| opposite stops terminate | alternating buy and sell stops that trigger each other: each appears once in `activated` |
| a stop without liquidity | `quantityLeft` equals its size, `err` is `null`, `partial` is `null` |
| long chains do not overflow | 20,000 stops, each triggering the next: 20,000 entries in `activated`, in under 5 s |
| execution order | `activated` and `stopResults` list the same orders in the same order; a stop triggered by a stop runs after those already queued |
| a triggered stop's ID is free once filled | reuse is accepted |

- [ ] **Step 2: Run** `node --import=tsx --test test/stops.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement.**
  - `processQueue` records the lowest and highest trade price of the current order. The range is reset when an operation starts and after each trigger check.
  - Replace `executeConditionalOrder` with `settleStops`: collect the taker's side, then the other side; cancel the limit leg of every OCO stop at collection time; run the queue in a loop with a fresh `getProcessOrderResponse(size)` per stop; after each stop, collect again using that stop's side first and append to the queue.
  - Append to arrays with `push`, not `concat`: long chains would otherwise be quadratic.
  - Top-level merge: `done`, `activated` and `stpExpired` accumulate; `err` and `quantityLeft` stay the submitted order's; `partial` follows the spec's Response section.
  - A stop rests untraded when it is a stop-limit with `err: null` whose ID is still in `orders` with `quantityLeft` equal to its size.

- [ ] **Step 4: Update the two assertions** in "test stop_limit order" (`stop-limit-buy-1`, `stop-limit-sell-1`): read the stop from `resp.stopResults[0]`, and assert that `resp.partial` is the consumed maker (`sell-140`, then `buy-60`). The IOC buy stop no longer appears as a partial. Change no other existing test.

- [ ] **Step 5: Run** the file, lint and all tests. Expected: PASS, with "test oco order" unchanged.

- [ ] **Step 6: Commit** `fix: run triggered stops after the order and report each result`. The body says that the two edited assertions expected bug 15.

---

### Task 4: OCO entry and options (bugs 4, 5, 13 and the hidden one)

**Files:** Modify `src/orderbook.ts`. Create `test/oco.test.ts`.

**Interfaces:**
- Consumes: `StopBook.get`, `settleStops`, helpers.
- Produces: the invariant that a resting order has `ocoStopPrice` if and only if its stop leg is pending. Task 5 relies on it.
- Produces, in `OrderBook`: `private removeLinkedStop(order: LimitOrder): void`, a no-op without `ocoStopPrice`.

- [ ] **Step 1: Write the failing tests** (buy OCO `o`, limit 90, stop 110, stop-limit 110, last price 100; repeat the first two for sell):

| Test | Assertions |
|---|---|
| no stop when the limit fills on entry | ask 1@85, size 1: `o` filled, no pending stop, `done` holds no stop order |
| no stop when the limit partly fills on entry | ask 2@85, size 5: `o` rests with 3 and has no `ocoStopPrice`; a later fill does not throw |
| no stop when an IOC limit expires | nothing rests, nothing is pending, the ID is reusable |
| a rejected limit leg creates nothing | an unfillable FOK, a crossing `postOnly`, and `EXPIRE_TAKER` against the own account: `err` set, nothing pending |
| `accountId` and `stpMode` reach both legs | both appear in `snapshot()`; a self-trade against the limit leg is prevented; the triggered stop leg applies STP |
| `postOnly` reaches the limit leg only | `order("o").postOnly` is `true`; the triggered stop leg can take liquidity |
| STP removal takes the stop too | `EXPIRE_MAKER` and `EXPIRE_BOTH` against the limit leg: no pending stop, and `stpExpired` holds only the limit |
| an untouched OCO still works | both legs created, `done[0]` is the stop, and a later partial fill removes the stop |

- [ ] **Step 2: Run** `node --import=tsx --test test/oco.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** `createLimitOrder` sets `ocoStopPrice` only when nothing traded. `_oco` adds the stop only if the order now resting has `ocoStopPrice`. `processQueue` calls `removeLinkedStop` for fills and for both STP maker removals.
- [ ] **Step 4: Run** the file, lint and all tests. Expected: PASS.
- [ ] **Step 5: Commit** `fix: keep OCO legs consistent on entry, expiry and STP`

---

### Task 5: modify (bugs 6, 7, 14)

**Files:** Modify `src/orderbook.ts`. Create `test/modify.test.ts`.

**Interfaces:** Consumes `StopBook.get`, `removeLinkedStop`, and the OCO invariant from Task 4.

- [ ] **Step 1: Write the failing tests:**

| Test | Assertions |
|---|---|
| a rejected post-only modify changes nothing | post-only bids `P` and `Q` at 90, ask 100: `modify("P", {price: 100})` returns 1107; `order("P")` is deeply equal to before; `P` is still ahead of `Q` |
| a post-only modify that does not cross works | moves to 95 and stays `postOnly` |
| `accountId` is kept, `stpMode` is reset | `accountId` is unchanged and `stpMode` is absent; a later `EXPIRE_TAKER` order from the same account is stopped |
| the OCO link is kept | after a price change, filling the limit removes the stop, and `cancel` returns both legs |
| a new size reaches the stop leg | `modify("o", {size: 8})`: the pending stop has size 8 and keeps its place among stops at the same price |
| a modified OCO that trades drops its stop | full and partial fills on modify: nothing pending |
| modify triggers stops | a crossing modify activates a pending stop |

- [ ] **Step 2: Run** `node --import=tsx --test test/modify.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Do the post-only check before removing the order; that is the only way a modify can be rejected after validation. Then remove, recreate with `order.accountId`, `order.ocoStopPrice`, `GTC` and `NONE`. If the new order still has `ocoStopPrice`, set the stop's `size` in place; otherwise remove the old stop.
- [ ] **Step 4: Run** the file, lint and all tests. Expected: PASS.
- [ ] **Step 5: Commit** `fix: make modify atomic and keep accountId and the OCO link`

---

### Task 6: Cancel pending stops (bug 18)

**Files:** Modify `src/types.ts`, `src/orderbook.ts`. Create `test/cancel.test.ts`.

**Interfaces:** Consumes `StopBook.get` and `remove`. Produces `ICancelOrder.order?: ILimitOrder`.

- [ ] **Step 1: Write the failing tests:**

| Test | Assertions |
|---|---|
| cancels each stop type | stop-limit, stop-market, and stop-market with a generated ID (from `done[0].id`): `stopOrder.id` matches, `order` is `undefined`, nothing pending, the stop no longer triggers |
| only the named stop goes | two stops at one price: the other is still pending and still triggers |
| OCO cancel returns both legs | `order.id` and `stopOrder.id` are both `o` |
| unknown or already cancelled ID | `undefined` |
| numeric stop IDs | stop with ID 1, `cancel("1")` removes it |
| a cancelled stop's ID is free | reuse is accepted |
| the cancel is logged | with journaling, `log.op` is `"d"` and `lastOp` grows by 1 |

- [ ] **Step 2: Run** `node --import=tsx --test test/cancel.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Resting orders are looked up first, then pending stops. If existing tests need `?.` because `order` is now optional, make only that type-level edit.
- [ ] **Step 4: Run** the file, lint and all tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat: cancel pending stop orders by ID`

---

### Task 7: Faithful journal (bugs 9, 10, 12)

**Files:** Modify `src/orderbook.ts`. Create `test/journal.test.ts`.

**Interfaces:** Produces one private helper that builds the log for every operation with an `IProcessOrder` response, replacing the repeated blocks.

- [ ] **Step 1: Write the failing tests.** "Replays" means that `new OrderBook({ journal })` has the same bids, asks, stop book and `marketPrice` as the live book, ignoring timestamps.

| Test | Assertions |
|---|---|
| an STP error after a fill is logged | Bob 1@100, Alice 1@100, Alice buys 2 with `EXPIRE_TAKER`: `err` 1202, `log` present, replays |
| an expired maker is logged | `EXPIRE_BOTH` with no fill: `log` present, replays |
| an operation without changes is not logged | `EXPIRE_TAKER` on the first maker, unfillable FOK, crossing post-only, duplicate ID, rejected `modify`: no `log`, `lastOp` unchanged |
| a failing stop does not hide the log | the FOK stop case from Task 3: `log` present, replays |
| `lastOp` follows the journal | replay without `enableJournaling`: `lastOp` equals the last `opId`; that book's snapshot plus the same journal gives the same depth |
| `lastOp` with a partial journal | logs with `opId` 50 and 51, with and without `enableJournaling`: `lastOp` is 51, and the next logged operation is 52 |
| logs are copies | changing the options object, or the `modify` update object, afterwards does not change the log |
| a generated stop ID survives replay | `stopMarket` without an ID, then `cancel` of that ID: `log.o.id` is a string, replays with nothing pending |

- [ ] **Step 2: Run** `node --import=tsx --test test/journal.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Log when `err` is `null`, or when `done`, `partial` or `stpExpired` shows a change. In `replayJournal`, after each log set `_lastOp` to `log.opId` if it is a finite number.
- [ ] **Step 4: Run** the file, lint and all tests. Expected: PASS.
- [ ] **Step 5: Commit** `fix: journal every change to the book and restore lastOp on replay`

---

### Task 8: Random sequences and performance

**Files:** Create `test/random.test.ts`. Modify `src/` only to fix what it finds.

- [ ] **Step 1: Write the test.** A small seeded generator (mulberry32) drives all five order types, `modify` and `cancel`, with integer sizes 1 to 10, prices 90 to 110, three accounts, every `stpMode`, every time in force, and IDs drawn from a small pool so that duplicates occur. Run 40 seeds of 300 operations. The failure message prints the seed and the step. After every operation assert:
  - best bid < best ask;
  - no ID appears twice, except the two legs of one OCO;
  - an order has `ocoStopPrice` if and only if a stop with `isOCO`, the same ID, side, size and stop price is pending;
  - each level in `depth()` equals the sum of its orders, all sizes are greater than 0, and no `price` in the response is `NaN`;
  - every pending buy stop is above `marketPrice` and every pending sell stop is below it;
  - `activated` and `stopResults` have the same length.

  At the end of each seed, the journal replays to the live book, and so does a snapshot taken halfway plus the full journal.

- [ ] **Step 2: Prove that it detects bugs.** Temporarily make `removeLinkedStop` a no-op, see the test fail, then restore it. Put both outputs in the report.
- [ ] **Step 3: Run it** with 2,000 seeds once, split over parallel processes and capped at about a minute, then with the committed 40. The committed test takes under 3 s. For each real failure: add a named regression test, fix it, and report it.
- [ ] **Step 4: Compare performance.** `npm run build`, then alternate `node .bench-base/benchmarks/benchmark_lob.js` and `node benchmarks/benchmark_lob.js`, three runs each, never at the same time. Compare medians for cases above 5 ms. Investigate any slowdown above 10%. Report the table.
- [ ] **Step 5: Commit** `test: check order book invariants on random sequences`

---

### Task 9: README and consumer check

**Files:** Modify `README.md`.

- [ ] **Step 1: Update the README**, covering every bullet in the spec's README section:
  - new section "Order sizes": integer units with a satoshi example, the 2^53 - 1 limit on sizes and level totals, prices may stay decimal, v11 will require it, and the current effect of decimal sizes (leftover dust and wrongly rejected FOK orders);
  - `stopResults` in the `IProcessOrder` block, with the `partial` rule and one example;
  - `cancel()` for stops, ID rules, the trigger rule, OCO entry behaviour, what `modify` keeps, and the three new error codes;
  - corrections: `enableJournalLog` becomes `enableJournaling`, and the `createOrder` OCO example gets `id` and `price`;
  - "Upgrading": take a snapshot with the old version and start from it with an empty journal.
- [ ] **Step 2: Run every new README example** against the build in a temporary consumer project outside the repo. Type-check it under `node16` and `bundler` resolution, importing `TimeInForce`, `ErrorCodes` and `IStopResult`. Expected: no errors, and the printed output matches the README.
- [ ] **Step 3: Run** `npm run lint`, `npm run test:cov` and `npm run build`. Expected: PASS, with coverage of `src` not below `main`.
- [ ] **Step 4: Commit** `docs: document integer sizes, stop results and upgrade steps`
