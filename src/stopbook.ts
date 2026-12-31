/* node:coverage ignore next - Don't know why first and last line of each file count as uncovered */
import type { StopQueue } from "./stopqueue";
import { StopSide } from "./stopside";
import { type IStopOrder, OrderType, Side, type StopOrder } from "./types";

export class StopBook {
	private readonly bids: StopSide;
	private readonly asks: StopSide;
	// Pending stop orders by ID
	private readonly orders = new Map<string, StopOrder>();

	constructor() {
		this.bids = new StopSide(Side.BUY);
		this.asks = new StopSide(Side.SELL);
	}

	add = (order: StopOrder): void => {
		const stopSide = order.side === Side.BUY ? this.bids : this.asks;
		stopSide.append(order);
		this.orders.set(String(order.id), order);
	};

	isEmpty = (): boolean => {
		return (
			this.bids.priceTree().length === 0 && this.asks.priceTree().length === 0
		);
	};

	get = (id: string): StopOrder | undefined => {
		return this.orders.get(String(id));
	};

	remove = (
		side: Side,
		id: string,
		stopPrice: number,
	): StopOrder | undefined => {
		const stopSide = side === Side.BUY ? this.bids : this.asks;
		const order = stopSide.remove(id, stopPrice);
		if (order !== undefined) this.orders.delete(String(id));
		return order;
	};

	removePriceLevel = (side: Side, priceLevel: number): void => {
		const stopSide = side === Side.BUY ? this.bids : this.asks;
		stopSide.removePriceLevel(priceLevel);
	};

	getConditionalOrders = (
		side: Side,
		priceBefore: number,
		marketPrice: number,
	): StopQueue[] => {
		const stopSide = side === Side.BUY ? this.bids : this.asks;
		return stopSide.between(priceBefore, marketPrice);
	};

	/**
	 * Remove and return the stop orders of one side that are triggered by trades
	 * between `low` and `high`, furthest stop price first, then by time
	 */
	takeTriggered = (side: Side, low: number, high: number): StopOrder[] => {
		const queues =
			side === Side.BUY
				? this.getConditionalOrders(side, 0, high)
				: this.getConditionalOrders(side, low, Number.POSITIVE_INFINITY);
		const triggered: StopOrder[] = [];
		for (const queue of queues) {
			for (const order of queue.toArray()) {
				this.orders.delete(String(order.id));
				triggered.push(order);
			}
			this.removePriceLevel(side, queue.price);
		}
		return triggered;
	};

	/**
	 * Stop-Limit Order:
	 *    Buy: marketPrice < stopPrice <= price
	 *    Sell: marketPrice > stopPrice >= price
	 * Stop-Market Order:
	 *    Buy: marketPrice < stopPrice
	 *    Sell: marketPrice > stopPrice
	 */
	validConditionalOrder = (marketPrice: number, order: StopOrder): boolean => {
		let response = false;
		const { type, side, stopPrice } = order;
		if (!(Number.isFinite(stopPrice) && stopPrice > 0)) return response;
		if (type === OrderType.STOP_LIMIT) {
			// Buy: marketPrice < stopPrice <= price
			if (
				side === Side.BUY &&
				marketPrice < stopPrice &&
				stopPrice <= order.price
			) {
				response = true;
			}
			// Sell: marketPrice > stopPrice >= price
			if (
				side === Side.SELL &&
				marketPrice > stopPrice &&
				stopPrice >= order.price
			) {
				response = true;
			}
		} else {
			// Buy: marketPrice < stopPrice
			if (side === Side.BUY && marketPrice < stopPrice) response = true;
			// Sell: marketPrice > stopPrice
			if (side === Side.SELL && marketPrice > stopPrice) response = true;
		}
		return response;
	};

	snapshot = () => {
		const bids: Array<{ price: number; orders: IStopOrder[] }> = [];
		const asks: Array<{ price: number; orders: IStopOrder[] }> = [];
		this.bids.priceTree().forEach((price: number, orders: StopQueue) => {
			bids.push({ price, orders: orders.toArray().map((o) => o.toObject()) });
		});
		this.asks.priceTree().forEach((price: number, orders: StopQueue) => {
			asks.push({ price, orders: orders.toArray().map((o) => o.toObject()) });
		});
		return { bids, asks };
	};
	/* node:coverage ignore next - Don't know why first and last line of each file count as uncovered */
}
