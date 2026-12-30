import assert from "node:assert/strict";
import test from "node:test";
import { ERROR, ErrorCodes } from "../src/errors";
import type { OrderBook } from "../src/orderbook";
import {
	type ILimitOrder,
	type IOrder,
	type IProcessOrder,
	type IStopResult,
	type LimitOrderOptions,
	SelfTradePreventionMode,
	Side,
	type StopLimitOrderOptions,
	type StopMarketOrderOptions,
	TimeInForce,
} from "../src/types";
import { bookAt, stopIds } from "./helpers";

const { BUY, SELL } = Side;
const { EXPIRE_MAKER, EXPIRE_TAKER } = SelfTradePreventionMode;

type Extra = Partial<LimitOrderOptions>;
const limit =
	(side: Side) =>
	(ob: OrderBook, id: string, size: number, price: number, extra: Extra = {}) =>
		ob.limit({ id, side, size, price, ...extra });
const bid = limit(BUY);
const ask = limit(SELL);

// Places a stop and checks that it is accepted
const stopMarket = (ob: OrderBook, options: StopMarketOrderOptions) =>
	assert.equal(ob.stopMarket(options).err, null);
const stopLimit = (ob: OrderBook, options: StopLimitOrderOptions) =>
	assert.equal(ob.stopLimit(options).err, null);

const code = (result: IProcessOrder | IStopResult) =>
	(result.err as { code: number } | null)?.code;
const ids = (orders: IOrder[]) => orders.map((o) => o.id);
const fills = (orders: IOrder[]) =>
	orders.map((o) => [o.id, o.size, (o as ILimitOrder).price]);
const results = (response: IProcessOrder): IStopResult[] => {
	assert.ok(response.stopResults);
	return response.stopResults;
};

void test("a sell stop triggers when a buy trades below it", () => {
	const ob = bookAt();
	stopMarket(ob, { id: "s", side: SELL, size: 1, stopPrice: 95 });
	ask(ob, "a", 1, 90);
	assert.deepEqual(ids(ob.market({ side: BUY, size: 1 }).activated), ["s"]);
	assert.deepEqual(stopIds(ob), []);
});

void test("a buy stop triggers when a sell trades above it", () => {
	const ob = bookAt();
	stopMarket(ob, { id: "s", side: BUY, size: 1, stopPrice: 110 });
	bid(ob, "b", 1, 120);
	assert.deepEqual(ids(ob.market({ side: SELL, size: 1 }).activated), ["s"]);
	assert.deepEqual(stopIds(ob), []);
});

void test("a stop does not trigger in the wrong direction", () => {
	const ob = bookAt();
	stopMarket(ob, { id: "s", side: SELL, size: 1, stopPrice: 90 });
	ask(ob, "a", 1, 120);
	assert.deepEqual(ob.market({ side: BUY, size: 1 }).activated, []);
	assert.deepEqual(stopIds(ob), ["s"]);
});

void test("a buy stop does not trigger in the wrong direction", () => {
	const ob = bookAt();
	stopMarket(ob, { id: "s", side: BUY, size: 1, stopPrice: 110 });
	bid(ob, "b", 1, 90);
	assert.deepEqual(ob.market({ side: SELL, size: 1 }).activated, []);
	assert.deepEqual(stopIds(ob), ["s"]);
});

void test("every traded price counts, not only the last one", () => {
	const ob = bookAt();
	stopMarket(ob, { id: "s", side: SELL, size: 1, stopPrice: 95 });
	ask(ob, "a1", 1, 90);
	ask(ob, "a2", 1, 110);
	const response = ob.market({ side: BUY, size: 2 });
	assert.equal(ob.marketPrice, 110);
	assert.deepEqual(ids(response.activated), ["s"]);
});

void test("without a trade no stop triggers", () => {
	const ob = bookAt();
	stopMarket(ob, { id: "s1", side: SELL, size: 1, stopPrice: 95 });
	stopMarket(ob, { id: "s2", side: BUY, size: 1, stopPrice: 105 });
	for (const response of [bid(ob, "b", 1, 90), ask(ob, "a", 1, 110)]) {
		assert.deepEqual(response.activated, []);
		assert.equal(response.stopResults, undefined);
	}
	assert.deepEqual(stopIds(ob).sort(), ["s1", "s2"]);
});

void test("a failing stop does not affect the others", () => {
	const ob = bookAt(100, { enableJournaling: true });
	stopLimit(ob, {
		id: "fok",
		side: BUY,
		size: 50,
		price: 105,
		stopPrice: 105,
		timeInForce: TimeInForce.FOK,
	});
	stopMarket(ob, { id: "sm", side: BUY, size: 1, stopPrice: 104 });
	ask(ob, "a1", 1, 105);
	ask(ob, "a2", 5, 106);

	const response = bid(ob, "T", 1, 105);
	assert.equal(response.err, null);
	assert.equal(response.log?.op, "l");
	const [fok, sm] = results(response);
	assert.equal(fok.order.id, "fok");
	assert.equal(code(fok), ErrorCodes[ERROR.LIMIT_ORDER_FOK_NOT_FILLABLE]);
	assert.equal(sm.order.id, "sm");
	assert.equal(sm.err, null);
	assert.equal(sm.partial?.price, 106);
	assert.equal(sm.partialQuantityProcessed, 1);
	assert.equal(ob.order("a2")?.size, 4);
});

void test("a stop failing on STP does not affect the others", () => {
	const ob = bookAt();
	stopMarket(ob, {
		id: "stp",
		side: BUY,
		size: 1,
		stopPrice: 105,
		accountId: "a",
		stpMode: EXPIRE_TAKER,
	});
	stopMarket(ob, { id: "sm", side: BUY, size: 1, stopPrice: 104 });
	ask(ob, "a1", 1, 105);
	ask(ob, "a2", 5, 106, { accountId: "a" });

	const response = bid(ob, "T", 1, 105);
	assert.equal(response.err, null);
	const [stp, sm] = results(response);
	assert.equal(code(stp), ErrorCodes[ERROR.STP_TRIGGERED]);
	assert.equal(stp.quantityLeft, 1);
	assert.equal(sm.err, null);
	assert.equal(sm.quantityLeft, 0);
	assert.equal(ob.order("a2")?.size, 4);
});

void test("stops run after the submitted order traded and then hit STP", () => {
	const ob = bookAt();
	stopMarket(ob, { id: "s", side: BUY, size: 1, stopPrice: 105 });
	ask(ob, "a1", 1, 110, { accountId: "b" });
	ask(ob, "a2", 1, 111, { accountId: "a" });
	const response = ob.market({
		side: BUY,
		size: 2,
		accountId: "a",
		stpMode: EXPIRE_TAKER,
	});
	assert.equal(code(response), ErrorCodes[ERROR.STP_TRIGGERED]);
	assert.equal(response.quantityLeft, 1);
	assert.deepEqual(ids(response.activated), ["s"]);
	assert.deepEqual(fills(results(response)[0].done), [["a2", 1, 111]]);
});

void test("the submitted order's price ignores stop fills", () => {
	const ob = bookAt();
	ask(ob, "a1", 1, 110);
	ask(ob, "a2", 1, 200);
	stopMarket(ob, { id: "s", side: BUY, size: 1, stopPrice: 110 });
	const response = bid(ob, "T", 1, 110);
	assert.deepEqual(fills(response.done), [
		["a1", 1, 110],
		["T", 1, 110],
		["a2", 1, 200],
	]);
	assert.deepEqual(fills(results(response)[0].done), [["a2", 1, 200]]);
});

void test("the price is not NaN when a stop expires the submitted order's maker", () => {
	const ob = bookAt();
	ask(ob, "a", 10, 110, { accountId: "a" });
	stopMarket(ob, {
		id: "s",
		side: BUY,
		size: 1,
		stopPrice: 110,
		accountId: "a",
		stpMode: EXPIRE_MAKER,
	});
	const response = bid(ob, "T", 4, 110);
	assert.deepEqual(fills(response.done), [["T", 4, 110]]);
	const [stop] = results(response);
	assert.deepEqual(ids(stop.stpExpired ?? []), ["a"]);
	assert.deepEqual(ids(response.stpExpired ?? []), ["a"]);
});

void test("partial belongs to the submitted order", () => {
	const ob = bookAt();
	ask(ob, "a1", 1, 111);
	ask(ob, "a2", 5, 112);
	stopLimit(ob, { id: "s", side: BUY, size: 3, price: 110, stopPrice: 110 });
	const response = ob.market({ side: BUY, size: 2 });
	assert.equal(response.partial?.id, "a2");
	assert.equal(response.partial?.size, 4);
	assert.equal(response.partialQuantityProcessed, 1);
	const [stop] = results(response);
	assert.equal(stop.partial, null);
	assert.equal(stop.partialQuantityProcessed, 0);
	assert.equal(stop.quantityLeft, 3);
	assert.equal(ob.order("s")?.price, 110);
	assert.equal(ob.order("s")?.size, 3);
});

void test("partial falls back to a stop resting untraded", () => {
	const ob = bookAt();
	ask(ob, "a", 1, 110);
	stopLimit(ob, { id: "s", side: BUY, size: 3, price: 105, stopPrice: 105 });
	const response = ob.market({ side: BUY, size: 1 });
	assert.deepEqual(response.partial, ob.order("s"));
	assert.equal(response.partial?.size, 3);
	assert.equal(response.partialQuantityProcessed, 0);
	assert.equal(results(response)[0].partial, null);
});

void test("partial falls back to the last stop that has one", () => {
	const ob = bookAt();
	ask(ob, "a1", 1, 110);
	ask(ob, "a2", 5, 111);
	stopMarket(ob, { id: "s1", side: BUY, size: 2, stopPrice: 110 });
	stopMarket(ob, { id: "s2", side: BUY, size: 1, stopPrice: 109 });
	const response = ob.market({ side: BUY, size: 1 });
	assert.equal(response.partial?.id, "a2");
	assert.equal(response.partial?.size, 2);
	assert.equal(response.partialQuantityProcessed, 1);
	assert.equal(response.quantityLeft, 0);
});

void test("an untraded IOC stop is not reported as partial", () => {
	const ob = bookAt();
	ask(ob, "a", 1, 110);
	stopLimit(ob, {
		id: "s",
		side: BUY,
		size: 3,
		price: 105,
		stopPrice: 105,
		timeInForce: TimeInForce.IOC,
	});
	const response = ob.market({ side: BUY, size: 1 });
	assert.deepEqual(ids(response.activated), ["s"]);
	assert.equal(response.partial, null);
	assert.equal(ob.order("s"), undefined);
});

void test("each stop reports its own maker partial", () => {
	const ob = bookAt();
	ask(ob, "a", 5, 110);
	stopMarket(ob, { id: "s", side: BUY, size: 2, stopPrice: 110 });
	const response = ob.market({ side: BUY, size: 1 });
	assert.equal(response.partial?.size, 4);
	assert.equal(response.partialQuantityProcessed, 1);
	const [stop] = results(response);
	assert.equal(stop.partial?.id, "a");
	assert.equal(stop.partial?.size, 2);
	assert.equal(stop.partialQuantityProcessed, 2);
});

void test("the remainder rests before stops run", () => {
	const ob = bookAt();
	ask(ob, "a", 1, 110);
	stopLimit(ob, { id: "S", side: BUY, size: 5, price: 110, stopPrice: 110 });
	bid(ob, "T", 3, 110);
	const { bids } = ob.snapshot();
	assert.equal(bids.length, 1);
	assert.deepEqual(fills(bids[0].orders), [
		["T", 2, 110],
		["S", 5, 110],
	]);
});

void test("a stop can trade against the remainder", () => {
	const ob = bookAt();
	ask(ob, "a", 1, 90);
	stopMarket(ob, { id: "s", side: SELL, size: 1, stopPrice: 95 });
	const response = bid(ob, "T", 5, 90);
	assert.equal(response.quantityLeft, 4);
	assert.equal(response.partial?.id, "T");
	assert.equal(response.partial?.size, 4);
	assert.equal(response.partialQuantityProcessed, 1);
	const [stop] = results(response);
	assert.equal(stop.partial?.id, "T");
	assert.equal(stop.partial?.size, 3);
	assert.equal(ob.order("T")?.size, 3);
});

void test("an OCO stop cancels its limit leg as soon as it triggers", () => {
	const ob = bookAt();
	ob.oco({
		id: "oco",
		side: BUY,
		size: 1,
		price: 90,
		stopPrice: 105,
		stopLimitPrice: 105,
	});
	stopMarket(ob, { id: "s", side: SELL, size: 1, stopPrice: 95 });
	bid(ob, "b1", 1, 106);
	bid(ob, "b2", 1, 95);
	// Trades at 106 and 95. "s" runs first, and the OCO limit is the best bid left
	const response = ob.market({ side: SELL, size: 2 });
	assert.deepEqual(ids(response.activated), ["s", "oco"]);
	const [stop] = results(response);
	assert.deepEqual(stop.done, []);
	assert.equal(stop.partial, null);
	assert.equal(stop.quantityLeft, 1);
	assert.equal(ob.order("oco")?.price, 105);
	assert.equal(ob.order("oco")?.size, 1);
	assert.deepEqual(ob.depth(), [[], [[105, 1]]]);
});

void test("oco triggers stops, which can trade against its limit leg", () => {
	const ob = bookAt();
	stopMarket(ob, { id: "s", side: SELL, size: 1, stopPrice: 95 });
	ask(ob, "a", 1, 90);
	const response = ob.oco({
		id: "oco",
		side: BUY,
		size: 3,
		price: 92,
		stopPrice: 110,
		stopLimitPrice: 110,
	});
	assert.equal(response.err, null);
	assert.deepEqual(ids(response.activated), ["s"]);
	assert.equal(results(response)[0].partial?.id, "oco");
	assert.equal(ob.order("oco")?.size, 1);
	assert.deepEqual(stopIds(ob), []);
});

void test("modify triggers stops", () => {
	const ob = bookAt();
	stopMarket(ob, { id: "s", side: SELL, size: 1, stopPrice: 95 });
	ask(ob, "a", 1, 90);
	bid(ob, "b", 1, 80);
	const response = ob.modify("b", { price: 90 });
	assert.deepEqual(ids(response.activated), ["s"]);
	assert.equal(results(response)[0].quantityLeft, 1);
});

void test("buy and sell stops that trigger each other terminate", () => {
	const ob = bookAt();
	const expected: string[] = [];
	// Each stop trades against the remainder of the previous one, at the price
	// that triggers the next, and rests its own remainder
	for (let i = 1; i <= 4; i++) {
		const [low, high] = [100 - 10 * i, 100 + 10 * i];
		stopLimit(ob, {
			id: `sell${i}`,
			side: SELL,
			size: 2,
			price: low - 10,
			stopPrice: low,
		});
		stopLimit(ob, {
			id: `buy${i}`,
			side: BUY,
			size: 2,
			price: high + 10,
			stopPrice: high,
		});
		expected.push(`sell${i}`, `buy${i}`);
	}
	ask(ob, "a", 1, 90);
	const response = bid(ob, "T", 2, 110);
	assert.deepEqual(ids(response.activated), expected);
	assert.deepEqual(stopIds(ob), []);
});

void test("a stop without liquidity reports its whole size", () => {
	const ob = bookAt();
	ask(ob, "a", 1, 110);
	stopMarket(ob, { id: "s", side: BUY, size: 5, stopPrice: 110 });
	const [stop] = results(ob.market({ side: BUY, size: 1 }));
	assert.equal(stop.quantityLeft, 5);
	assert.equal(stop.err, null);
	assert.equal(stop.partial, null);
	assert.deepEqual(stop.done, []);
});

void test("long stop chains do not overflow the stack", () => {
	const ob = bookAt();
	const length = 20_000;
	for (let i = 0; i < length; i++) {
		ask(ob, `a${i}`, 1, 101 + i);
		stopMarket(ob, { id: `s${i}`, side: BUY, size: 1, stopPrice: 101 + i });
	}
	const start = performance.now();
	const response = ob.market({ side: BUY, size: 1 });
	assert.ok(performance.now() - start < 5000);
	assert.equal(response.activated.length, length);
	assert.equal(results(response).length, length);
});

void test("stops run in the order they were triggered", () => {
	const ob = bookAt();
	stopMarket(ob, { id: "third", side: BUY, size: 1, stopPrice: 115 });
	stopMarket(ob, { id: "second", side: BUY, size: 1, stopPrice: 104 });
	stopMarket(ob, { id: "first", side: BUY, size: 1, stopPrice: 105 });
	ask(ob, "a1", 1, 105);
	ask(ob, "a2", 1, 115);
	ask(ob, "a3", 1, 116);
	ask(ob, "a4", 1, 117);
	// "first" trades at 115 and triggers "third", which waits for "second"
	const response = ob.market({ side: BUY, size: 1 });
	assert.deepEqual(ids(response.activated), ["first", "second", "third"]);
	assert.deepEqual(
		results(response).map((r) => r.order),
		response.activated,
	);
	assert.deepEqual(
		results(response).map((r) => ids(r.done)),
		[["a2"], ["a3"], ["a4"]],
	);
	assert.deepEqual(ids(response.done), ["a1", "a2", "a3", "a4"]);
});

void test("a triggered stop's ID is free once it is filled", () => {
	const ob = bookAt();
	ask(ob, "a1", 1, 110);
	ask(ob, "a2", 1, 111);
	stopLimit(ob, { id: "s", side: BUY, size: 1, price: 111, stopPrice: 110 });
	const response = ob.market({ side: BUY, size: 1 });
	assert.equal(results(response)[0].quantityLeft, 0);
	assert.equal(bid(ob, "s", 1, 90).err, null);
	assert.equal(ob.order("s")?.price, 90);
});
