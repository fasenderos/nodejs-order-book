/* node:coverage ignore next - Don't know why first and last line of each file count as uncovered */
import type { StopOrder } from "./types";

export class StopQueue {
	private readonly _price: number;
	// Keeps insertion order, which is the time priority
	private readonly _orders = new Map<string, StopOrder>();

	constructor(price: number) {
		this._price = price;
	}

	get price(): number {
		return this._price;
	}

	// returns the number of orders in queue
	len = (): number => {
		return this._orders.size;
	};

	// adds order to tail of the queue
	append = (order: StopOrder): StopOrder => {
		this._orders.set(String(order.id), order);
		return order;
	};

	// removes order from the queue
	remove = (id: string): StopOrder | undefined => {
		const key = String(id);
		const order = this._orders.get(key);
		this._orders.delete(key);
		return order;
	};

	toArray = (): StopOrder[] => {
		return [...this._orders.values()];
	};
	/* node:coverage ignore next - Don't know why first and last line of each file count as uncovered */
}
