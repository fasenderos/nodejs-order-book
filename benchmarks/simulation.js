/**
 * Simulated order flow. Usage: node benchmarks/simulation.js [operations]
 *
 * The flow of each scenario is generated first, against a book of its own, and
 * then replayed on new books: only the calls to the order book are measured.
 * The generator is seeded, so every run replays the same operations.
 */
const os = require('node:os')
const { OrderBook } = require('../dist/cjs/index.js')

const OPERATIONS = Number(process.argv[2] ?? 200000)
const ROUNDS = 5
if (!Number.isSafeInteger(OPERATIONS) || OPERATIONS < 1) {
  console.error('Usage: node benchmarks/simulation.js [operations]')
  process.exit(1)
}

/*
 * resting: orders in the book, reached before measuring and then kept stable by
 *   alternating new passive orders and cancels, which make up the rest of the flow
 * distance: average distance in ticks of a passive order from the reference price
 * drift: probability that the reference price moves by a tick at each operation
 * The others are shares of the operations
 */
const SCENARIOS = [
  {
    name: 'Liquid market',
    resting: 10000, distance: 20, drift: 0.01, market: 0.03, aggressive: 0.03, modify: 0.04
  },
  {
    name: 'Liquid market, with journaling',
    resting: 10000, distance: 20, drift: 0.01, market: 0.03, aggressive: 0.03, modify: 0.04, journaling: true
  },
  {
    name: 'Volatile market',
    resting: 5000, distance: 50, drift: 0.2, market: 0.15, aggressive: 0.15, modify: 0.05
  },
  {
    name: 'Long queues (50k orders on few prices)',
    resting: 50000, distance: 2, drift: 0.001, market: 0.05, aggressive: 0.05, modify: 0.02
  },
  {
    name: 'All order types, with self-trade prevention',
    resting: 10000, distance: 20, drift: 0.05, market: 0.05, aggressive: 0.05, modify: 0.04, conditional: 0.06, stp: true
  }
]

// mulberry32
function createRandom (seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function apply (book, op) {
  switch (op.type) {
    case 'limit': return book.limit(op.options)
    case 'market': return book.market(op.options)
    case 'cancel': return book.cancel(op.id)
    case 'modify': return book.modify(op.id, op.options)
    case 'stopLimit': return book.stopLimit(op.options)
    case 'stopMarket': return book.stopMarket(op.options)
    case 'oco': return book.oco(op.options)
  }
}

// Number of resting orders that were filled, in full or in part
function countFills (response, takerId) {
  const stopResults = response.stopResults ?? []
  const isMaker = (order, taker) => order !== null && order.id !== taker
  let fills = 0
  // The response also holds the results of the triggered stops. They are counted
  // one by one, because a stop can fill the order that has just triggered it
  const ofStops = new Set()
  for (const { order: { id }, done, partial } of stopResults) {
    ofStops.add(id)
    for (const order of [...done, partial]) {
      if (order === null) continue
      ofStops.add(order)
      if (isMaker(order, id)) fills++
    }
  }
  for (const order of [...response.done, response.partial]) {
    // A partial with the ID of a stop is that stop, now resting
    if (isMaker(order, takerId) && !ofStops.has(order) && !ofStops.has(order.id)) fills++
  }
  return fills
}

function generate (scenario, count) {
  const random = createRandom(1)
  const exponential = (mean) => -Math.log(1 - random()) * mean
  const book = new OrderBook()
  // IDs that can be canceled, with their position for a removal in constant time
  const live = []
  const position = new Map()
  const stops = new Set()
  const stats = { fills: 0, rejected: 0, rejectedStops: 0, mix: {} }
  let nextId = 0
  let reference = 100000

  const refresh = (id) => {
    const exists = stops.has(id) || book.order(id) !== undefined
    if (exists && !position.has(id)) {
      position.set(id, live.length)
      live.push(id)
    } else if (!exists && position.has(id)) {
      const last = live.pop()
      if (last !== id) {
        live[position.get(id)] = last
        position.set(last, position.get(id))
      }
      position.delete(id)
    }
  }

  const order = (meanSize) => {
    const options = {
      side: random() < 0.5 ? 'buy' : 'sell',
      id: `order-${nextId++}`,
      size: 1 + Math.floor(exponential(meanSize))
    }
    if (scenario.stp) {
      options.accountId = `account-${Math.floor(random() * 50)}`
      options.stpMode = ['EXPIRE_TAKER', 'EXPIRE_MAKER', 'EXPIRE_BOTH'][Math.floor(random() * 3)]
    }
    return options
  }
  // Moves a price away from the spread (or through it, with a negative distance)
  const away = (side, from, ticks) => side === 'buy' ? from - ticks : from + ticks
  const passiveDistance = () => 1 + Math.floor(exponential(scenario.distance))

  const passive = () => {
    const options = order(50)
    options.price = away(options.side, reference, passiveDistance())
    return { type: 'limit', options }
  }

  const conditional = () => {
    const options = order(50)
    const { side } = options
    const market = book.marketPrice
    const ticks = passiveDistance()
    options.stopPrice = away(side, market, -ticks)
    const kind = random()
    if (kind < 0.4) return { type: 'stopMarket', options }
    if (kind < 0.8) {
      options.price = away(side, options.stopPrice, -5)
      return { type: 'stopLimit', options }
    }
    options.price = away(side, market, ticks)
    options.stopLimitPrice = away(side, options.stopPrice, -5)
    return { type: 'oco', options }
  }

  // Each kind of operation takes its share of the range from 0 to 1
  const marketEnd = scenario.market
  const aggressiveEnd = marketEnd + scenario.aggressive
  const modifyEnd = aggressiveEnd + scenario.modify
  const conditionalEnd = modifyEnd + (scenario.conditional ?? 0)

  const next = () => {
    const pick = random()
    if (pick < marketEnd) return { type: 'market', options: order(80) }
    if (pick < aggressiveEnd) {
      const options = order(80)
      options.price = away(options.side, reference, -3)
      const tif = random()
      if (tif < 0.3) options.timeInForce = 'IOC'
      else if (tif < 0.4) options.timeInForce = 'FOK'
      return { type: 'limit', options }
    }
    if (pick < modifyEnd && live.length > 0) {
      const id = live[Math.floor(random() * live.length)]
      const resting = book.order(id)
      if (resting !== undefined) {
        return { type: 'modify', id, options: { price: away(resting.side, reference, passiveDistance()) } }
      }
    }
    if (pick >= modifyEnd && pick < conditionalEnd && book.marketPrice > 0) return conditional()
    if (live.length < scenario.resting) return passive()
    return { type: 'cancel', id: live[Math.floor(random() * live.length)] }
  }

  const run = (op) => {
    const response = apply(book, op)
    const id = op.id ?? op.options.id
    if (op.type === 'cancel') {
      stops.delete(id)
    } else {
      // An OCO that trades on entry has no stop, and one that trades when modified loses it
      if (response.done.some((o) => o.id === id && o.type.startsWith('stop'))) stops.add(id)
      else if (op.type === 'modify' && (response.done.length > 0 || response.partial !== null)) stops.delete(id)
      for (const stop of response.activated) stops.delete(stop.id)
      for (const { id: other } of [...response.done, ...response.activated, ...(response.stpExpired ?? [])]) {
        // A limit leg that traded or expired takes its stop with it
        if (other !== id) stops.delete(other)
        refresh(other)
      }
      if (response.partial !== null && response.partial.id !== id) {
        stops.delete(response.partial.id)
        refresh(response.partial.id)
      }
    }
    refresh(id)
    return response
  }

  const setup = []
  while (live.length < scenario.resting) {
    const op = passive()
    setup.push(op)
    run(op)
  }

  const operations = []
  for (let i = 0; i < count; i++) {
    if (random() < scenario.drift) reference += random() < 0.5 ? 1 : -1
    const op = next()
    operations.push(op)
    const response = run(op)
    stats.mix[op.type] = (stats.mix[op.type] ?? 0) + 1
    if (op.type !== 'cancel') {
      stats.fills += countFills(response, op.id ?? op.options.id)
      if (response.err !== null) stats.rejected++
      for (const { err } of response.stopResults ?? []) if (err !== null) stats.rejectedStops++
    } else if (response === undefined) {
      throw new Error(`Canceled an order that does not exist: ${op.id}`)
    }
  }
  const [asks, bids] = book.depth()
  stats.levels = asks.length + bids.length
  stats.final = JSON.stringify([asks, bids])
  return { setup, operations, stats }
}

function prepareBook ({ setup }, enableJournaling) {
  const book = new OrderBook({ enableJournaling })
  for (const op of setup) apply(book, op)
  return book
}

const number = (n) => Math.round(n).toLocaleString('en-US')
const micros = (ns) => `${(ns / 1000).toFixed(1)} µs`

function simulate (scenario) {
  const flow = generate(scenario, OPERATIONS)
  const { operations, stats } = flow
  const times = []
  // The first round only warms up
  for (let round = 0; round <= ROUNDS; round++) {
    const book = prepareBook(flow, scenario.journaling)
    const start = process.hrtime.bigint()
    for (let i = 0; i < operations.length; i++) apply(book, operations[i])
    const elapsed = Number(process.hrtime.bigint() - start)
    if (round > 0) times.push(elapsed)
    if (JSON.stringify(book.depth()) !== stats.final) throw new Error('The replay gave a different book')
  }
  const seconds = times.sort((a, b) => a - b)[ROUNDS >> 1] / 1e9

  // Timing every call has a cost, so latencies are taken in a round of their own
  const latencies = new Float64Array(operations.length)
  const book = prepareBook(flow, scenario.journaling)
  for (let i = 0; i < operations.length; i++) {
    const start = process.hrtime.bigint()
    apply(book, operations[i])
    latencies[i] = Number(process.hrtime.bigint() - start)
  }
  latencies.sort()
  const percentile = (p) => micros(latencies[Math.ceil(latencies.length * p) - 1])

  const mix = Object.entries(stats.mix)
    .sort((a, b) => b[1] - a[1])
    .map(([type, n]) => `${type} ${(n / operations.length * 100).toFixed(1)}%`)
  console.log(`\n# ${scenario.name}`)
  console.log(`  flow        ${mix.join(', ')}`)
  console.log(`  book        ${number(scenario.resting)} orders on ${number(stats.levels)} price levels`)
  console.log(`  throughput  ${number(operations.length / seconds)} operations/s, ${number(stats.fills / seconds)} fills/s`)
  console.log(`  latency     p50 ${percentile(0.5)}, p99 ${percentile(0.99)}, p99.9 ${percentile(0.999)}, max ${percentile(1)}`)
  const stops = scenario.conditional ? `, plus ${number(stats.rejectedStops)} triggered stops` : ''
  console.log(`  rejected    ${number(stats.rejected)} operations${stops} (FOK not fillable, self-trade prevention...)`)
}

console.log(`Node.js ${process.version}, ${os.cpus()[0]?.model.trim()}`)
console.log(`${number(OPERATIONS)} operations per scenario, median of ${ROUNDS} rounds`)
SCENARIOS.forEach(simulate)
