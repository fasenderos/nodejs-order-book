import assert from "node:assert/strict";
import test from "node:test";
import { CustomError, ERROR, ErrorCodes } from "../src/errors";
import * as entry from "../src/index";
import { OrderBook } from "../src/orderbook";
import {
	type IProcessOrder,
	type JournalLog,
	type OCOOrderOptions,
	SelfTradePreventionMode,
	Side,
	type Snapshot,
	type StopLimitOrderOptions,
	TimeInForce,
} from "../src/types";
import { bookAt, stopIds } from "./helpers";

const { BUY, SELL } = Side;
const code = (response: IProcessOrder) =>
	(response.err as { code: number } | null)?.code;

const stopLimit = (ob: OrderBook, extra: Partial<StopLimitOrderOptions> = {}) =>
	ob.stopLimit({
		id: "a",
		side: BUY,
		size: 1,
		price: 120,
		stopPrice: 110,
		...extra,
	});
const oco = (ob: OrderBook, extra: Partial<OCOOrderOptions> = {}) =>
	ob.oco({
		id: "a",
		side: BUY,
		size: 1,
		price: 90,
		stopPrice: 110,
		stopLimitPrice: 120,
		...extra,
	});
const assertUntouched = (ob: OrderBook) => {
	assert.deepEqual(ob.depth(), [[], []]);
	assert.deepEqual(stopIds(ob), []);
};

const levels = ({ bids, asks, stopBook }: Snapshot) => [
	...bids,
	...asks,
	...stopBook.bids,
	...stopBook.asks,
];

const create = (stpMode: SelfTradePreventionMode) => [
	(ob: OrderBook) => ob.market({ side: BUY, size: 1, stpMode }),
	(ob: OrderBook) =>
		ob.limit({ id: "a", side: BUY, size: 1, price: 90, stpMode }),
	(ob: OrderBook) =>
		ob.stopMarket({ side: BUY, size: 1, stopPrice: 110, stpMode }),
	(ob: OrderBook) => stopLimit(ob, { stpMode }),
	(ob: OrderBook) => oco(ob, { stpMode }),
];

void test("an unknown stpMode is rejected", () => {
	for (const unknown of ["expire_taker", ""]) {
		for (const run of create(unknown as SelfTradePreventionMode)) {
			const ob = bookAt();
			ob.limit({ id: "maker", side: SELL, size: 1, price: 105 });
			const before = ob.depth();
			assert.equal(code(run(ob)), ErrorCodes[ERROR.INVALID_STP_MODE]);
			assert.deepEqual(ob.depth(), before);
			assert.deepEqual(stopIds(ob), []);
		}
	}
});

void test("a null or undefined stpMode is not set", () => {
	for (const unset of [null, undefined]) {
		for (const run of create(unset as unknown as SelfTradePreventionMode)) {
			const ob = bookAt();
			ob.limit({ id: "maker", side: SELL, size: 1, price: 105 });
			assert.equal(run(ob).err, null);
		}
	}
});

void test("postOnly on a stop-limit is rejected", () => {
	const ob = bookAt();
	const response = stopLimit(ob, { postOnly: true });
	assert.equal(code(response), ErrorCodes[ERROR.INVALID_POST_ONLY]);
	assertUntouched(ob);

	assert.equal(stopLimit(ob, { postOnly: false }).err, null);
	assert.equal(oco(bookAt(), { postOnly: true }).err, null);
});

void test("OCO checks its stop leg's time in force", () => {
	for (const tif of ["XYZ", ""]) {
		const ob = bookAt();
		const response = oco(ob, { stopLimitTimeInForce: tif as TimeInForce });
		assert.equal(code(response), ErrorCodes[ERROR.INVALID_TIF]);
		assertUntouched(ob);
	}
	const unset = null as unknown as TimeInForce;
	assert.equal(oco(bookAt(), { stopLimitTimeInForce: unset }).err, null);
});

void test("OCO checks its stop leg's price", () => {
	const buy = { side: BUY, price: 90, stopPrice: 110 };
	const sell = { side: SELL, price: 110, stopPrice: 90 };
	for (const options of [
		{ ...buy, stopLimitPrice: 109 },
		{ ...sell, stopLimitPrice: 91 },
	]) {
		const ob = bookAt();
		const response = oco(ob, options);
		assert.equal(code(response), ErrorCodes[ERROR.INVALID_CONDITIONAL_ORDER]);
		assertUntouched(ob);
	}
	for (const options of [
		{ ...buy, stopLimitPrice: 110 },
		{ ...sell, stopLimitPrice: 90 },
	]) {
		assert.equal(oco(bookAt(), options).err, null);
	}
});

const BAD_SIZES = [0.5, 1.1, 2 ** 53, -1, 0, Number.NaN, "1" as never];

void test("a size that is not a positive safe integer is rejected", () => {
	for (const size of BAD_SIZES) {
		for (const [run, error] of [
			[(ob) => ob.market({ side: BUY, size }), ERROR.INSUFFICIENT_QUANTITY],
			[
				(ob) => ob.stopMarket({ side: BUY, size, stopPrice: 110 }),
				ERROR.INSUFFICIENT_QUANTITY,
			],
			[
				(ob) => ob.limit({ id: "a", side: BUY, size, price: 90 }),
				ERROR.INVALID_QUANTITY,
			],
			[(ob) => stopLimit(ob, { size }), ERROR.INVALID_QUANTITY],
			[(ob) => oco(ob, { size }), ERROR.INVALID_QUANTITY],
		] as Array<[(ob: OrderBook) => IProcessOrder, ERROR]>) {
			const ob = bookAt();
			assert.equal(code(run(ob)), ErrorCodes[error], `size ${size}`);
			assertUntouched(ob);
		}
		const ob = bookAt();
		ob.limit({ id: "a", side: BUY, size: 3, price: 90 });
		assert.equal(
			code(ob.modify("a", { size })),
			ErrorCodes[ERROR.INVALID_PRICE_OR_QUANTITY],
		);
		assert.deepEqual(ob.depth(), [[], [[90, 3]]]);
	}
	const max = Number.MAX_SAFE_INTEGER;
	const ob = bookAt();
	const options = { id: "a", side: BUY, size: max, price: 90.5 };
	assert.equal(ob.limit(options).err, null);
	assert.deepEqual(ob.depth(), [[], [[90.5, max]]]);
});

void test("a snapshot with a decimal size is rejected", () => {
	const source = bookAt();
	source.limit({ id: "a", side: BUY, size: 1, price: 90 });
	source.limit({ id: "b", side: SELL, size: 1, price: 120 });
	stopLimit(source, { id: "c" });
	source.stopMarket({ id: "d", side: SELL, size: 1, stopPrice: 80 });
	const { length } = levels(source.snapshot());
	assert.equal(length, 4);
	for (let i = 0; i < length; i++) {
		const snapshot = source.snapshot();
		levels(snapshot)[i].orders[0].size = 0.5;
		assert.throws(
			() => new OrderBook({ snapshot }),
			CustomError(ERROR.INVALID_QUANTITY),
		);
	}
	assert.doesNotThrow(() => new OrderBook({ snapshot: source.snapshot() }));
});

void test("a snapshot with a price that is not a positive number is rejected", () => {
	const source = bookAt();
	source.limit({ id: "a", side: BUY, size: 1, price: 90 });
	source.limit({ id: "b", side: SELL, size: 1, price: 120 });
	stopLimit(source, { id: "c" });
	const { length } = levels(source.snapshot());
	assert.equal(length, 3);
	for (let i = 0; i < length; i++) {
		for (const price of ["100", 0, Number.NaN]) {
			const snapshot = source.snapshot();
			Object.assign(levels(snapshot)[i].orders[0], { price });
			assert.throws(
				() => new OrderBook({ snapshot }),
				CustomError(ERROR.INVALID_PRICE),
			);
		}
	}
});

void test("FOK is filled when the volume of the side exceeds the safe integers", () => {
	const ob = new OrderBook();
	ob.limit({ id: "a", side: SELL, size: Number.MAX_SAFE_INTEGER, price: 1 });
	ob.limit({ id: "b", side: SELL, size: 2, price: 2 });
	ob.market({ side: BUY, size: Number.MAX_SAFE_INTEGER - 1 });
	const fok = ob.limit({
		id: "c",
		side: BUY,
		size: 3,
		price: 2,
		timeInForce: TimeInForce.FOK,
	});
	assert.equal(fok.err, null);
	assert.deepEqual(ob.depth(), [[], []]);
});

void test("the volume of a level is exact after it has exceeded the safe integers", () => {
	const ob = new OrderBook();
	ob.limit({ id: "a", side: SELL, size: 3, price: 1 });
	ob.limit({ id: "b", side: SELL, size: Number.MAX_SAFE_INTEGER, price: 1 });
	ob.limit({ id: "c", side: SELL, size: 1, price: 1 });
	ob.market({ side: BUY, size: 1 });
	ob.cancel("b");
	ob.cancel("c");
	assert.deepEqual(ob.depth(), [[[1, 2]], []]);
	const fok = { side: BUY, price: 1, timeInForce: TimeInForce.FOK };
	assert.deepEqual(
		ob.limit({ ...fok, id: "d", size: 3 }).err,
		CustomError(ERROR.LIMIT_ORDER_FOK_NOT_FILLABLE),
	);
	assert.equal(ob.limit({ ...fok, id: "e", size: 2 }).err, null);
});

void test("FOK with STP is filled when a level has exceeded the safe integers", () => {
	const ob = new OrderBook();
	ob.limit({ id: "a", side: SELL, size: Number.MAX_SAFE_INTEGER, price: 1 });
	ob.limit({ id: "b", side: SELL, size: 2, price: 1 });
	ob.limit({ id: "c", side: SELL, size: 10, price: 2 });
	ob.market({ side: BUY, size: Number.MAX_SAFE_INTEGER - 1 });
	const fok = ob.limit({
		id: "d",
		side: BUY,
		size: 3,
		price: 1,
		timeInForce: TimeInForce.FOK,
		accountId: "taker",
		stpMode: SelfTradePreventionMode.EXPIRE_MAKER,
	});
	assert.equal(fok.err, null);
	assert.deepEqual(ob.depth(), [[[2, 10]], []]);
});

void test("a journal with a decimal size is rejected", () => {
	const o = { id: "a", side: BUY, size: 0.5, price: 90 };
	const update = { orderID: "a", orderUpdate: { size: 0.5 } };
	const valid = { opId: 1, ts: 1, op: "l", o: { ...o, size: 1 } };
	for (const journal of [
		[{ ...valid, o }],
		[valid, { opId: 2, ts: 1, op: "u", o: update }],
	] as JournalLog[][]) {
		assert.throws(
			() => new OrderBook({ journal }),
			CustomError(ERROR.INVALID_JOURNAL_LOG),
		);
	}
});

void test("public exports", () => {
	assert.equal(entry.TimeInForce.IOC, "IOC");
	assert.equal(entry.ErrorCodes.STP_TRIGGERED, 1202);
});
