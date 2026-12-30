import assert from "node:assert/strict";
import test from "node:test";
import { CustomError, ERROR, ErrorCodes } from "../src/errors";
import { OrderBook } from "../src/orderbook";
import { type IProcessOrder, Side, TimeInForce } from "../src/types";
import { bookAt, isolated, stopIds } from "./helpers";

const { BUY, SELL } = Side;
const limit = (ob: OrderBook, id: string) =>
	ob.limit({ id, side: BUY, size: 1, price: 90 });
const stopMarket = (ob: OrderBook, id?: string) =>
	ob.stopMarket({ id, side: BUY, size: 1, stopPrice: 110 });
const stopLimit = (ob: OrderBook, id: string) =>
	ob.stopLimit({ id, side: BUY, size: 1, price: 120, stopPrice: 110 });
const oco = (ob: OrderBook, id: string) =>
	ob.oco({
		id,
		side: BUY,
		size: 1,
		price: 90,
		stopPrice: 110,
		stopLimitPrice: 120,
	});
const code = (response: IProcessOrder) =>
	(response.err as { code: number } | null)?.code;
const DUPLICATE = ErrorCodes[ERROR.ORDER_ALREDY_EXISTS];
// Trades at 110, which triggers the buy stops above
const TRIGGER = `ob.limit({ id: "t", side: "sell", size: 1, price: 110 });
const res = ob.market({ side: "buy", size: 1 });
process.stdout.write(String(res.activated.length));`;

void test("duplicate stop IDs are rejected", () => {
	for (const [first, second] of [
		[stopMarket, stopMarket],
		[stopLimit, stopLimit],
		[stopMarket, stopLimit],
		[stopLimit, stopMarket],
	]) {
		const ob = bookAt();
		assert.equal(first(ob, "a").err, null);
		assert.equal(code(second(ob, "a")), DUPLICATE);
		assert.deepEqual(stopIds(ob), ["a"]);
	}

	const { status, stdout, stderr } = isolated(`const ob = bookAt();
const stop = { id: "a", side: "buy", size: 1, stopPrice: 110 };
ob.stopMarket(stop);
ob.stopMarket(stop);
${TRIGGER}`);
	assert.equal(status, 0, stderr);
	assert.equal(stdout, "1");
});

void test("a limit cannot reuse a pending stop's ID", () => {
	const ob = bookAt();
	stopLimit(ob, "x");
	assert.equal(code(limit(ob, "x")), DUPLICATE);
	assert.equal(code(oco(ob, "x")), DUPLICATE);
	assert.deepEqual(ob.depth(), [[], []]);
});

void test("a stop cannot reuse a resting order's ID", () => {
	const ob = bookAt();
	limit(ob, "x");
	assert.equal(code(stopMarket(ob, "x")), DUPLICATE);
	assert.equal(code(stopLimit(ob, "x")), DUPLICATE);
	assert.deepEqual(stopIds(ob), []);
});

void test("a missing ID is rejected", () => {
	const ob = bookAt();
	for (const missing of [undefined, null]) {
		const id = missing as unknown as string;
		for (const create of [limit, stopLimit, oco]) {
			const { err } = create(ob, id);
			assert.equal((err as { code: number }).code, 1111);
			assert.equal(
				(err as { message: string }).message,
				"Invalid order ID: must be provided",
			);
		}
	}
	assert.deepEqual(ob.depth(), [[], []]);
	assert.deepEqual(stopIds(ob), []);

	const response = stopMarket(ob);
	assert.equal(response.err, null);
	assert.equal(typeof response.done[0].id, "string");
});

void test("built-in property names are ordinary IDs", () => {
	for (const id of ["constructor", "__proto__", "toString"]) {
		const ob = bookAt();
		assert.equal(ob.order(id), undefined);
		assert.equal(ob.cancel(id), undefined);
		assert.equal(limit(ob, id).err, null);
		assert.equal(ob.order(id)?.id, id);
		assert.equal(ob.cancel(id)?.order?.id, id);
		assert.equal(ob.order(id), undefined);
		assert.deepEqual(ob.depth(), [[], []]);
	}
});

void test("a __proto__ stop triggers", () => {
	const { status, stdout, stderr } = isolated(`const ob = bookAt();
ob.stopMarket({ id: "__proto__", side: "buy", size: 1, stopPrice: 110 });
${TRIGGER}`);
	assert.equal(status, 0, stderr);
	assert.equal(stdout, "1");
});

void test("numeric IDs collide with their string form", () => {
	const ob = bookAt();
	const one = 1 as unknown as string;
	assert.equal(limit(ob, one).err, null);
	assert.equal(code(stopLimit(ob, one)), DUPLICATE);
	assert.equal(code(stopLimit(ob, "1")), DUPLICATE);
	assert.equal(ob.cancel("1")?.order?.id, one);
});

void test("a restored snapshot protects stop IDs", () => {
	const ob = bookAt();
	stopMarket(ob, "a");
	const snapshot = JSON.parse(JSON.stringify(ob.snapshot()));
	const restored = new OrderBook({ snapshot });
	assert.equal(code(limit(restored, "a")), DUPLICATE);
	assert.equal(code(stopMarket(restored, "a")), DUPLICATE);
});

void test("a snapshot with two stops with the same ID is rejected", () => {
	const source = bookAt();
	oco(source, "a");
	stopMarket(source, "b");
	source.stopMarket({ id: "c", side: SELL, size: 1, stopPrice: 80 });
	for (const [from, to] of [
		["b", "a"], // An OCO stop and an ordinary one
		["b", "c"],
	]) {
		const snapshot = source.snapshot();
		for (const { orders } of [
			...snapshot.stopBook.bids,
			...snapshot.stopBook.asks,
		]) {
			for (const order of orders) if (order.id === from) order.id = to;
		}
		assert.throws(
			() => new OrderBook({ snapshot }),
			CustomError(ERROR.ORDER_ALREDY_EXISTS),
		);
	}
	assert.doesNotThrow(() => new OrderBook({ snapshot: source.snapshot() }));
});

void test("an ID is free again after a fill, cancel or trigger", () => {
	const ob = bookAt();
	limit(ob, "a");
	ob.market({ side: SELL, size: 1 });
	assert.equal(limit(ob, "a").err, null);
	ob.cancel("a");
	assert.equal(limit(ob, "a").err, null);

	const stops = bookAt();
	stopMarket(stops, "s");
	stops.limit({ id: "t", side: SELL, size: 1, price: 110 });
	assert.equal(stops.market({ side: BUY, size: 1 }).activated.length, 1);
	assert.equal(limit(stops, "s").err, null);
});

void test("a restored stop does not run while its ID is in use", () => {
	for (const timeInForce of Object.values(TimeInForce)) {
		const source = bookAt();
		const stop = { id: "a", side: BUY, size: 3, price: 115, stopPrice: 110 };
		source.stopLimit({ ...stop, timeInForce });
		source.limit({ id: "b", side: BUY, size: 3, price: 90 });
		// Versions before 11 accepted a resting order with the ID of a stop
		const snapshot = source.snapshot();
		snapshot.bids[0].orders[0].id = "a";
		const ob = new OrderBook({ snapshot });

		ob.limit({ id: "t", side: SELL, size: 1, price: 110 });
		const { err, stopResults } = ob.market({ side: BUY, size: 1 });
		assert.equal(err, null);
		assert.equal(stopResults?.length, 1);
		assert.deepEqual(
			[stopResults?.[0].err, stopResults?.[0].quantityLeft],
			[CustomError(ERROR.ORDER_ALREDY_EXISTS), 3],
		);
		assert.deepEqual(ob.depth(), [[], [[90, 3]]]);
		assert.equal(ob.market({ side: SELL, size: 1000 }).quantityLeft, 997);
		assert.deepEqual(ob.depth(), [[], []]);
	}
});

void test("a snapshot with two resting orders with the same ID is rejected", () => {
	const source = bookAt();
	limit(source, "a");
	source.limit({ id: "b", side: BUY, size: 1, price: 80 });
	const snapshot = source.snapshot();
	for (const ids of [["a", "a"], [1, "1"] as unknown as string[]]) {
		snapshot.bids.forEach((level, i) => {
			level.orders[0].id = ids[i];
		});
		assert.throws(
			() => new OrderBook({ snapshot }),
			CustomError(ERROR.ORDER_ALREDY_EXISTS),
		);
	}
});
