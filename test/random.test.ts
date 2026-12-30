import assert from "node:assert/strict";
import test from "node:test";
import { ERROR, ErrorCodes } from "../src/errors";
import { OrderBook } from "../src/orderbook";
import {
	type CreateOrderOptions,
	type ICancelOrder,
	type IProcessOrder,
	type IStopLimitOrder,
	type JournalLog,
	type ModifyOrderOptions,
	OrderType,
	SelfTradePreventionMode,
	Side,
	type Snapshot,
	TimeInForce,
} from "../src/types";
import { state } from "./helpers";

const { BUY, SELL } = Side;
const STEPS = 300;
const MIN_PRICE = 90;
const MAX_PRICE = 110;
const IDS = Array.from({ length: 40 }, (_, i) => `id${i}`);

// `SEEDS=7 npm run test:ci` runs only seed 7, `SEEDS=40-540` a range
const [FIRST_SEED, LAST_SEED = FIRST_SEED] = (process.env.SEEDS ?? "0-59")
	.split("-")
	.map(Number);

type Operation =
	| CreateOrderOptions
	| ({ type: "modify" } & ModifyOrderOptions)
	| { type: "cancel"; orderID: string };

/** How many times each interesting event happened, over all the seeds */
const seen = {
	trade: 0,
	"triggered buy stop": 0,
	"triggered sell stop": 0,
	"triggered OCO stop": 0,
	"failing stop": 0,
	"OCO that trades on entry": 0,
	"modify that trades": 0,
	"modified OCO": 0,
	"cancelled stop": 0,
	"cancelled OCO": 0,
	"duplicate ID": 0,
	"FOK not fillable": 0,
	"post-only rejection": 0,
	[SelfTradePreventionMode.EXPIRE_MAKER]: 0,
	[SelfTradePreventionMode.EXPIRE_TAKER]: 0,
	[SelfTradePreventionMode.EXPIRE_BOTH]: 0,
};

/** Seeded random numbers in [0, 1) */
const mulberry32 = (seed: number) => () => {
	seed = (seed + 0x6d2b79f5) | 0;
	let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
	t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
	return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};

const randomOperation = (
	random: () => number,
	marketPrice: number,
): Operation => {
	const int = (min: number, max: number) =>
		min + Math.floor(random() * (max - min + 1));
	const pick = <T>(values: T[]): T => values[int(0, values.length - 1)];
	// Stop prices must be on one side of the market price to be accepted
	const above = (price: number) =>
		int(Math.min(price + 1, MAX_PRICE), MAX_PRICE);
	const below = (price: number) =>
		int(MIN_PRICE, Math.max(price - 1, MIN_PRICE));

	const id = pick(IDS);
	const side = pick([BUY, SELL]);
	const size = int(1, 10);
	const price = int(MIN_PRICE, MAX_PRICE);
	const timeInForce = pick(Object.values(TimeInForce));
	const market = marketPrice || 100;
	const stopPrice = side === BUY ? above(market) : below(market);
	const stopLimitPrice =
		side === BUY ? int(stopPrice, MAX_PRICE) : int(MIN_PRICE, stopPrice);
	const base = {
		side,
		size,
		accountId: pick(["A", "B", "C"]),
		stpMode: pick([undefined, ...Object.values(SelfTradePreventionMode)]),
	};

	const roll = random();
	if (roll < 0.3) {
		const postOnly = random() < 0.2;
		return {
			type: OrderType.LIMIT,
			...base,
			id,
			price,
			// Most orders must rest, or the book stays empty
			timeInForce: random() < 0.6 ? TimeInForce.GTC : timeInForce,
			postOnly,
		};
	}
	if (roll < 0.38) return { type: OrderType.MARKET, ...base };
	if (roll < 0.46) {
		// Without an ID, one is generated
		const stopId = random() < 0.2 ? undefined : id;
		return { type: OrderType.STOP_MARKET, ...base, id: stopId, stopPrice };
	}
	if (roll < 0.54) {
		return {
			type: OrderType.STOP_LIMIT,
			...base,
			id,
			price: stopLimitPrice,
			stopPrice,
			timeInForce,
		};
	}
	if (roll < 0.76) {
		return {
			type: OrderType.OCO,
			...base,
			id,
			price: side === BUY ? below(market) : above(market),
			stopPrice,
			stopLimitPrice,
			timeInForce: random() < 0.6 ? TimeInForce.GTC : timeInForce,
			stopLimitTimeInForce: pick(Object.values(TimeInForce)),
			postOnly: random() < 0.2,
		};
	}
	if (roll < 0.88) {
		const orderUpdate = pick([{ price }, { size }, { price, size }]);
		return { type: "modify", orderID: id, orderUpdate };
	}
	return { type: "cancel", orderID: id };
};

const run = (
	ob: OrderBook,
	operation: Operation,
): IProcessOrder | ICancelOrder | undefined => {
	switch (operation.type) {
		case "modify":
			return ob.modify(operation.orderID, operation.orderUpdate);
		case "cancel":
			return ob.cancel(operation.orderID);
		default:
			return ob.createOrder(operation);
	}
};

const countEvents = (
	operation: Operation,
	// undefined when the operation cannot trade
	submittedSize: number | undefined,
	wasOCO: boolean,
	response: IProcessOrder | ICancelOrder | undefined,
) => {
	if (response === undefined) return;
	if (!("done" in response)) {
		if (response.stopOrder !== undefined) {
			seen[response.order ? "cancelled OCO" : "cancelled stop"]++;
		}
		return;
	}
	const code = response.err?.code;
	if (operation.type === "modify" && wasOCO && response.err === null) {
		seen["modified OCO"]++;
	}
	if (submittedSize !== undefined && response.quantityLeft < submittedSize) {
		seen.trade++;
		if (operation.type === OrderType.OCO) seen["OCO that trades on entry"]++;
		if (operation.type === "modify") seen["modify that trades"]++;
	}
	if (code === ErrorCodes[ERROR.ORDER_ALREDY_EXISTS]) seen["duplicate ID"]++;
	if (code === ErrorCodes[ERROR.LIMIT_ORDER_FOK_NOT_FILLABLE]) {
		seen["FOK not fillable"]++;
	}
	if (code === ErrorCodes[ERROR.LIMIT_ORDER_POST_ONLY]) {
		seen["post-only rejection"]++;
	}
	for (const { order, err } of response.stopResults ?? []) {
		seen[order.side === BUY ? "triggered buy stop" : "triggered sell stop"]++;
		if ((order as IStopLimitOrder).isOCO) seen["triggered OCO stop"]++;
		if (err !== null) seen["failing stop"]++;
	}
	if ("stpMode" in operation && operation.stpMode !== undefined) {
		const { EXPIRE_MAKER, NONE } = SelfTradePreventionMode;
		const fromStops = (response.stopResults ?? []).flatMap(
			(result) => result.stpExpired ?? [],
		).length;
		const expired = (response.stpExpired?.length ?? 0) > fromStops;
		const stopped = code === ErrorCodes[ERROR.STP_TRIGGERED];
		const { stpMode } = operation;
		if (stpMode !== NONE && (stpMode === EXPIRE_MAKER ? expired : stopped)) {
			seen[stpMode]++;
		}
	}
};

const checkBook = (ob: OrderBook) => {
	const { marketPrice } = ob;
	const { bids, asks, stopBook } = ob.snapshot();
	const levels = [...bids, ...asks];
	const orders = levels.flatMap((level) => level.orders);
	const stops = [...stopBook.bids, ...stopBook.asks].flatMap(
		(level) => level.orders,
	);
	const orderById = new Map(orders.map((o) => [o.id, o]));
	const stopById = new Map(stops.map((o) => [o.id, o as IStopLimitOrder]));

	const bestBid = Math.max(...bids.map((level) => level.price));
	const bestAsk = Math.min(...asks.map((level) => level.price));
	assert.ok(bestBid < bestAsk, `crossed book: ${bestBid} >= ${bestAsk}`);

	assert.equal(orderById.size, orders.length, "two orders with the same ID");
	assert.equal(stopById.size, stops.length, "two stops with the same ID");
	for (const order of orders) {
		const { id, side, size, ocoStopPrice } = order;
		assert.deepEqual(ob.order(id), order, `wrong order ${id} in the index`);
		const stop = stopById.get(id);
		if (ocoStopPrice === undefined) {
			assert.equal(stop, undefined, `order ${id} shares its ID with a stop`);
		} else {
			assert.deepEqual(
				stop && [stop.isOCO, stop.side, stop.size, stop.stopPrice],
				[true, side, size, ocoStopPrice],
				`OCO order ${id} does not match its stop`,
			);
		}
	}
	// Also the IDs that must not be in the index: filled, cancelled or pending
	for (const id of IDS) {
		assert.equal(
			ob.order(id) !== undefined,
			orderById.has(id),
			`order ${id} in the index does not match the book`,
		);
	}
	for (const { id, isOCO } of stopById.values()) {
		assert.ok(!isOCO || orderById.has(id), `OCO stop ${id} has no order`);
	}

	for (const { id, size } of [...orders, ...stops]) {
		assert.ok(size > 0, `order ${id} has size ${size}`);
	}
	const volumes = (side: Snapshot["bids"]) =>
		side.map(({ price, orders }) => [
			price,
			orders.reduce((sum, order) => sum + order.size, 0),
		]);
	assert.deepEqual(ob.depth(), [volumes(asks), volumes(bids)], "wrong depth");

	for (const { id, side, stopPrice } of stops) {
		assert.ok(
			side === BUY ? stopPrice > marketPrice : stopPrice < marketPrice,
			`${side} stop ${id} at ${stopPrice} is pending at ${marketPrice}`,
		);
	}
};

const checkResponse = (response: IProcessOrder | ICancelOrder | undefined) => {
	JSON.stringify(response, (key, value) => {
		assert.ok(!(key === "price" && Number.isNaN(value)), "a price is NaN");
		return value;
	});
	if (response !== undefined && "done" in response) {
		const { activated, stopResults = [] } = response;
		assert.equal(stopResults.length, activated.length, "wrong stopResults");
	}
};

const checkReplay = (
	ob: OrderBook,
	journal: JournalLog[],
	snapshot?: Snapshot,
) => {
	const replayed = new OrderBook({ journal, snapshot });
	const from = snapshot === undefined ? "" : " from the snapshot";
	assert.deepEqual(state(replayed), state(ob), `wrong replay${from}`);
	assert.equal(replayed.lastOp, ob.lastOp, `wrong lastOp${from}`);
};

const runSeed = (seed: number) => {
	const random = mulberry32(seed);
	const ob = new OrderBook({ enableJournaling: true });
	const journal: JournalLog[] = [];
	let halfway: Snapshot | undefined;
	let position = "";
	try {
		for (let step = 0; step < STEPS; step++) {
			if (step === STEPS / 2) halfway = ob.snapshot();
			const operation = randomOperation(random, ob.marketPrice);
			position = `step ${step}, ${JSON.stringify(operation)}`;
			const modified =
				operation.type === "modify" ? ob.order(operation.orderID) : undefined;
			const wasOCO = modified?.ocoStopPrice !== undefined;
			const submittedSize =
				operation.type === "modify"
					? modified && (operation.orderUpdate.size ?? modified.size)
					: operation.type === "cancel"
						? undefined
						: operation.size;
			const response = run(ob, operation);
			if (response?.log !== undefined) journal.push(response.log);
			countEvents(operation, submittedSize, wasOCO, response);
			checkResponse(response);
			checkBook(ob);
		}
		position = "end";
		checkReplay(ob, journal);
		checkReplay(ob, journal, halfway);
	} catch (error) {
		const { message } = error as Error;
		throw new Error(`seed ${seed}, ${position}: ${message}`, { cause: error });
	}
};

void test("random operations keep the book consistent", (t) => {
	// Or a mistyped SEEDS would pass with nothing run
	assert.ok(FIRST_SEED <= LAST_SEED, `no seeds in SEEDS=${process.env.SEEDS}`);
	for (let seed = FIRST_SEED; seed <= LAST_SEED; seed++) runSeed(seed);
	if (process.env.SEEDS !== undefined) {
		t.diagnostic(JSON.stringify(seen));
		return;
	}
	// A generator that no longer reaches these cases would prove nothing
	for (const [event, times] of Object.entries(seen)) {
		assert.ok(times >= 20, `"${event}" happened only ${times} times`);
	}
});
