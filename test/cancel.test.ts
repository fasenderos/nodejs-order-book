import assert from "node:assert/strict";
import test from "node:test";
import type { OrderBook } from "../src/orderbook";
import { Side } from "../src/types";
import { bookAt, stopIds } from "./helpers";

const { BUY, SELL } = Side;

const sellStop = (ob: OrderBook, id: string, stopPrice = 95) =>
	ob.stopMarket({ id, side: SELL, size: 1, stopPrice });

// Trades at 90, which triggers any pending sell stop above it
const drop = (ob: OrderBook) => {
	ob.limit({ id: "a", side: SELL, size: 1, price: 90 });
	return ob.market({ side: BUY, size: 1 }).activated.map((o) => o.id);
};

const assertStopCancelled = (ob: OrderBook, id: string) => {
	const response = ob.cancel(id);
	assert.equal(response?.stopOrder?.id, id);
	assert.equal(response?.order, undefined);
	assert.deepEqual(stopIds(ob), []);
	assert.deepEqual(drop(ob), []);
};

void test("cancels a pending stop-limit order", () => {
	const ob = bookAt();
	ob.stopLimit({ id: "s", side: SELL, size: 1, stopPrice: 95, price: 90 });
	assertStopCancelled(ob, "s");
});

void test("cancels a pending stop-market order", () => {
	const ob = bookAt();
	sellStop(ob, "s");
	assertStopCancelled(ob, "s");
});

void test("cancels a stop-market order by its generated ID", () => {
	const ob = bookAt();
	const { done } = ob.stopMarket({ side: SELL, size: 1, stopPrice: 95 });
	assertStopCancelled(ob, done[0].id);
});

void test("only the named stop is cancelled", () => {
	const ob = bookAt();
	sellStop(ob, "s1");
	sellStop(ob, "s2");
	ob.cancel("s1");
	assert.deepEqual(stopIds(ob), ["s2"]);
	assert.deepEqual(drop(ob), ["s2"]);
});

void test("cancelling an OCO returns both legs", () => {
	const ob = bookAt();
	ob.oco({
		id: "o",
		side: SELL,
		size: 1,
		price: 110,
		stopPrice: 95,
		stopLimitPrice: 90,
	});
	const response = ob.cancel("o");
	assert.equal(response?.order?.id, "o");
	assert.equal(response?.stopOrder?.id, "o");
	assert.deepEqual(stopIds(ob), []);
});

void test("cancelling an unknown or already cancelled ID returns undefined", () => {
	const ob = bookAt();
	sellStop(ob, "s");
	assert.equal(ob.cancel("nope"), undefined);
	ob.cancel("s");
	assert.equal(ob.cancel("s"), undefined);
});

void test("a stop with a numeric ID is cancelled by its string form", () => {
	const ob = bookAt();
	sellStop(ob, 1 as unknown as string);
	sellStop(ob, "2");
	assert.equal(String(ob.cancel("1")?.stopOrder?.id), "1");
	assert.deepEqual(stopIds(ob), ["2"]);
	assert.deepEqual(drop(ob), ["2"]);
});

void test("the ID of a cancelled stop can be reused", () => {
	const ob = bookAt();
	sellStop(ob, "s");
	ob.cancel("s");
	assert.equal(sellStop(ob, "s").err, null);
	assert.deepEqual(stopIds(ob), ["s"]);
});

void test("cancelling a stop is logged", () => {
	const ob = bookAt(100, { enableJournaling: true });
	sellStop(ob, "s");
	const { lastOp } = ob;
	const log = ob.cancel("s")?.log;
	assert.equal(log?.op, "d");
	assert.deepEqual(log?.o, { orderID: "s" });
	assert.equal(ob.lastOp, lastOp + 1);
});
