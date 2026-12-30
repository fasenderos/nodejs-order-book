import assert from "node:assert/strict";
import test from "node:test";
import { ERROR, ErrorCodes } from "../src/errors";
import * as entry from "../src/index";
import type { OrderBook } from "../src/orderbook";
import {
	type IProcessOrder,
	type OCOOrderOptions,
	type SelfTradePreventionMode,
	Side,
	type StopLimitOrderOptions,
	type TimeInForce,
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

void test("public exports", () => {
	assert.equal(entry.TimeInForce.IOC, "IOC");
	assert.equal(entry.ErrorCodes.STP_TRIGGERED, 1202);
});
