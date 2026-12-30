import assert from "node:assert/strict";
import test from "node:test";
import { ERROR, ErrorCodes } from "../src/errors";
import type { OrderBook } from "../src/orderbook";
import {
	type OCOOrderOptions,
	OrderType,
	SelfTradePreventionMode,
	Side,
	TimeInForce,
} from "../src/types";
import { bookAt, stopIds } from "./helpers";

const { BUY, SELL } = Side;
const { EXPIRE_BOTH, EXPIRE_MAKER, EXPIRE_TAKER } = SelfTradePreventionMode;

// Places OCO "o" around the last price of 100
const oco = (ob: OrderBook, side: Side, extra: Partial<OCOOrderOptions> = {}) =>
	ob.oco({
		id: "o",
		side,
		size: 1,
		price: side === BUY ? 90 : 110,
		stopPrice: side === BUY ? 110 : 90,
		stopLimitPrice: side === BUY ? 110 : 90,
		...extra,
	});

const ask = (ob: OrderBook, id: string, size: number, price: number) =>
	ob.limit({ id, side: SELL, size, price });
const code = (result: { err: unknown } | undefined) =>
	(result?.err as { code: number } | null | undefined)?.code;

for (const side of [BUY, SELL]) {
	const other = side === BUY ? SELL : BUY;
	const crossing = side === BUY ? 85 : 115;

	void test(`${side}: no stop when the limit fills on entry`, () => {
		const ob = bookAt();
		ob.limit({ id: "m", side: other, size: 1, price: crossing });
		const { err, done } = oco(ob, side);
		assert.equal(err, null);
		assert.deepEqual(
			done.map((o) => [o.id, o.type]),
			[
				["m", OrderType.LIMIT],
				["o", OrderType.LIMIT],
			],
		);
		assert.deepEqual(stopIds(ob), []);
	});

	void test(`${side}: no stop when the limit partly fills on entry`, () => {
		const ob = bookAt();
		ob.limit({ id: "m", side: other, size: 2, price: crossing });
		const { err, done } = oco(ob, side, { size: 5 });
		assert.equal(err, null);
		assert.deepEqual(
			done.map((o) => o.id),
			["m"],
		);
		assert.equal(ob.order("o")?.size, 3);
		assert.equal(ob.order("o")?.ocoStopPrice, undefined);
		assert.deepEqual(stopIds(ob), []);
		assert.equal(ob.market({ side: other, size: 1 }).err, null);
		assert.equal(ob.order("o")?.size, 2);
	});
}

void test("no stop when an IOC limit expires", () => {
	const ob = bookAt();
	const { err, done } = oco(ob, BUY, { timeInForce: TimeInForce.IOC });
	assert.equal(err, null);
	assert.deepEqual(done, []);
	assert.equal(ob.order("o"), undefined);
	assert.deepEqual(stopIds(ob), []);
	assert.equal(oco(ob, BUY).err, null);
});

void test("a rejected limit leg creates nothing", () => {
	const cases: Array<[Partial<OCOOrderOptions>, ERROR]> = [
		[{ timeInForce: TimeInForce.FOK }, ERROR.LIMIT_ORDER_FOK_NOT_FILLABLE],
		[{ postOnly: true }, ERROR.LIMIT_ORDER_POST_ONLY],
		[{ accountId: "A", stpMode: EXPIRE_TAKER }, ERROR.STP_TRIGGERED],
	];
	for (const [extra, error] of cases) {
		const ob = bookAt();
		ob.limit({ id: "m", side: SELL, size: 1, price: 85, accountId: "A" });
		// The book holds 1 @ 85, so a size of 2 is not fillable
		assert.equal(code(oco(ob, BUY, { size: 2, ...extra })), ErrorCodes[error]);
		assert.equal(ob.order("o"), undefined);
		assert.equal(ob.order("m")?.size, 1);
		assert.deepEqual(stopIds(ob), []);
	}
});

void test("accountId and stpMode reach both legs", () => {
	const ob = bookAt();
	const account = { accountId: "A", stpMode: EXPIRE_TAKER };
	assert.equal(oco(ob, BUY, account).err, null);
	const { bids, stopBook } = ob.snapshot();
	for (const leg of [bids[0].orders[0], stopBook.bids[0].orders[0]]) {
		assert.equal(leg.accountId, "A");
		assert.equal(leg.stpMode, EXPIRE_TAKER);
	}

	// A self-trade against the limit leg is prevented
	const own = ob.limit({ id: "a", side: SELL, size: 1, price: 90, ...account });
	assert.equal(code(own), ErrorCodes[ERROR.STP_TRIGGERED]);
	assert.equal(ob.order("o")?.size, 1);

	// The triggered stop leg applies STP too
	ask(ob, "t", 1, 110);
	ob.limit({ id: "self", side: SELL, size: 1, price: 110, accountId: "A" });
	const { stopResults } = ob.market({ side: BUY, size: 1 });
	assert.equal(code(stopResults?.[0]), ErrorCodes[ERROR.STP_TRIGGERED]);
	assert.equal(ob.order("self")?.size, 1);
});

void test("postOnly reaches the limit leg only", () => {
	const ob = bookAt();
	assert.equal(oco(ob, BUY, { postOnly: true }).err, null);
	assert.equal(ob.order("o")?.postOnly, true);
	ask(ob, "t", 1, 110);
	ask(ob, "x", 1, 110);
	const { stopResults } = ob.market({ side: BUY, size: 1 });
	assert.equal(stopResults?.[0].err, null);
	assert.deepEqual(
		stopResults?.[0].done.map((o) => o.id),
		["x", "o"],
	);
});

for (const stpMode of [EXPIRE_MAKER, EXPIRE_BOTH]) {
	void test(`${stpMode} removal of the limit leg takes the stop too`, () => {
		const ob = bookAt();
		oco(ob, BUY, { accountId: "A" });
		const { stpExpired } = ob.limit({
			id: "a",
			side: SELL,
			size: 1,
			price: 90,
			accountId: "A",
			stpMode,
		});
		assert.deepEqual(
			stpExpired?.map((o) => [o.id, o.type]),
			[["o", OrderType.LIMIT]],
		);
		assert.deepEqual(stopIds(ob), []);
	});
}

void test("an untouched OCO still works", () => {
	const ob = bookAt();
	const { err, done } = oco(ob, BUY, { size: 2 });
	assert.equal(err, null);
	assert.equal(done[0].type, OrderType.STOP_LIMIT);
	assert.equal(ob.order("o")?.ocoStopPrice, 110);
	assert.deepEqual(stopIds(ob), ["o"]);
	ob.market({ side: SELL, size: 1 });
	assert.equal(ob.order("o")?.size, 1);
	assert.equal(ob.order("o")?.ocoStopPrice, undefined);
	assert.deepEqual(stopIds(ob), []);
});
