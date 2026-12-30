/* node:coverage ignore next - Don't know why first and last line of each file count as uncovered */
import Denque from "denque";
import type { StopOrder } from "./types";

export class StopQueue {
	private readonly _price: number;
	private readonly _orders: Denque<StopOrder>;
	// No prototype, so that IDs like `__proto__` are ordinary keys
	private _ordersMap: { [key: string]: number } = Object.create(null);

	constructor(price: number) {
		this._price = price;
		this._orders = new Denque<StopOrder>();
	}

	get price(): number {
		return this._price;
	}

	// returns the number of orders in queue
	len = (): number => {
		return this._orders.length;
	};

	// remove order from head of queue
	removeFromHead = (): StopOrder | undefined => {
		// Not remove(id): the queue must shrink even if the map points elsewhere,
		// as it does when an old snapshot holds duplicate IDs
		const order = this._orders.shift();
		if (order === undefined) return;
		delete this._ordersMap[order.id];
		for (const orderId in this._ordersMap) {
			this._ordersMap[orderId] -= 1;
		}
		return order;
	};

	// adds order to tail of the queue
	append = (order: StopOrder): StopOrder => {
		this._orders.push(order);
		this._ordersMap[order.id] = this._orders.length - 1;
		return order;
	};

	// removes order from the queue
	remove = (id: string): StopOrder | undefined => {
		const deletedOrderIndex = this._ordersMap[id];
		if (deletedOrderIndex === undefined) return;

		const deletedOrder = this._orders.removeOne(deletedOrderIndex);
		delete this._ordersMap[id];
		// Update all orders indexes where index is greater than the deleted one
		for (const orderId in this._ordersMap) {
			if (this._ordersMap[orderId] > deletedOrderIndex) {
				this._ordersMap[orderId] -= 1;
			}
		}
		return deletedOrder;
	};

	toArray = (): StopOrder[] => {
		return this._orders.toArray();
	};
	/* node:coverage ignore next - Don't know why first and last line of each file count as uncovered */
}
