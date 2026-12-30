import assert from "node:assert/strict";
import test from "node:test";
import { ERROR, ErrorCodes } from "../src/errors";
import type { OrderBook } from "../src/orderbook";
import { SelfTradePreventionMode, Side } from "../src/types";
import { bookAt, stopIds } from "./helpers";

const { BUY, SELL } = Side;
const { EXPIRE_TAKER } = SelfTradePreventionMode;

const bid = (ob: OrderBook, id: string, price: number, postOnly = false) =>
	ob.limit({ id, side: BUY, size: 1, price, postOnly });
const ask = (ob: OrderBook, id: string, size: number, price: number) =>
	ob.limit({ id, side: SELL, size, price });
// Places a buy OCO around the last price of 100: limit 90, stop 110
const oco = (ob: OrderBook, id = "o", size = 2) =>
	ob.oco({
		id,
		side: BUY,
		size,
		price: 90,
		stopPrice: 110,
		stopLimitPrice: 110,
	});

void test("a rejected post-only modify changes nothing", () => {
	const ob = bookAt(100, { enableJournaling: true });
	bid(ob, "P", 90, true);
	bid(ob, "Q", 90, true);
	ask(ob, "a", 1, 100);
	const before = ob.order("P");
	const { err, quantityLeft, done, log } = ob.modify("P", {
		price: 100,
		size: 3,
	});
	assert.equal(
		(err as { code?: number } | null)?.code,
		ErrorCodes[ERROR.LIMIT_ORDER_POST_ONLY],
	);
	assert.equal(quantityLeft, 3);
	assert.deepEqual(done, []);
	assert.equal(log, undefined);
	assert.deepEqual(ob.order("P"), before);
	assert.deepEqual(
		ob.snapshot().bids[0].orders.map((o) => o.id),
		["P", "Q"],
	);
});

void test("a rejected post-only modify of a sell order changes nothing", () => {
	const ob = bookAt(100, { enableJournaling: true });
	for (const id of ["P", "Q"]) {
		ob.limit({ id, side: SELL, size: 1, price: 110, postOnly: true });
	}
	bid(ob, "b", 100);
	const before = ob.order("P");
	const { err, quantityLeft, done, log } = ob.modify("P", {
		price: 100,
		size: 3,
	});
	assert.equal(
		(err as { code?: number } | null)?.code,
		ErrorCodes[ERROR.LIMIT_ORDER_POST_ONLY],
	);
	assert.equal(quantityLeft, 3);
	assert.deepEqual(done, []);
	assert.equal(log, undefined);
	assert.deepEqual(ob.order("P"), before);
	assert.deepEqual(
		ob.snapshot().asks[0].orders.map((o) => o.id),
		["P", "Q"],
	);
});

void test("a post-only modify that does not cross works", () => {
	const ob = bookAt();
	bid(ob, "P", 90, true);
	ask(ob, "a", 1, 100);
	assert.equal(ob.modify("P", { price: 95 }).err, null);
	assert.equal(ob.order("P")?.price, 95);
	assert.equal(ob.order("P")?.postOnly, true);
});

void test("accountId is kept, stpMode is reset", () => {
	const ob = bookAt();
	ob.limit({
		id: "b",
		side: BUY,
		size: 1,
		price: 90,
		accountId: "A",
		stpMode: EXPIRE_TAKER,
	});
	ob.modify("b", { price: 95 });
	assert.equal(ob.order("b")?.accountId, "A");
	assert.equal(ob.order("b")?.stpMode, undefined);
	const { err } = ob.limit({
		id: "own",
		side: SELL,
		size: 1,
		price: 95,
		accountId: "A",
		stpMode: EXPIRE_TAKER,
	});
	assert.equal(
		(err as { code?: number } | null)?.code,
		ErrorCodes[ERROR.STP_TRIGGERED],
	);
	assert.equal(ob.order("b")?.size, 1);
});

void test("the OCO link is kept", () => {
	const ob = bookAt();
	oco(ob);
	ob.modify("o", { price: 95 });
	assert.equal(ob.order("o")?.ocoStopPrice, 110);
	const canceled = ob.cancel("o");
	assert.equal(canceled?.order?.id, "o");
	assert.equal(canceled?.stopOrder?.id, "o");

	oco(ob);
	ob.modify("o", { price: 95 });
	ob.market({ side: SELL, size: 2 });
	assert.equal(ob.order("o"), undefined);
	assert.deepEqual(stopIds(ob), []);
});

void test("a new size reaches the stop leg", () => {
	const ob = bookAt();
	oco(ob, "o");
	oco(ob, "p");
	ob.modify("o", { size: 8 });
	const [level] = ob.snapshot().stopBook.bids;
	assert.deepEqual(
		level.orders.map((o) => [o.id, o.size]),
		[
			["o", 8],
			["p", 2],
		],
	);
});

for (const size of [2, 1]) {
	const fill = size === 2 ? "fully" : "partly";
	void test(`a modified OCO that ${fill} fills drops its stop`, () => {
		const ob = bookAt();
		oco(ob);
		ask(ob, "a", size, 105);
		assert.equal(ob.modify("o", { price: 105 }).err, null);
		assert.equal(ob.order("o")?.size, size === 2 ? undefined : 1);
		assert.equal(ob.order("o")?.ocoStopPrice, undefined);
		assert.deepEqual(stopIds(ob), []);
	});
}

void test("a modify that crosses its own stop price does not trigger it", () => {
	const ob = bookAt();
	oco(ob);
	ask(ob, "a", 5, 115);
	const { activated, done } = ob.modify("o", { price: 120 });
	assert.deepEqual(activated, []);
	assert.deepEqual(
		done.map((o) => [o.id, o.size]),
		[["o", 2]],
	);
	assert.equal(ob.order("a")?.size, 3);
	assert.deepEqual(stopIds(ob), []);
});

void test("modify triggers stops", () => {
	const ob = bookAt();
	bid(ob, "b", 90);
	ob.stopMarket({ id: "s", side: BUY, size: 1, stopPrice: 105 });
	ask(ob, "a", 2, 105);
	const { activated } = ob.modify("b", { price: 105 });
	assert.deepEqual(
		activated.map((o) => o.id),
		["s"],
	);
	assert.equal(ob.order("a"), undefined);
});
