import assert from "node:assert/strict";
import test from "node:test";
import { ERROR, ErrorCodes } from "../src/errors";
import { OrderBook } from "../src/orderbook";
import {
	type OCOOrderOptions,
	OrderType,
	SelfTradePreventionMode,
	Side,
	type Snapshot,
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

// A buy OCO of size 5 as an old version could save it
const oldSnapshot = (ocoStopPrice?: number, withStop = true): Snapshot => ({
	bids: [
		{
			price: 90,
			orders: [
				{
					id: "o",
					type: OrderType.LIMIT,
					side: BUY,
					size: 5,
					origSize: 5,
					price: 90,
					time: 1,
					timeInForce: TimeInForce.GTC,
					makerQty: 5,
					takerQty: 0,
					...(ocoStopPrice !== undefined ? { ocoStopPrice } : {}),
				},
			],
		},
	],
	asks: [],
	stopBook: {
		bids: withStop
			? [
					{
						price: 110,
						orders: [
							{
								id: "o",
								type: OrderType.STOP_LIMIT,
								side: BUY,
								size: 5,
								price: 111,
								stopPrice: 110,
								isOCO: true,
								timeInForce: TimeInForce.GTC,
								time: 1,
							},
						],
					},
				]
			: [],
		asks: [],
	},
	ts: 1,
	lastOp: 3,
});

for (const [name, ocoStopPrice, withStop] of [
	["a missing", undefined, true],
	["a wrong", 120, true],
	["a dangling", 120, false],
] as const) {
	const restore = () => {
		const snapshot = oldSnapshot(ocoStopPrice, withStop);
		const ob = new OrderBook({ snapshot });
		// The caller's snapshot is left alone
		assert.deepEqual(snapshot, oldSnapshot(ocoStopPrice, withStop));
		return ob;
	};

	void test(`restoring ${name} OCO link: fill`, () => {
		for (const size of [1, 5]) {
			const ob = restore();
			const { err, quantityLeft } = ob.market({ side: SELL, size });
			assert.equal(err, null);
			assert.equal(quantityLeft, 0);
			assert.equal(ob.order("o")?.size, size === 5 ? undefined : 4);
			assert.deepEqual(stopIds(ob), []);
		}
	});

	void test(`restoring ${name} OCO link: cancel`, () => {
		const ob = restore();
		const canceled = ob.cancel("o");
		assert.equal(canceled?.order?.id, "o");
		assert.equal(canceled?.stopOrder?.id, withStop ? "o" : undefined);
		assert.equal(ob.order("o"), undefined);
		assert.deepEqual(stopIds(ob), []);
	});

	void test(`restoring ${name} OCO link: modify`, () => {
		const ob = restore();
		assert.equal(ob.modify("o", { size: 2 }).err, null);
		assert.equal(ob.order("o")?.size, 2);
		const { stopBook } = ob.snapshot();
		assert.deepEqual(
			stopBook.bids.map((level) => level.orders.map((o) => o.size)),
			withStop ? [[2]] : [],
		);
		assert.equal(ob.order("o")?.ocoStopPrice, withStop ? 110 : undefined);
	});
}

void test("restoring drops an OCO stop without its limit order", () => {
	for (const change of [{ side: SELL }, { id: "other" }]) {
		const snapshot = oldSnapshot(110);
		const { bids, asks } = snapshot.stopBook;
		Object.assign(bids[0].orders[0], change);
		if (change.side === SELL) asks.push(...bids.splice(0));
		const ob = new OrderBook({ snapshot });
		assert.deepEqual(stopIds(ob), []);
		assert.equal(ob.order("o")?.ocoStopPrice, undefined);
		assert.equal(ob.cancel("o")?.stopOrder, undefined);
	}
});

void test("restoring drops an OCO stop whose limit order has traded", () => {
	const snapshot = oldSnapshot(110);
	snapshot.bids[0].orders[0].origSize = 8;
	const ob = new OrderBook({ snapshot });
	assert.deepEqual(stopIds(ob), []);
	assert.equal(ob.order("o")?.size, 5);
	assert.equal(ob.order("o")?.ocoStopPrice, undefined);
});

void test("restoring gives an OCO stop the size of its limit order", () => {
	const snapshot = oldSnapshot(110);
	Object.assign(snapshot.bids[0].orders[0], { size: 2, origSize: 2 });
	const ob = new OrderBook({ snapshot });
	assert.equal(ob.snapshot().stopBook.bids[0].orders[0].size, 2);
	assert.equal(snapshot.stopBook.bids[0].orders[0].size, 5);
});

void test("restoring keeps one of two OCO stops with the same ID", () => {
	for (const [link, expected] of [
		[110, 110],
		[120, 120],
	]) {
		const snapshot = oldSnapshot(link);
		const [level] = snapshot.stopBook.bids;
		const other = { ...level.orders[0], price: 121, stopPrice: 120 };
		snapshot.stopBook.bids.push({ price: 120, orders: [other] });
		const ob = new OrderBook({ snapshot });
		assert.deepEqual(
			ob.snapshot().stopBook.bids.map((l) => l.price),
			[expected],
		);
		assert.equal(ob.order("o")?.ocoStopPrice, expected);
	}
});

void test("restoring leaves an ordinary stop with the same ID unlinked", () => {
	const snapshot = oldSnapshot(110);
	Object.assign(snapshot.stopBook.bids[0].orders[0], { isOCO: false });
	const ob = new OrderBook({ snapshot });
	const canceled = ob.cancel("o");
	assert.equal(canceled?.order?.id, "o");
	assert.equal(canceled?.stopOrder, undefined);
	assert.deepEqual(stopIds(ob), ["o"]);
});

void test("restoring works without a stop book", () => {
	const { stopBook: _, ...snapshot } = oldSnapshot(110);
	const ob = new OrderBook({ snapshot: snapshot as Snapshot });
	assert.equal(ob.order("o")?.size, 5);
	assert.equal(ob.order("o")?.ocoStopPrice, undefined);
});

void test("restoring without a link keeps the newest of two OCO stops", () => {
	for (const time of [0, 2]) {
		const snapshot = oldSnapshot();
		const [level] = snapshot.stopBook.bids;
		const other = { ...level.orders[0], price: 121, stopPrice: 120, time };
		snapshot.stopBook.bids.push({ price: 120, orders: [other] });
		const ob = new OrderBook({ snapshot });
		assert.equal(ob.order("o")?.ocoStopPrice, time === 2 ? 120 : 110);
		assert.deepEqual(stopIds(ob), ["o"]);
	}
});
