import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { OrderBook } from "../src/orderbook";
import { type OrderBookOptions, Side } from "../src/types";

/** A book whose last trade is `price` and which is otherwise empty */
export const bookAt = (price = 100, options?: OrderBookOptions): OrderBook => {
	const ob = new OrderBook(options);
	ob.limit({ id: "seed", side: Side.SELL, size: 1, price });
	ob.market({ side: Side.BUY, size: 1 });
	return ob;
};

/** IDs of the pending stop orders */
export const stopIds = (ob: OrderBook): string[] => {
	const { bids, asks } = ob.snapshot().stopBook;
	return [...bids, ...asks].flatMap((level) => level.orders.map((o) => o.id));
};

/** The book without timestamps */
export const state = (ob: OrderBook) => {
	const { bids, asks, stopBook, marketPrice } = ob.snapshot();
	return JSON.parse(
		JSON.stringify({ bids, asks, stopBook, marketPrice }, (key, value) =>
			key === "time" ? undefined : value,
		),
	);
};

/**
 * Runs `body` in a child process, so that an infinite loop fails the test
 * instead of hanging it. `status` is `null` on a hang.
 */
export const isolated = (
	body: string,
): { status: number | null; stdout: string; stderr: string } => {
	const script = `const { OrderBook } = require("./src/orderbook");
const { bookAt } = require("./test/helpers");
${body}`;
	const { status, stdout, stderr } = spawnSync(
		process.execPath,
		["--import=tsx", "-e", script],
		{ cwd: resolve(__dirname, ".."), encoding: "utf8", timeout: 5000 },
	);
	// Never empty, so that it can be used as an assertion message
	return { status, stdout, stderr: stderr || `Exit status: ${status}` };
};
