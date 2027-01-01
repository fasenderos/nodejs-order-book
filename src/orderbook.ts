/* node:coverage ignore next - Don't know why first and last line of each file count as uncovered */
import { CustomError, ERROR, type OrderBookError } from "./errors";
import {
	type LimitOrder,
	OrderFactory,
	type StopLimitOrder,
	type StopMarketOrder,
} from "./order";
import type { OrderQueue } from "./orderqueue";
import { OrderSide } from "./orderside";
import { StopBook } from "./stopbook";
import {
	type CreateOrderOptions,
	type ICancelOrder,
	type ILimitOrder,
	type IOrder,
	type IProcessOrder,
	type IStopOrder,
	type IStopResult,
	type JournalLog,
	type LimitOrderOptions,
	type MarketOrderOptions,
	type OCOOrderOptions,
	type OrderBookOptions,
	OrderType,
	type OrderUpdatePrice,
	type OrderUpdateSize,
	SelfTradePreventionMode,
	Side,
	type Snapshot,
	type StopLimitOrderOptions,
	type StopMarketOrderOptions,
	type StopOrder,
	TimeInForce,
} from "./types";

// What differs between the logs of one operation and another
type LogEntry<L = JournalLog> = L extends JournalLog
	? Pick<L, "op" | "o">
	: never;

const validTimeInForce = Object.values(TimeInForce);
const validStpModes = Object.values(SelfTradePreventionMode);
// null and undefined mean "not set"
const isUnknownStpMode = (mode?: SelfTradePreventionMode): boolean =>
	mode != null && !validStpModes.includes(mode);
// Rejects non-numbers, NaN and ±Infinity along with values <= 0
const isPositiveFinite = (n: unknown): n is number =>
	Number.isFinite(n) && (n as number) > 0;
// Sizes are integers, so that adding and subtracting them is always exact
const isValidSize = (n: unknown): n is number =>
	Number.isSafeInteger(n) && (n as number) > 0;
const isOCOStop = (stop: IStopOrder): boolean =>
	"isOCO" in stop && stop.isOCO === true;

export class OrderBook {
	private readonly orders = new Map<string, LimitOrder>();
	private _lastOp = 0;
	private _marketPrice = 0;
	// Lowest and highest price traded since stop orders were last checked
	private lowestTrade = Number.POSITIVE_INFINITY;
	private highestTrade = Number.NEGATIVE_INFINITY;
	private readonly bids: OrderSide;
	private readonly asks: OrderSide;
	private readonly enableJournaling: boolean;
	private readonly stopBook: StopBook;
	/**
	 * Creates an instance of OrderBook.
	 * @param {OrderBookOptions} [options={}] - Options for configuring the order book.
	 * @param {JournalLog} [options.snapshot] - The orderbook snapshot will be restored before processing any journal logs, if any.
	 * @param {JournalLog} [options.journal] - Array of journal logs (optional).
	 * @param {boolean} [options.enableJournaling=false] - Flag to enable journaling. Default to false
	 */
	constructor({
		snapshot,
		journal,
		enableJournaling = false,
	}: OrderBookOptions = {}) {
		this.bids = new OrderSide(Side.BUY);
		this.asks = new OrderSide(Side.SELL);
		this.enableJournaling = enableJournaling;
		this.stopBook = new StopBook();
		// First restore from orderbook snapshot
		if (snapshot != null) {
			this.restoreSnapshot(snapshot);
		}
		// Than replay from journal log
		if (journal != null) {
			if (!Array.isArray(journal)) throw CustomError(ERROR.INVALID_JOURNAL_LOG);
			// If a snapshot is available be sure to remove logs before the last restored operation
			if (snapshot != null && snapshot.lastOp > 0) {
				journal = journal.filter((log) => log.opId > snapshot.lastOp);
			}
			this.replayJournal(journal);
		}
	}

	// Getter for the market price
	get marketPrice(): number {
		return this._marketPrice;
	}

	// Getter for the lastOp
	get lastOp(): number {
		return this._lastOp;
	}
	/**
	 * Create new order. See {@link CreateOrderOptions} for details.
	 *
	 * @param options
	 * @param options.type - `limit` | `market` | 'stop_limit' | 'stop_market' | 'oco'
	 * @param options.side - `sell` or `buy`
	 * @param options.size - How much of currency you want to trade in units of base currency
	 * @param options.price - The price at which the order is to be fullfilled, in units of the quote currency. Param only for limit order
	 * @param options.orderID - Unique order ID. Param only for limit order
	 * @param options.postOnly - Can be used with 'limit' order and when it's `true` the order will be rejected if immediately matches and trades as a taker. Default is `false`
	 * @param options.stopPrice - The price at which the order will be triggered. Used with `stop_limit` and `stop_market` order.
	 * @param options.stopLimitPrice - The price at which the order will be triggered. Used with `stop_limit` and `stop_market` order.
	 * @param options.timeInForce - Time-in-force supported are: `GTC` (default), `FOK`, `IOC`. Param only for limit order
	 * @param options.stopLimitTimeInForce - Time-in-force supported are: `GTC` (default), `FOK`, `IOC`. Param only for limit order
	 * @returns An object with the result of the processed order or an error. See {@link IProcessOrder} for the returned data structure
	 */
	public createOrder(options: CreateOrderOptions): IProcessOrder {
		switch (options.type) {
			case OrderType.MARKET:
				return this.market(options);
			case OrderType.LIMIT:
				return this.limit(options);
			case OrderType.STOP_MARKET:
				return this.stopMarket(options);
			case OrderType.STOP_LIMIT:
				return this.stopLimit(options);
			case OrderType.OCO:
				return this.oco(options);
			default:
				return {
					done: [],
					activated: [],
					partial: null,
					partialQuantityProcessed: 0,
					quantityLeft: 0,
					err: CustomError(ERROR.INVALID_ORDER_TYPE),
				};
		}
	}

	/**
	 * Create a market order. See {@link MarketOrderOptions} for details.
	 *
	 * @param options
	 * @param options.side - `sell` or `buy`
	 * @param options.size - How much of currency you want to trade in units of base currency
	 * @returns An object with the result of the processed order or an error. See {@link IProcessOrder} for the returned data structure
	 */
	public market(options: MarketOrderOptions): IProcessOrder {
		const response = this._market(options);
		this.settleStops(options.side, response);
		this.addLog(response, { op: "m", o: options });
		return response;
	}

	/**
	 * Create a stop market order. See {@link StopMarketOrderOptions} for details.
	 *
	 * @param options
	 * @param options.side - `sell` or `buy`
	 * @param options.size - How much of currency you want to trade in units of base currency
	 * @param options.stopPrice - The price at which the order will be triggered.
	 * @returns An object with the result of the processed order or an error. See {@link IProcessOrder} for the returned data structure
	 */
	public stopMarket = (options: StopMarketOrderOptions): IProcessOrder => {
		const response = this._stopMarket(options);
		// The ID may have been generated, and a replayed cancel needs it
		const id = response.done[0]?.id;
		this.addLog(response, { op: "sm", o: { ...options, id } });
		return response;
	};

	/**
	 * Create a limit order. See {@link LimitOrderOptions} for details.
	 *
	 * @param options
	 * @param options.side - `sell` or `buy`
	 * @param options.id - Unique order ID
	 * @param options.size - How much of currency you want to trade in units of base currency
	 * @param options.price - The price at which the order is to be fullfilled, in units of the quote currency
	 * @param options.postOnly - When `true` the order will be rejected if immediately matches and trades as a taker. Default is `false`
	 * @param options.timeInForce - Time-in-force type supported are: GTC, FOK, IOC. Default is GTC
	 * @returns An object with the result of the processed order or an error. See {@link IProcessOrder} for the returned data structure
	 */
	public limit(options: LimitOrderOptions): IProcessOrder {
		const response = this._limit(options);
		this.settleStops(options.side, response);
		this.addLog(response, { op: "l", o: options });
		return response;
	}

	/**
	 * Create a stop limit order. See {@link StopLimitOrderOptions} for details.
	 *
	 * @param options
	 * @param options.side - `sell` or `buy`
	 * @param options.id - Unique order ID
	 * @param options.size - How much of currency you want to trade in units of base currency
	 * @param options.price - The price at which the order is to be fullfilled, in units of the quote currency
	 * @param options.stopPrice - The price at which the order will be triggered.
	 * @param options.timeInForce - Time-in-force type supported are: GTC, FOK, IOC. Default is GTC
	 * @returns An object with the result of the processed order or an error. See {@link IProcessOrder} for the returned data structure
	 */
	public stopLimit = (options: StopLimitOrderOptions): IProcessOrder => {
		const response = this._stopLimit(options);
		this.addLog(response, { op: "sl", o: options });
		return response;
	};

	/**
	 * Create an OCO (One-Cancels-the-Other) order.
	 * OCO order combines a `stop_limit` order and a `limit` order, where if stop price
	 * is triggered or limit order is fully or partially fulfilled, the other is canceled.
	 * Both orders have the same `side` and `size`. If you cancel one of the orders, the
	 * entire OCO order pair will be canceled.
	 *
	 * For BUY orders the `stopPrice` must be above the current price and the `price` below the current price
	 * For SELL orders the `stopPrice` must be below the current price and the `price` above the current price
	 *
	 * See {@link OCOOrderOptions} for details.
	 *
	 * @param options
	 * @param options.side - `sell` or `buy`
	 * @param options.id - Unique order ID
	 * @param options.size - How much of currency you want to trade in units of base currency
	 * @param options.price - The price of the `limit` order at which the order is to be fullfilled, in units of the quote currency
	 * @param options.stopPrice - The price at which the `stop_limit` order will be triggered.
	 * @param options.stopLimitPrice - The price of the `stop_limit` order at which the order is to be fullfilled, in units of the quote currency.
	 * @param options.timeInForce - Time-in-force of the `limit` order. Type supported are: GTC, FOK, IOC. Default is GTC
	 * @param options.stopLimitTimeInForce - Time-in-force of the `stop_limit` order. Type supported are: GTC, FOK, IOC. Default is GTC
	 * @returns An object with the result of the processed order or an error. See {@link IProcessOrder} for the returned data structure
	 */
	public oco = (options: OCOOrderOptions): IProcessOrder => {
		const response = this._oco(options);
		this.settleStops(options.side, response);
		this.addLog(response, { op: "oco", o: options });
		return response;
	};

	/**
	 * Modify an existing order with given ID. When an order is modified by price or quantity,
	 * it will be deemed as a new entry. Under the price-time-priority algorithm, orders are
	 * prioritized according to their order price and order time. Hence, the latest orders
	 * will be placed at the back of the matching order queue.
	 *
	 * @param orderID - The ID of the order to be modified
	 * @param orderUpdate - An object with the modified size and/or price of an order. The shape of the object is `{size, price}`.
	 * @returns An object with the result of the processed order or an error
	 */
	public modify = (
		orderID: string,
		orderUpdate: OrderUpdatePrice | OrderUpdateSize,
	): IProcessOrder => {
		const order = this.orders.get(String(orderID));
		if (order === undefined) {
			return {
				done: [],
				activated: [],
				partial: null,
				partialQuantityProcessed: 0,
				quantityLeft: 0,
				err: CustomError(ERROR.ORDER_NOT_FOUND),
			};
		}
		if (orderUpdate?.price !== undefined || orderUpdate?.size !== undefined) {
			const newPrice = orderUpdate.price ?? order.price;
			const newSize = orderUpdate.size ?? order.size;
			if (isPositiveFinite(newPrice) && isValidSize(newSize)) {
				const response = this.getProcessOrderResponse(newSize);
				// The only way to be rejected here, so check before removing the order
				if (order.postOnly && this.crosses(order.side, newPrice)) {
					response.err = CustomError(ERROR.LIMIT_ORDER_POST_ONLY);
					return response;
				}
				(order.side === Side.BUY ? this.bids : this.asks).remove(order);
				this.createLimitOrder(
					response,
					order.side,
					order.id,
					newSize,
					newPrice,
					order.postOnly,
					TimeInForce.GTC,
					order.ocoStopPrice,
					order.accountId,
					SelfTradePreventionMode.NONE,
				);
				// If it rests it has replaced the old entry. Deleting that one up front would
				// make the Map slow when the same order is modified over and over
				if (this.orders.get(String(order.id)) === order) {
					this.orders.delete(String(order.id));
				}
				// The stop leg must be up to date before stops are triggered
				const stop = this.stopBook.get(order.id);
				if (order.ocoStopPrice !== undefined && stop !== undefined) {
					if (this.orders.get(String(order.id))?.ocoStopPrice !== undefined) {
						stop.size = newSize;
					} else {
						this.removeLinkedStop(order);
					}
				}
				this.settleStops(order.side, response);
				this.addLog(response, {
					op: "u",
					o: { orderID, orderUpdate: { ...orderUpdate } },
				});
				return response;
			}
		}
		// Missing both price and size, or one of them is not valid
		return {
			done: [],
			activated: [],
			partial: null,
			partialQuantityProcessed: 0,
			quantityLeft: orderUpdate?.size ?? 0,
			err: CustomError(ERROR.INVALID_PRICE_OR_QUANTITY),
		};
	};

	/**
	 * Remove an existing order with given ID from the order book
	 *
	 * @param orderID - The ID of the order to be removed
	 * @returns The removed order if exists or `undefined`. A pending stop order is
	 * returned in `stopOrder`, with no `order`
	 */
	public cancel = (orderID: string): ICancelOrder | undefined => {
		return this._cancelOrder(orderID);
	};

	/**
	 * Get an existing order with the given ID
	 *
	 * @param orderID - The ID of the order to be returned
	 * @returns The order if exists or `undefined`
	 */
	public order = (orderID: string): ILimitOrder | undefined => {
		return this.orders.get(String(orderID))?.toObject();
	};

	// Returns price levels and volume at price level
	public depth = (): [Array<[number, number]>, Array<[number, number]>] => {
		const asks: Array<[number, number]> = [];
		const bids: Array<[number, number]> = [];
		this.asks.priceTree().forEach((levelPrice: number, level: OrderQueue) => {
			asks.push([levelPrice, level.volume()]);
		});
		this.bids.priceTree().forEach((levelPrice: number, level: OrderQueue) => {
			bids.push([levelPrice, level.volume()]);
		});
		return [asks, bids];
	};

	public toString = (): string => {
		/* node:coverage ignore next - Don't know what is the uncovered branch here */
		return `${this.asks.toString()}\r\n------------------------------------${this.bids.toString()}`;
	};

	// Returns total market price for requested quantity
	// if err is not null price returns total price of all levels in side
	public calculateMarketPrice = (
		side: Side,
		size: number,
	): {
		price: number;
		err: null | OrderBookError;
	} => {
		let price = 0;
		let err = null;
		let level: OrderQueue | undefined;
		let iter: (price: number) => OrderQueue | undefined;
		let quantity = size;

		if (side === Side.BUY) {
			level = this.asks.minPriceQueue();
			iter = this.asks.greaterThan;
		} else {
			level = this.bids.maxPriceQueue();
			iter = this.bids.lowerThan;
		}

		while (quantity > 0 && level !== undefined) {
			const levelVolume = level.volume();
			const levelPrice = level.price();
			if (this.greaterThanOrEqual(quantity, levelVolume)) {
				price += levelPrice * levelVolume;
				quantity -= levelVolume;
				level = iter(levelPrice);
			} else {
				price += levelPrice * quantity;
				quantity = 0;
			}
		}

		if (quantity > 0) {
			err = CustomError(ERROR.INSUFFICIENT_QUANTITY);
		}

		return { price, err };
	};

	public snapshot = (): Snapshot => {
		const bids: Array<{ price: number; orders: ILimitOrder[] }> = [];
		const asks: Array<{ price: number; orders: ILimitOrder[] }> = [];
		this.bids.priceTree().forEach((price: number, orders: OrderQueue) => {
			bids.push({ price, orders: orders.toArray().map((o) => o.toObject()) });
		});
		this.asks.priceTree().forEach((price: number, orders: OrderQueue) => {
			asks.push({ price, orders: orders.toArray().map((o) => o.toObject()) });
		});
		const stopBook = this.stopBook.snapshot();
		return {
			bids,
			asks,
			stopBook,
			ts: Date.now(),
			lastOp: this._lastOp,
			marketPrice: this._marketPrice,
		};
	};

	/** Journal the operation, unless it failed without changing the book */
	private readonly addLog = (
		response: IProcessOrder,
		entry: LogEntry,
	): void => {
		const changed =
			response.done.length > 0 ||
			response.partial !== null ||
			(response.stpExpired?.length ?? 0) > 0;
		if (!this.enableJournaling || (response.err !== null && !changed)) return;
		response.log = {
			opId: ++this._lastOp,
			ts: Date.now(),
			op: entry.op,
			// Copied here and not by the caller: most books do not journal
			o: { ...entry.o },
		} as JournalLog;
	};

	private readonly _market = (
		options: MarketOrderOptions,
		incomingResponse?: IProcessOrder,
	): IProcessOrder => {
		const response = incomingResponse ?? this.validateMarketOrder(options);
		if (response.err !== null) return response;

		const takerAccountId = options.accountId;
		const takerStpMode = options.stpMode;

		let quantityToTrade = options.size;
		let iter: () => OrderQueue | undefined;
		let sideToProcess: OrderSide;
		if (options.side === Side.BUY) {
			iter = this.asks.minPriceQueue;
			sideToProcess = this.asks;
		} else {
			iter = this.bids.maxPriceQueue;
			sideToProcess = this.bids;
		}
		this.resetTradeRange();
		while (
			quantityToTrade > 0 &&
			sideToProcess.len() > 0 &&
			response.err === null
		) {
			// if sideToProcess.len > 0 it is not necessary to verify that bestPrice exists
			const bestPrice = iter() as OrderQueue;
			const {
				done,
				partial,
				partialQuantityProcessed,
				quantityLeft,
				stpExpired,
				err,
			} = this.processQueue(
				bestPrice,
				quantityToTrade,
				takerAccountId,
				takerStpMode,
			);
			for (const order of done) response.done.push(order);
			response.partial = partial;
			response.partialQuantityProcessed = partialQuantityProcessed;
			quantityToTrade = quantityLeft;
			if (err !== null) {
				response.err = err;
			}
			if (stpExpired !== undefined) {
				if (response.stpExpired === undefined) {
					response.stpExpired = [];
				}
				for (const order of stpExpired) response.stpExpired.push(order);
			}
		}
		response.quantityLeft = quantityToTrade;
		return response;
	};

	private readonly _limit = (
		options: LimitOrderOptions,
		incomingResponse?: IProcessOrder,
		// Kept out of options so a caller-supplied field can't reach the book
		ocoStopPrice?: number,
	): IProcessOrder => {
		const response = incomingResponse ?? this.validateLimitOrder(options);
		if (response.err !== null) return response;
		this.createLimitOrder(
			response,
			options.side,
			options.id,
			options.size,
			options.price,
			options.postOnly ?? false,
			options.timeInForce ?? TimeInForce.GTC,
			ocoStopPrice,
			options.accountId,
			options.stpMode,
		);
		return response;
	};

	private readonly _stopMarket = (
		options: StopMarketOrderOptions,
	): IProcessOrder => {
		const response = this.validateMarketOrder(options);
		if (response.err !== null) return response;
		if (options.id != null && this.isDuplicateId(options.id)) {
			response.err = CustomError(ERROR.ORDER_ALREDY_EXISTS);
			return response;
		}
		const stopMarket = OrderFactory.createOrder({
			...options,
			type: OrderType.STOP_MARKET,
		});
		return this._stopOrder(stopMarket, response);
	};

	private readonly _stopLimit = (
		options: StopLimitOrderOptions,
	): IProcessOrder => {
		const response = this.validateLimitOrder(options);
		if (response.err !== null) return response;
		if (options.postOnly) {
			response.err = CustomError(ERROR.INVALID_POST_ONLY);
			return response;
		}
		const stopLimit = OrderFactory.createOrder({
			...options,
			type: OrderType.STOP_LIMIT,
			timeInForce: options.timeInForce ?? TimeInForce.GTC,
		});
		return this._stopOrder(stopLimit, response);
	};

	private readonly _oco = (options: OCOOrderOptions): IProcessOrder => {
		const response = this.validateLimitOrder(options);
		/* node:coverage ignore next - Already validated with limit test */
		if (response.err !== null) return response;
		const { stopLimitTimeInForce } = options;
		if (
			stopLimitTimeInForce != null &&
			!validTimeInForce.includes(stopLimitTimeInForce)
		) {
			response.err = CustomError(ERROR.INVALID_TIF);
			return response;
		}
		// Built up front so both legs are validated before the book is touched
		const stopLimit = OrderFactory.createOrder({
			type: OrderType.STOP_LIMIT,
			id: options.id,
			side: options.side,
			size: options.size,
			price: options.stopLimitPrice,
			stopPrice: options.stopPrice,
			timeInForce: stopLimitTimeInForce ?? TimeInForce.GTC,
			isOCO: true,
			accountId: options.accountId,
			stpMode: options.stpMode,
		});
		if (
			this.validateOCOOrder(options) &&
			this.stopBook.validConditionalOrder(this._marketPrice, stopLimit)
		) {
			// Both legs share the ID, which validateLimitOrder has checked once
			this._limit(
				{
					id: options.id,
					side: options.side,
					size: options.size,
					price: options.price,
					timeInForce: options.timeInForce,
					postOnly: options.postOnly,
					accountId: options.accountId,
					stpMode: options.stpMode,
				},
				response,
				options.stopPrice,
			);
			if (response.err !== null) return response;

			// The stop exists only if the limit leg rests without having traded
			if (this.orders.get(String(options.id))?.ocoStopPrice !== undefined) {
				this.stopBook.add(stopLimit);
				response.done.push(stopLimit.toObject());
			}
		} else {
			response.err = CustomError(ERROR.INVALID_CONDITIONAL_ORDER);
		}
		return response;
	};

	private readonly _stopOrder = (
		stopOrder: StopMarketOrder | StopLimitOrder,
		response: IProcessOrder,
	): IProcessOrder => {
		if (this.stopBook.validConditionalOrder(this._marketPrice, stopOrder)) {
			this.stopBook.add(stopOrder);
			response.done.push(stopOrder.toObject());
		} else {
			response.err = CustomError(ERROR.INVALID_CONDITIONAL_ORDER);
		}
		return response;
	};

	private readonly restoreSnapshot = (snapshot: Snapshot): void => {
		this._lastOp = snapshot.lastOp;
		this._marketPrice = snapshot.marketPrice ?? 0;
		const limits = [...snapshot.bids, ...snapshot.asks].flatMap(
			(level) => level.orders,
		);
		const stops = [
			...(snapshot.stopBook?.bids ?? []),
			...(snapshot.stopBook?.asks ?? []),
		].flatMap((level) => level.orders);
		if (![...limits, ...stops].every(({ size }) => isValidSize(size))) {
			throw CustomError(ERROR.INVALID_QUANTITY);
		}
		// A string price would open a second level next to the one of the number
		const priced = [...limits, ...stops].filter(
			({ type }) => type !== OrderType.STOP_MARKET,
		) as Array<{ price: number }>;
		if (!priced.every(({ price }) => isPositiveFinite(price))) {
			throw CustomError(ERROR.INVALID_PRICE);
		}

		const limitById = new Map(limits.map((order) => [String(order.id), order]));
		if (limitById.size < limits.length) {
			throw CustomError(ERROR.ORDER_ALREDY_EXISTS);
		}
		const linkedStops = this.findLinkedStops(limitById, stops);
		for (const stop of stops) {
			let { size } = stop;
			if (isOCOStop(stop)) {
				if (linkedStops.get(String(stop.id)) !== stop) continue;
				size = (limitById.get(String(stop.id)) as ILimitOrder).size;
			}
			// With two stops, the wrong one could be removed, resized or left pending
			if (this.stopBook.get(stop.id) !== undefined) {
				throw CustomError(ERROR.ORDER_ALREDY_EXISTS);
			}
			// @ts-expect-error // TODO fix types
			this.stopBook.add(OrderFactory.createOrder({ ...stop, size }));
		}
		for (const limit of limits) {
			const order = OrderFactory.createOrder({
				...limit,
				ocoStopPrice: linkedStops.get(String(limit.id))?.stopPrice,
			});
			this.orders.set(String(order.id), order);
			(order.side === Side.BUY ? this.bids : this.asks).append(order);
		}
	};

	/**
	 * The stop leg of each OCO in a snapshot, by ID. Versions before 11 could save a
	 * limit leg without `ocoStopPrice` or with a wrong one, and could leave the stop
	 * pending when its limit leg had traded or was gone: such a stop is not returned.
	 */
	private readonly findLinkedStops = (
		limitById: Map<string, ILimitOrder>,
		stops: IStopOrder[],
	): Map<string, IStopOrder> => {
		const linked = new Map<string, IStopOrder>();
		for (const stop of stops) {
			if (!isOCOStop(stop)) continue;
			const id = String(stop.id);
			const limit = limitById.get(id);
			if (limit?.side !== stop.side || limit.size < limit.origSize) continue;
			// An ID used again can have two stops: take the one that the limit leg refers
			// to, or else the newest
			const other = linked.get(id);
			const { ocoStopPrice } = limit;
			if (
				other === undefined ||
				stop.stopPrice === ocoStopPrice ||
				(other.stopPrice !== ocoStopPrice && stop.time > other.time)
			) {
				linked.set(id, stop);
			}
		}
		return linked;
	};

	/**
	 * Remove an existing order with given ID from the order book
	 * @param orderID The id of the order to be deleted
	 * @param internalDeletion Set to true when the delete comes from internal operations
	 * @returns The removed order if exists or `undefined`
	 */
	private readonly _cancelOrder = (
		orderID: string,
		internalDeletion = false,
	): ICancelOrder | undefined => {
		const order = this.orders.get(String(orderID));
		const response: ICancelOrder = {};
		if (order !== undefined) {
			this.orders.delete(String(orderID));
			const side = order.side === Side.BUY ? this.bids : this.asks;
			response.order = side.remove(order)?.toObject();

			// Delete OCO Order only when the delete request comes from user
			if (!internalDeletion && order.ocoStopPrice !== undefined) {
				response.stopOrder = this.stopBook
					.remove(order.side, orderID, order.ocoStopPrice)
					?.toObject();
			}
		} else {
			const stop = this.stopBook.get(orderID);
			if (stop === undefined) return;
			response.stopOrder = this.stopBook
				.remove(stop.side, orderID, stop.stopPrice)
				?.toObject();
		}

		if (this.enableJournaling) {
			response.log = {
				opId: internalDeletion ? this._lastOp : ++this._lastOp,
				ts: Date.now(),
				op: "d",
				o: { orderID },
			};
		}
		return response;
	};

	private readonly getProcessOrderResponse = (size: number): IProcessOrder => {
		return {
			done: [],
			activated: [],
			partial: null,
			partialQuantityProcessed: 0,
			quantityLeft: size,
			err: null,
		};
	};

	private readonly createLimitOrder = (
		response: IProcessOrder,
		side: Side,
		orderID: string,
		size: number,
		price: number,
		postOnly: boolean,
		timeInForce: TimeInForce,
		ocoStopPrice?: number,
		takerAccountId?: string,
		stpMode?: SelfTradePreventionMode,
	): LimitOrder | undefined => {
		let quantityToTrade = size;
		let sideToProcess: OrderSide;
		let sideToAdd: OrderSide;
		let comparator: (a: number, b: number) => boolean;
		let iter: () => OrderQueue | undefined;
		if (side === Side.BUY) {
			sideToAdd = this.bids;
			sideToProcess = this.asks;
			comparator = this.greaterThanOrEqual;
			iter = this.asks.minPriceQueue;
		} else {
			sideToAdd = this.asks;
			sideToProcess = this.bids;
			comparator = this.lowerThanOrEqual;
			iter = this.bids.maxPriceQueue;
		}

		if (timeInForce === TimeInForce.FOK) {
			// FOK is atomic, so this check is STP-aware.
			const fillable = this.canFillOrder(
				sideToProcess,
				(levelPrice: number) => comparator(price, levelPrice),
				size,
				takerAccountId,
				stpMode,
			);
			if (!fillable) {
				response.err = CustomError(ERROR.LIMIT_ORDER_FOK_NOT_FILLABLE);
				return;
			}
		}
		let bestPrice = iter();
		this.resetTradeRange();
		while (
			quantityToTrade > 0 &&
			sideToProcess.len() > 0 &&
			bestPrice !== undefined &&
			comparator(price, bestPrice.price()) &&
			response.err === null
		) {
			if (postOnly) {
				response.err = CustomError(ERROR.LIMIT_ORDER_POST_ONLY);
				return;
			}
			const {
				done,
				partial,
				partialQuantityProcessed,
				quantityLeft,
				stpExpired,
				err,
			} = this.processQueue(
				bestPrice,
				quantityToTrade,
				takerAccountId,
				stpMode,
			);
			for (const order of done) response.done.push(order);
			response.partial = partial;
			response.partialQuantityProcessed = partialQuantityProcessed;
			quantityToTrade = quantityLeft;
			response.quantityLeft = quantityToTrade;
			if (err !== null) {
				response.err = err;
			}
			if (stpExpired !== undefined) {
				if (response.stpExpired === undefined) {
					response.stpExpired = [];
				}
				for (const order of stpExpired) response.stpExpired.push(order);
			}
			bestPrice = iter();
		}

		// If STP triggered (EXPIRE_TAKER or EXPIRE_BOTH), don't add order to book
		if (response.err !== null) {
			return;
		}

		let order: LimitOrder;
		const takerQty = size - quantityToTrade;
		const makerQty = quantityToTrade;
		if (quantityToTrade > 0) {
			order = OrderFactory.createOrder({
				type: OrderType.LIMIT,
				id: orderID,
				side,
				size: quantityToTrade,
				origSize: size,
				price,
				time: Date.now(),
				timeInForce,
				postOnly,
				takerQty,
				makerQty,
				accountId: takerAccountId,
				stpMode: stpMode,
				// An OCO limit leg that traded on entry has no stop to refer to
				ocoStopPrice: takerQty === 0 ? ocoStopPrice : undefined,
			});
			if (response.done.length > 0) {
				response.partialQuantityProcessed = size - quantityToTrade;
				response.partial = order.toObject();
			}
			this.orders.set(String(orderID), sideToAdd.append(order));
		} else {
			let totalQuantity = 0;
			let totalPrice = 0;

			response.done.forEach((order: IOrder) => {
				totalQuantity += order.size;
				totalPrice += (order as ILimitOrder).price * order.size;
			});

			if (response.partialQuantityProcessed > 0 && response.partial !== null) {
				totalQuantity += response.partialQuantityProcessed;
				totalPrice +=
					response.partial.price * response.partialQuantityProcessed;
			}
			order = OrderFactory.createOrder({
				id: orderID,
				type: OrderType.LIMIT,
				side,
				size,
				origSize: size,
				price: totalPrice / totalQuantity,
				time: Date.now(),
				timeInForce,
				postOnly,
				takerQty,
				makerQty,
				accountId: takerAccountId,
				stpMode: stpMode,
			});
			response.done.push(order.toObject());
		}

		// If IOC order was not matched completely remove from the order book
		if (timeInForce === TimeInForce.IOC && quantityToTrade > 0) {
			this._cancelOrder(orderID, true);
		}
		return order;
	};

	private readonly resetTradeRange = (): void => {
		this.lowestTrade = Number.POSITIVE_INFINITY;
		this.highestTrade = Number.NEGATIVE_INFINITY;
	};

	/**
	 * Move the stop orders triggered by the last trades from the stop book to the
	 * end of `queue`, starting from the given side
	 */
	private readonly collectTriggeredStops = (
		side: Side,
		queue: StopOrder[],
	): void => {
		const { lowestTrade, highestTrade } = this;
		if (lowestTrade > highestTrade) return; // No trades
		this.resetTradeRange();
		if (this.stopBook.isEmpty()) return;
		const otherSide = side === Side.BUY ? Side.SELL : Side.BUY;
		for (const stopSide of [side, otherSide]) {
			for (const stopOrder of this.stopBook.takeTriggered(
				stopSide,
				lowestTrade,
				highestTrade,
			)) {
				// Cancel the limit leg now, or a stop that runs earlier could fill it
				if (stopOrder.type === OrderType.STOP_LIMIT && stopOrder.isOCO) {
					this._cancelOrder(stopOrder.id, true);
				}
				queue.push(stopOrder);
			}
		}
	};

	private readonly executeStop = (stopOrder: StopOrder): IProcessOrder => {
		const { id, side, size, accountId, stpMode } = stopOrder;
		const response = this.getProcessOrderResponse(size);
		// Only in a snapshot of a version before 11, which did not check these IDs
		if (this.orders.get(String(id)) !== undefined) {
			response.err = CustomError(ERROR.ORDER_ALREDY_EXISTS);
			return response;
		}
		if (stopOrder.type === OrderType.STOP_MARKET) {
			return this._market({ id, side, size, accountId, stpMode }, response);
		}
		const { price, timeInForce } = stopOrder;
		return this._limit(
			{ id, side, size, price, timeInForce, accountId, stpMode },
			response,
		);
	};

	/**
	 * Run the stop orders triggered by the submitted order, and those that they
	 * trigger in turn, then merge their results into the response. Call it once
	 * per operation, when the submitted order is concluded.
	 */
	private readonly settleStops = (
		side: Side,
		response: IProcessOrder,
	): void => {
		const queue: StopOrder[] = [];
		this.collectTriggeredStops(side, queue);
		if (queue.length === 0) return;

		const hasOwnPartial = response.partial !== null;
		const stopResults: IStopResult[] = [];
		response.stopResults = stopResults;
		// The queue grows while it is iterated. Results are pushed one by one:
		// concat would be quadratic, and spreading a long array overflows the stack
		for (const stopOrder of queue) {
			const {
				done,
				partial,
				partialQuantityProcessed,
				quantityLeft,
				err,
				stpExpired,
			} = this.executeStop(stopOrder);
			const order = stopOrder.toObject();
			response.activated.push(order);
			stopResults.push({
				order,
				done,
				partial,
				partialQuantityProcessed,
				quantityLeft,
				err,
				...(stpExpired !== undefined ? { stpExpired } : {}),
			});
			for (const doneOrder of done) response.done.push(doneOrder);
			if (stpExpired !== undefined) {
				response.stpExpired ??= [];
				for (const expired of stpExpired) response.stpExpired.push(expired);
			}
			if (!hasOwnPartial) {
				const restsUntraded =
					stopOrder.type === OrderType.STOP_LIMIT &&
					err === null &&
					quantityLeft === stopOrder.size;
				// An untraded IOC stop is not in the book, so there is nothing to report
				const reported =
					partial ?? (restsUntraded ? this.order(stopOrder.id) : undefined);
				if (reported !== undefined) {
					response.partial = reported;
					response.partialQuantityProcessed = partialQuantityProcessed;
				}
			}
			this.collectTriggeredStops(stopOrder.side, queue);
		}
	};

	private readonly replayJournal = (journal: JournalLog[]): void => {
		for (const log of journal) {
			// Skipping what an older version accepted would give a different book
			const sized = (log.op === "u" ? log.o?.orderUpdate : log.o) as
				| { size?: number }
				| undefined;
			if (sized?.size != null && !isValidSize(sized.size)) {
				throw CustomError(ERROR.INVALID_JOURNAL_LOG);
			}
			switch (log.op) {
				case "m": {
					const { side, size } = log.o;
					if (side == null || size == null) {
						throw CustomError(ERROR.INVALID_JOURNAL_LOG);
					}
					this.market(log.o);
					break;
				}
				case "l": {
					const { side, id, size, price } = log.o;
					if (side == null || id == null || size == null || price == null) {
						throw CustomError(ERROR.INVALID_JOURNAL_LOG);
					}
					this.limit(log.o);
					break;
				}
				case "sm": {
					const { side, size, stopPrice } = log.o;
					if (side == null || size == null || stopPrice == null) {
						throw CustomError(ERROR.INVALID_JOURNAL_LOG);
					}
					this.stopMarket(log.o);
					break;
				}
				case "sl": {
					const { side, id, size, price, stopPrice } = log.o;
					if (
						side == null ||
						id == null ||
						size == null ||
						price == null ||
						stopPrice == null
					) {
						throw CustomError(ERROR.INVALID_JOURNAL_LOG);
					}
					this.stopLimit(log.o);
					break;
				}
				case "oco": {
					const { side, id, size, price, stopPrice, stopLimitPrice } = log.o;
					if (
						side == null ||
						id == null ||
						size == null ||
						price == null ||
						stopPrice == null ||
						stopLimitPrice == null
					) {
						throw CustomError(ERROR.INVALID_JOURNAL_LOG);
					}
					this.oco(log.o);
					break;
				}
				case "d":
					if (log.o.orderID == null)
						throw CustomError(ERROR.INVALID_JOURNAL_LOG);
					this.cancel(log.o.orderID);
					break;
				case "u":
					if (log.o.orderID == null || log.o.orderUpdate == null) {
						throw CustomError(ERROR.INVALID_JOURNAL_LOG);
					}
					this.modify(log.o.orderID, log.o.orderUpdate);
					break;
				default:
					throw CustomError(ERROR.INVALID_JOURNAL_LOG);
			}
			// Also when journaling is off, so that a snapshot taken now is up to date
			if (Number.isFinite(log.opId)) {
				this._lastOp = log.opId;
			}
		}
	};

	/**
	 * OCO Order:
	 *    Buy: price < marketPrice < stopPrice
	 *    Sell: price > marketPrice > stopPrice
	 */
	private readonly validateOCOOrder = (options: OCOOrderOptions): boolean => {
		let response = false;
		if (
			!isPositiveFinite(options.stopPrice) ||
			!isPositiveFinite(options.stopLimitPrice)
		)
			return response;
		if (
			options.side === Side.BUY &&
			options.price < this._marketPrice &&
			this._marketPrice < options.stopPrice
		) {
			response = true;
		}
		if (
			options.side === Side.SELL &&
			options.price > this._marketPrice &&
			this._marketPrice > options.stopPrice
		) {
			response = true;
		}
		return response;
	};

	private readonly greaterThanOrEqual = (a: number, b: number): boolean => {
		return a >= b;
	};

	private readonly lowerThanOrEqual = (a: number, b: number): boolean => {
		return a <= b;
	};

	private readonly processQueue = (
		orderQueue: OrderQueue,
		quantityToTrade: number,
		takerAccountId?: string,
		stpMode?: SelfTradePreventionMode,
	): IProcessOrder => {
		const response: IProcessOrder = {
			done: [],
			activated: [],
			partial: null,
			partialQuantityProcessed: 0,
			quantityLeft: quantityToTrade,
			err: null,
		};
		if (response.quantityLeft > 0) {
			while (orderQueue.len() > 0 && response.quantityLeft > 0) {
				const headOrder = orderQueue.head();
				if (headOrder !== undefined) {
					// Self-Trade Prevention check
					if (
						takerAccountId &&
						headOrder.accountId === takerAccountId &&
						stpMode != null &&
						stpMode !== SelfTradePreventionMode.NONE
					) {
						switch (stpMode) {
							case SelfTradePreventionMode.EXPIRE_MAKER: {
								// Remove the maker order from the book, continue matching
								const removedOrder = this._cancelOrder(headOrder.id, true);
								if (removedOrder?.order !== undefined) {
									if (response.stpExpired === undefined) {
										response.stpExpired = [];
									}
									response.stpExpired.push(removedOrder.order);
								}
								this.removeLinkedStop(headOrder);
								continue;
							}
							case SelfTradePreventionMode.EXPIRE_TAKER: {
								// Taker expires immediately, nothing matches.
								// response.quantityLeft is intentionally left untouched: it already
								// holds the unfilled quantity, which is lower than the level-entry
								// `quantityToTrade` when STP triggers after a partial fill inside
								// this price level. Resetting it would resurrect filled quantity.
								response.err = CustomError(ERROR.STP_TRIGGERED);
								return response;
							}
							case SelfTradePreventionMode.EXPIRE_BOTH: {
								// Remove maker from book AND expire taker.
								// As in EXPIRE_TAKER, response.quantityLeft must keep the running
								// unfilled quantity rather than the level-entry quantityToTrade.
								const removedOrder = this._cancelOrder(headOrder.id, true);
								if (removedOrder?.order !== undefined) {
									if (response.stpExpired === undefined) {
										response.stpExpired = [];
									}
									response.stpExpired.push(removedOrder.order);
								}
								this.removeLinkedStop(headOrder);
								response.err = CustomError(ERROR.STP_TRIGGERED);
								return response;
							}
						}
					}

					if (response.quantityLeft < headOrder.size) {
						const side = headOrder.side === Side.BUY ? this.bids : this.asks;
						side.reduce(headOrder, response.quantityLeft);
						// Any fill removes the linked OCO stop
						this.removeLinkedStop(headOrder);
						headOrder.ocoStopPrice = undefined;
						response.partial = headOrder.toObject();
						response.partialQuantityProcessed = response.quantityLeft;
						response.quantityLeft = 0;
					} else {
						response.quantityLeft = response.quantityLeft - headOrder.size;
						const canceledOrder = this._cancelOrder(headOrder.id, true);
						/* node:coverage ignore next - Unable to test when order is undefined */
						if (canceledOrder?.order !== undefined) {
							response.done.push(canceledOrder.order);
						}
					}
					this.removeLinkedStop(headOrder);
					this._marketPrice = headOrder.price;
					this.lowestTrade = Math.min(this.lowestTrade, headOrder.price);
					this.highestTrade = Math.max(this.highestTrade, headOrder.price);
				}
			}
		}
		return response;
	};

	/** Tells whether a limit order at `price` would match at once */
	private readonly crosses = (side: Side, price: number): boolean => {
		const best =
			side === Side.BUY ? this.asks.minPriceQueue() : this.bids.maxPriceQueue();
		if (best === undefined) return false;
		return side === Side.BUY
			? this.greaterThanOrEqual(price, best.price())
			: this.lowerThanOrEqual(price, best.price());
	};

	/** Remove the pending stop leg of an OCO limit order, if it has one */
	private readonly removeLinkedStop = (order: LimitOrder): void => {
		if (order.ocoStopPrice !== undefined) {
			this.stopBook.remove(order.side, order.id, order.ocoStopPrice);
		}
	};

	/**
	 * Tells whether a self-trade check is required for this order, which is also the
	 * point past which level volumes stop being enough and orders must be walked
	 * individually.
	 *
	 * The conditions mirror the guard in `processQueue`, and the two must stay
	 * equivalent: if this reports a check where the matcher would not, a FOK order
	 * gets rejected as not fillable while the same order would otherwise have
	 * matched.
	 */
	private readonly shouldCheckSelfTrade = (
		takerAccountId?: string,
		stpMode?: SelfTradePreventionMode,
	): boolean => {
		return (
			Boolean(takerAccountId) &&
			stpMode != null &&
			stpMode !== SelfTradePreventionMode.NONE
		);
	};

	/**
	 * Decides whether a FOK order can be filled in full, before the book is touched.
	 *
	 * Liquidity is walked in the same order the matcher consumes it, and a maker
	 * belonging to the taker's own account is not tradeable when STP is active.
	 * The three modes differ in how they stop the walk:
	 * EXPIRE_MAKER expires the maker and matching continues past it, while
	 * EXPIRE_TAKER and EXPIRE_BOTH stop the taker there, leaving no liquidity
	 * beyond that maker reachable.
	 *
	 * Only the STP-active path has to inspect individual orders. Without STP there
	 * is nothing to rule out, so level volumes are exact and the walk stays one
	 * step per price level.
	 *
	 * @param isLevelReachable - tells whether a level is within the taker's price.
	 * @returns true when `size` can be filled in full.
	 */
	private readonly canFillOrder = (
		orderSide: OrderSide,
		isLevelReachable: (levelPrice: number) => boolean,
		size: number,
		takerAccountId?: string,
		stpMode?: SelfTradePreventionMode,
	): boolean => {
		// Necessary condition regardless of STP, and the only one without it
		let cumulativeSize = 0;
		// biome-ignore lint/suspicious/useIterableCallbackReturn: the forEach of the priceTree must return true to break the loop
		orderSide.priceTree().forEach((levelPrice: number, level: OrderQueue) => {
			if (isLevelReachable(levelPrice) && cumulativeSize < size) {
				cumulativeSize += level.volume();
			} else {
				return true; // break the loop
			}
		});
		if (cumulativeSize < size) return false;
		if (!this.shouldCheckSelfTrade(takerAccountId, stpMode)) return true;
		// A same-account maker is not tradeable, so the walk has to inspect orders
		// rather than just level volumes. The price tree is ordered best-price-first
		// on both sides, which is the order the matcher consumes levels in. Snapshot
		// the reachable levels rather than polling for the next one: this walk removes
		// nothing, so polling would keep returning the level it is already on.
		const levels: OrderQueue[] = [];
		orderSide.priceTree().forEach((levelPrice: number, level: OrderQueue) => {
			if (isLevelReachable(levelPrice)) {
				levels.push(level);
			}
		});

		let quantityLeft = size;
		for (const level of levels) {
			for (const order of level.toArray()) {
				// `shouldCheckSelfTrade` above already guarantees takerAccountId is a
				// non-empty string, so this cannot match an order that has no
				// accountId, nor a second order with an empty one.
				if (order.accountId === takerAccountId) {
					if (stpMode !== SelfTradePreventionMode.EXPIRE_MAKER) {
						// EXPIRE_TAKER / EXPIRE_BOTH stop the taker here, so no
						// liquidity beyond this maker is reachable. STP is guaranteed
						// active in this branch, so every other mode aborts.
						return false;
					}
					// EXPIRE_MAKER expires the maker, so it offers no tradeable size
					// and the walk continues past it.
					continue;
				}
				if (quantityLeft <= order.size) {
					// The taker completes here, so an STP maker further down the queue
					// is never reached, exactly as in `processQueue`.
					return true;
				}
				quantityLeft -= order.size;
			}
		}
		return false;
	};

	// IDs are unique across resting and pending stop orders
	private readonly isDuplicateId = (id: string): boolean => {
		return (
			this.orders.get(String(id)) !== undefined ||
			this.stopBook.get(id) !== undefined
		);
	};

	private readonly validateMarketOrder = (
		order: MarketOrderOptions | StopMarketOrderOptions,
	): IProcessOrder => {
		const response = this.getProcessOrderResponse(order.size);

		if (![Side.SELL, Side.BUY].includes(order.side)) {
			response.err = CustomError(ERROR.INVALID_SIDE);
			return response;
		}

		if (!isValidSize(order.size)) {
			response.err = CustomError(ERROR.INSUFFICIENT_QUANTITY);
			return response;
		}

		if (isUnknownStpMode(order.stpMode)) {
			response.err = CustomError(ERROR.INVALID_STP_MODE);
			return response;
		}
		return response;
	};

	private readonly validateLimitOrder = (
		options: LimitOrderOptions | StopLimitOrderOptions,
	): IProcessOrder => {
		const response = this.getProcessOrderResponse(options.size);

		if (![Side.SELL, Side.BUY].includes(options.side)) {
			response.err = CustomError(ERROR.INVALID_SIDE);
			return response;
		}

		if (options.id == null) {
			response.err = CustomError(ERROR.INVALID_ORDER_ID);
			return response;
		}

		if (this.isDuplicateId(options.id)) {
			response.err = CustomError(ERROR.ORDER_ALREDY_EXISTS);
			return response;
		}

		if (!isValidSize(options.size)) {
			response.err = CustomError(ERROR.INVALID_QUANTITY);
			return response;
		}

		if (!isPositiveFinite(options.price)) {
			response.err = CustomError(ERROR.INVALID_PRICE);
			return response;
		}

		if (
			options.timeInForce &&
			!validTimeInForce.includes(options.timeInForce)
		) {
			response.err = CustomError(ERROR.INVALID_TIF);
			return response;
		}

		if (isUnknownStpMode(options.stpMode)) {
			response.err = CustomError(ERROR.INVALID_STP_MODE);
			return response;
		}
		return response;
	};
	/* node:coverage ignore next - Don't know why first and last line of each file count as uncovered */
}
