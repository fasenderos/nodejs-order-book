import assert from "node:assert/strict";
import test from "node:test";
import { LimitOrder, OrderFactory } from "../src/order";
import { OrderQueue } from "../src/orderqueue";
import { OrderType, Side, TimeInForce } from "../src/types";

void test("it should append/update/remove orders from queue", () => {
	const price = 100;
	const oq = new OrderQueue(price);
	const order1 = OrderFactory.createOrder({
		type: OrderType.LIMIT,
		id: "order1",
		side: Side.SELL,
		size: 5,
		price,
		origSize: 5,
		timeInForce: TimeInForce.GTC,
		makerQty: 5,
		takerQty: 0,
	});
	const order2 = OrderFactory.createOrder({
		type: OrderType.LIMIT,
		id: "order2",
		side: Side.SELL,
		size: 5,
		price,
		origSize: 5,
		timeInForce: TimeInForce.GTC,
		makerQty: 5,
		takerQty: 0,
	});

	const head = oq.append(order1);
	const tail = oq.append(order2);

	assert.equal(head instanceof LimitOrder, true);
	assert.equal(tail instanceof LimitOrder, true);
	assert.deepStrictEqual(head, order1);
	assert.deepStrictEqual(tail, order2);
	assert.equal(oq.volume(), 10);
	assert.equal(oq.len(), 2);
	assert.equal(oq.price(), price);
	const orders = oq.toArray();
	assert.deepStrictEqual(orders[0].toObject(), order1.toObject());
	assert.deepStrictEqual(orders[1].toObject(), order2.toObject());

	const order3 = OrderFactory.createOrder({
		type: OrderType.LIMIT,
		id: "order3",
		side: Side.SELL,
		size: 10,
		price,
		origSize: 10,
		timeInForce: TimeInForce.GTC,
		makerQty: 10,
		takerQty: 0,
	});
	oq.append(order3);

	// A partial fill keeps the order at the head
	oq.reduce(order1, 2);
	assert.equal(order1.size, 3);
	assert.equal(oq.volume(), 18);
	assert.equal(oq.len(), 3);
	assert.equal(oq.head(), order1);

	const ids = () => oq.toArray().map((o) => o.id);

	// Remove from the middle, then the tail, then the head
	oq.remove(order2);
	assert.deepStrictEqual(ids(), ["order1", "order3"]);
	assert.equal(oq.volume(), 13);
	oq.remove(order3);
	assert.deepStrictEqual(ids(), ["order1"]);
	assert.equal(oq.tail(), order1);
	oq.append(order2);
	oq.remove(order1);
	assert.deepStrictEqual(ids(), ["order2"]);
	assert.equal(oq.head(), order2);
	assert.equal(oq.tail(), order2);

	// Empty the queue and use it again
	oq.remove(order2);
	assert.equal(oq.len(), 0);
	assert.equal(oq.volume(), 0);
	assert.equal(oq.head(), undefined);
	assert.equal(oq.tail(), undefined);
	oq.append(order3);
	assert.deepStrictEqual(ids(), ["order3"]);
});

void test("it should update order size and the volume", () => {
	const price = 100;
	const oq = new OrderQueue(price);
	const order1 = OrderFactory.createOrder({
		type: OrderType.LIMIT,
		id: "order1",
		side: Side.SELL,
		size: 5,
		price,
		origSize: 5,
		timeInForce: TimeInForce.GTC,
		makerQty: 5,
		takerQty: 0,
	});
	const order2 = OrderFactory.createOrder({
		type: OrderType.LIMIT,
		id: "order2",
		side: Side.SELL,
		size: 5,
		price,
		origSize: 5,
		timeInForce: TimeInForce.GTC,
		makerQty: 5,
		takerQty: 0,
	});

	oq.append(order1);
	oq.append(order2);

	assert.equal(oq.volume(), 10);

	const newSize = 10;
	oq.updateOrderSize(order1, newSize);

	assert.equal(oq.volume(), 15);
	assert.equal(order1.size, newSize);
	// Original size should not be changed
	assert.equal(order1.origSize, 5);
});
