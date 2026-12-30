import assert from "node:assert/strict";
import test from "node:test";
import { ERROR, ErrorCodes } from "../src/errors";
import { OrderBook } from "../src/orderbook";
import {
	type JournalLog,
	type OrderUpdatePrice,
	SelfTradePreventionMode,
	Side,
	TimeInForce,
} from "../src/types";
import { stopIds } from "./helpers";

const { BUY, SELL } = Side;
const { EXPIRE_BOTH, EXPIRE_TAKER } = SelfTradePreventionMode;

/** A journaling book, with `log` collecting the logs of its operations */
const journaled = () => {
	const ob = new OrderBook({ enableJournaling: true });
	const journal: JournalLog[] = [];
	const log = <T extends { log?: JournalLog }>(response: T): T => {
		if (response.log !== undefined) journal.push(response.log);
		return response;
	};
	const ask = (id: string, size: number, price: number, accountId?: string) =>
		log(ob.limit({ id, side: SELL, size, price, accountId }));
	return { ob, journal, log, ask };
};

/** The book without timestamps */
const state = (ob: OrderBook) => {
	const { bids, asks, stopBook, marketPrice } = ob.snapshot();
	return JSON.parse(
		JSON.stringify({ bids, asks, stopBook, marketPrice }, (key, value) =>
			key === "time" ? undefined : value,
		),
	);
};

const assertReplays = (ob: OrderBook, journal: JournalLog[]) =>
	assert.deepEqual(state(new OrderBook({ journal })), state(ob));

void test("an STP error after a fill is logged", () => {
	const { ob, journal, log, ask } = journaled();
	ask("bob", 1, 100, "bob");
	ask("alice", 1, 100, "alice");
	const response = log(
		ob.market({
			side: BUY,
			size: 2,
			accountId: "alice",
			stpMode: EXPIRE_TAKER,
		}),
	);
	assert.equal(response.err?.code, ErrorCodes[ERROR.STP_TRIGGERED]);
	assert.ok(response.log);
	assertReplays(ob, journal);
});

void test("an expired maker is logged", () => {
	const { ob, journal, log, ask } = journaled();
	ask("a", 1, 100, "alice");
	const response = log(
		ob.limit({
			id: "b",
			side: BUY,
			size: 1,
			price: 100,
			accountId: "alice",
			stpMode: EXPIRE_BOTH,
		}),
	);
	assert.equal(response.err?.code, ErrorCodes[ERROR.STP_TRIGGERED]);
	assert.deepEqual(response.done, []);
	assert.ok(response.log);
	assertReplays(ob, journal);
});

void test("an operation without changes is not logged", () => {
	const { ob, ask } = journaled();
	ask("a", 1, 100, "alice");
	ob.limit({ id: "p", side: BUY, size: 1, price: 90, postOnly: true });
	const { lastOp } = ob;
	const buy = { side: BUY, size: 1, price: 100 };
	const rejected = [
		ob.market({
			side: BUY,
			size: 1,
			accountId: "alice",
			stpMode: EXPIRE_TAKER,
		}),
		ob.limit({ ...buy, id: "fok", size: 5, timeInForce: TimeInForce.FOK }),
		ob.limit({ ...buy, id: "post", postOnly: true }),
		ob.limit({ ...buy, id: "a" }),
		ob.modify("p", { price: 100 }),
		ob.modify("p", { price: -1 }),
		ob.modify("missing", { price: 1 }),
	];
	for (const response of rejected) {
		assert.notEqual(response.err, null);
		assert.equal(response.log, undefined);
	}
	assert.equal(ob.lastOp, lastOp);
});

void test("a failing stop does not hide the log", () => {
	const { ob, journal, log, ask } = journaled();
	ask("seed", 1, 100);
	log(ob.market({ side: BUY, size: 1 }));
	log(
		ob.stopLimit({
			id: "fok",
			side: BUY,
			size: 50,
			price: 105,
			stopPrice: 105,
			timeInForce: TimeInForce.FOK,
		}),
	);
	log(ob.stopMarket({ id: "sm", side: BUY, size: 1, stopPrice: 104 }));
	ask("a1", 1, 105);
	ask("a2", 5, 106);
	const response = log(ob.limit({ id: "T", side: BUY, size: 1, price: 105 }));
	assert.notEqual(response.stopResults?.[0].err, null);
	assert.ok(response.log);
	assertReplays(ob, journal);
});

void test("lastOp follows the journal", () => {
	const { ob, journal, log, ask } = journaled();
	ask("a", 2, 100);
	log(ob.market({ side: BUY, size: 1 }));
	ask("b", 1, 110);
	log(ob.modify("b", { size: 3 }));
	const cancelled = ob.cancel("a");
	assert.ok(cancelled?.log);
	journal.push(cancelled.log);

	const replica = new OrderBook({ journal });
	assert.equal(replica.lastOp, journal[journal.length - 1].opId);
	const restored = new OrderBook({ snapshot: replica.snapshot(), journal });
	assert.deepEqual(restored.depth(), ob.depth());
});

void test("lastOp with a partial journal", () => {
	const journal: JournalLog[] = [50, 51].map((opId) => ({
		opId,
		ts: Date.now(),
		op: "l",
		o: { id: `${opId}`, side: SELL, size: 1, price: 100 },
	}));
	for (const enableJournaling of [false, true]) {
		const ob = new OrderBook({ journal, enableJournaling });
		assert.equal(ob.lastOp, 51);
		const next = enableJournaling
			? ob
			: new OrderBook({ snapshot: ob.snapshot(), enableJournaling: true });
		assert.equal(next.market({ side: BUY, size: 1 }).log?.opId, 52);
	}
});

void test("logs are copies", () => {
	const { ob } = journaled();
	const assertCopy = <T extends object>(
		options: T,
		run: (options: T) => { log?: JournalLog },
		logged: (log: JournalLog) => unknown = (log) => log.o,
	) => {
		const expected = { ...options };
		const { log } = run(options);
		assert.ok(log);
		for (const key in options) delete options[key];
		assert.deepEqual(logged(log), expected);
	};
	assertCopy({ id: "a", side: SELL, size: 2, price: 100 }, ob.limit.bind(ob));
	assertCopy({ side: BUY, size: 1 }, ob.market.bind(ob));
	assertCopy({ id: "sm", side: BUY, size: 1, stopPrice: 110 }, ob.stopMarket);
	assertCopy(
		{ id: "sl", side: BUY, size: 1, price: 111, stopPrice: 110 },
		ob.stopLimit,
	);
	assertCopy(
		{
			id: "oco",
			side: BUY,
			size: 1,
			price: 90,
			stopPrice: 110,
			stopLimitPrice: 111,
		},
		ob.oco,
	);
	assertCopy<OrderUpdatePrice>(
		{ price: 101 },
		(update) => ob.modify("a", update),
		(log) => (log.op === "u" ? log.o.orderUpdate : undefined),
	);
});

void test("a generated stop ID survives replay", () => {
	const { ob, journal, log, ask } = journaled();
	ask("seed", 1, 100);
	log(ob.market({ side: BUY, size: 1 }));
	const response = log(ob.stopMarket({ side: BUY, size: 1, stopPrice: 110 }));
	assert.equal(response.log?.op, "sm");
	const id = response.log?.op === "sm" ? response.log.o.id : undefined;
	assert.equal(typeof id, "string");
	const cancelled = ob.cancel(id as string);
	assert.ok(cancelled?.log);
	journal.push(cancelled.log);
	assert.deepEqual(stopIds(new OrderBook({ journal })), []);
	assertReplays(ob, journal);
});
