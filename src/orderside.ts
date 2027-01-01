/* node:coverage ignore next - Don't know why first and last line of each file count as uncovered */
import createRBTree from "functional-red-black-tree";
import { CustomError, ERROR } from "./errors";
import { type LimitOrder, OrderFactory } from "./order";
import { OrderQueue } from "./orderqueue";
import { type OrderUpdatePrice, type OrderUpdateSize, Side } from "./types";

export class OrderSide {
	// Also used to look a level up. A Map would be slower when the same price keeps
	// coming and going: its deleted entries pile up on one key until it is rebuilt
	private _priceTree: createRBTree.Tree<number, OrderQueue>;
	private _volume = 0;
	private _total = 0;
	private _numOrders = 0;
	private _depthSide = 0;
	private readonly _side: Side = Side.SELL;

	constructor(side: Side) {
		const compare =
			side === Side.SELL
				? (a: number, b: number) => a - b
				: (a: number, b: number) => b - a;
		this._priceTree = createRBTree<number, OrderQueue>(compare);
		this._side = side;
	}

	// returns amount of orders
	len = (): number => {
		return this._numOrders;
	};

	// returns depth of market
	depth = (): number => {
		return this._depthSide;
	};

	// returns total amount of quantity in side
	volume = (): number => {
		return this._volume;
	};

	// returns the total (size * price of each price level) in side
	total = (): number => {
		return this._total;
	};

	// returns the price tree in side
	priceTree = (): createRBTree.Tree<number, OrderQueue> => {
		return this._priceTree;
	};

	// appends order to definite price level
	append = (order: LimitOrder): LimitOrder => {
		const price = order.price;
		let priceQueue = this._priceTree.get(price);
		if (!priceQueue) {
			priceQueue = new OrderQueue(price);
			this._priceTree = this._priceTree.insert(price, priceQueue);
			this._depthSide += 1;
		}
		this._numOrders += 1;
		this._volume += order.size;
		this._total += order.size * order.price;
		return priceQueue.append(order);
	};

	// removes order from definite price level
	remove = (order: LimitOrder): LimitOrder => {
		const price = order.price;
		const priceQueue = this._priceTree.get(price);
		if (!priceQueue) {
			throw CustomError(ERROR.INVALID_PRICE_LEVEL);
		}
		priceQueue.remove(order);
		if (priceQueue.len() === 0) {
			this._priceTree = this._priceTree.remove(price);
			this._depthSide -= 1;
		}

		this._numOrders -= 1;
		this._volume -= order.size;
		this._total -= order.size * order.price;
		return order;
	};

	// takes a partial fill from an order, which keeps its place in the queue
	reduce = (order: LimitOrder, quantity: number): void => {
		(this._priceTree.get(order.price) as OrderQueue).reduce(order, quantity);
		this._volume -= quantity;
		this._total -= quantity * order.price;
	};

	// Update the price of an order and return the order with the updated price
	updateOrderPrice = (
		oldOrder: LimitOrder,
		orderUpdate: OrderUpdatePrice,
	): LimitOrder => {
		this.remove(oldOrder);
		const newOrder = OrderFactory.createOrder({
			...oldOrder.toObject(),
			size: orderUpdate.size !== undefined ? orderUpdate.size : oldOrder.size,
			price: orderUpdate.price,
			time: Date.now(),
		});
		this.append(newOrder);
		return newOrder;
	};

	// Update the price of an order and return the order with the updated price
	updateOrderSize = (
		oldOrder: LimitOrder,
		orderUpdate: OrderUpdateSize,
	): LimitOrder => {
		const newOrderPrice = orderUpdate.price ?? oldOrder.price;
		this._volume += orderUpdate.size - oldOrder.size;
		this._total +=
			orderUpdate.size * newOrderPrice - oldOrder.size * oldOrder.price;
		(this._priceTree.get(oldOrder.price) as OrderQueue).updateOrderSize(
			oldOrder,
			orderUpdate.size,
		);
		return oldOrder;
	};

	// returns max level of price
	maxPriceQueue = (): OrderQueue | undefined => {
		if (this._depthSide > 0) {
			const max =
				this._side === Side.SELL ? this._priceTree.end : this._priceTree.begin;
			return max.value;
		}
	};

	// returns min level of price
	minPriceQueue = (): OrderQueue | undefined => {
		if (this._depthSide > 0) {
			const min =
				this._side === Side.SELL ? this._priceTree.begin : this._priceTree.end;
			return min.value;
		}
	};

	// returns nearest OrderQueue with price less than given
	lowerThan = (price: number): OrderQueue | undefined => {
		const node =
			this._side === Side.SELL
				? this._priceTree.lt(price)
				: this._priceTree.gt(price);
		return node.value;
	};

	// returns nearest OrderQueue with price greater than given
	greaterThan = (price: number): OrderQueue | undefined => {
		const node =
			this._side === Side.SELL
				? this._priceTree.gt(price)
				: this._priceTree.lt(price);
		return node.value;
	};

	// returns all orders
	orders = (): LimitOrder[] => {
		const orders: LimitOrder[] = [];
		this._priceTree.forEach((_price, queue) => {
			for (const order of queue.toArray()) orders.push(order);
		});
		// Lowest price first on both sides
		orders.sort((a, b) => a.price - b.price);
		return orders;
	};

	toString = (): string => {
		let s = "";
		let level = this.maxPriceQueue();
		while (level !== undefined) {
			const volume: string = level.volume().toString();
			s += `\n${level.price()} -> ${volume}`;
			level = this.lowerThan(level.price());
		}
		return s;
	};
	/* node:coverage ignore next - Don't know why first and last line of each file count as uncovered */
}
