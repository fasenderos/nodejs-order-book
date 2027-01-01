/* node:coverage ignore next - Don't know why first and last line of each file count as uncovered */
import type { LimitOrder } from "./order";

// FIFO queue of a price level, as a list linked through the orders themselves,
// so that removing an order never depends on how many others are resting
export class OrderQueue {
	private readonly _price: number;
	private _volume = 0;
	// The volume has exceeded the safe integers, so _volume may be rounded
	private _rounded = false;
	private _len = 0;
	private _head: LimitOrder | undefined = undefined;
	private _tail: LimitOrder | undefined = undefined;

	constructor(price: number) {
		this._price = price;
	}

	// returns the number of orders in queue
	len(): number {
		return this._len;
	}

	// returns price level of the queue
	price(): number {
		return this._price;
	}

	// returns the total size of the orders in queue
	volume(): number {
		if (this._rounded) {
			this._volume = 0;
			this._rounded = false;
			for (let o = this._head; o !== undefined; o = o.next) this.add(o.size);
		}
		return this._volume;
	}

	private add(size: number): void {
		this._volume += size;
		if (this._volume > Number.MAX_SAFE_INTEGER) this._rounded = true;
	}

	// returns top order in queue
	head(): LimitOrder | undefined {
		return this._head;
	}

	// returns bottom order in queue
	tail(): LimitOrder | undefined {
		return this._tail;
	}

	toArray(): LimitOrder[] {
		const orders: LimitOrder[] = [];
		for (let o = this._head; o !== undefined; o = o.next) orders.push(o);
		return orders;
	}

	// adds order to tail of the queue
	append(order: LimitOrder): LimitOrder {
		this.add(order.size);
		this._len += 1;
		order.prev = this._tail;
		if (this._tail === undefined) this._head = order;
		else this._tail.next = order;
		this._tail = order;
		return order;
	}

	// takes a partial fill from an order, which keeps its place
	reduce(order: LimitOrder, quantity: number): void {
		this._volume -= quantity;
		order.size -= quantity;
	}

	// removes order from the queue
	remove(order: LimitOrder): void {
		this._volume -= order.size;
		this._len -= 1;
		if (order.prev === undefined) this._head = order.next;
		else order.prev.next = order.next;
		if (order.next === undefined) this._tail = order.prev;
		else order.next.prev = order.prev;
		order.prev = undefined;
		order.next = undefined;
	}

	updateOrderSize(order: LimitOrder, size: number): void {
		this.add(size - order.size);
		order.size = size;
		order.time = Date.now();
	}
	/* node:coverage ignore next - Don't know why first and last line of each file count as uncovered */
}
