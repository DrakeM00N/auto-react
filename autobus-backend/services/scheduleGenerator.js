const { db } = require('../db')

const DAY_NAMES = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const MINUTES_PER_DAY = 24 * 60
const BATCH_SIZE = 100

function formatDate(date) {
  return date.toISOString().slice(0, 10)
}

function todayInKyiv() {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Kyiv',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  const parts = Object.fromEntries(formatter.formatToParts(new Date()).map(part => [part.type, part.value]))
  return new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)))
}

function addDays(date, amount) {
  const next = new Date(date)
  next.setUTCDate(next.getUTCDate() + amount)
  return next
}

function calculateTimeline(date, departureTime, stops) {
  const [hours, minutes] = departureTime.split(':').map(Number)
  const departureMinutes = hours * 60 + minutes
  const timeline = stops.map(stop => {
    const totalMinutes = departureMinutes + Number(stop.offsetMin)
    const dayOffset = Math.floor(totalMinutes / MINUTES_PER_DAY)
    const minuteOfDay = totalMinutes % MINUTES_PER_DAY
    const time = `${String(Math.floor(minuteOfDay / 60)).padStart(2, '0')}:${String(minuteOfDay % 60).padStart(2, '0')}`
    return {
      city: stop.name || stop.city,
      time,
      date: formatDate(addDays(date, dayOffset)),
    }
  })
  const finalStop = timeline.at(-1)
  return { timeline, arrivalDate: finalStop.date, arrivalTime: finalStop.time }
}

function parseJson(raw, fallback) {
  try {
    const value = JSON.parse(raw)
    return value == null ? fallback : value
  } catch {
    return fallback
  }
}

async function runBatched(statements) {
  for (let i = 0; i < statements.length; i += BATCH_SIZE) {
    await db.batch(statements.slice(i, i + BATCH_SIZE), 'write')
  }
}

function buildTripData(schedule, stops, date) {
  const { timeline, arrivalDate, arrivalTime } = calculateTimeline(date, schedule.departure_time, stops)
  const intermediateStops = stops.map((stop, index) => ({
    name: stop.name || stop.city,
    address: stop.address || '',
    time: timeline[index].time,
  }))
  return {
    arrivalDate,
    arrivalTime,
    departurePoint: schedule.departure_point || null,
    arrivalPoint: schedule.arrival_point || null,
    carrier: schedule.carrier || null,
    amenities: JSON.stringify(parseJson(schedule.amenities, [])),
    intermediateStops: JSON.stringify(intermediateStops),
    stopsTimeline: JSON.stringify(timeline),
  }
}

// Возвращает UPDATE только для рейсов, у которых данные реально отличаются
function buildSyncStatements(schedule, stops, trips) {
  const statements = []
  for (const trip of trips) {
    if (trip.time !== schedule.departure_time) continue // рейс, сдвинутый админом
    const d = buildTripData(schedule, stops, new Date(`${trip.date}T00:00:00Z`))
    const unchanged =
      trip.arrival_date === d.arrivalDate &&
      trip.arrival_time === d.arrivalTime &&
      (trip.departure_point ?? null) === d.departurePoint &&
      (trip.arrival_point ?? null) === d.arrivalPoint &&
      (trip.carrier ?? null) === d.carrier &&
      trip.amenities === d.amenities &&
      trip.intermediate_stops === d.intermediateStops &&
      trip.stops_timeline === d.stopsTimeline
    if (unchanged) continue

    statements.push({
      sql: `UPDATE trips
        SET arrival_date = ?, arrival_time = ?,
          departure_point = ?, arrival_point = ?, carrier = ?,
          amenities = ?, intermediate_stops = ?, stops_timeline = ?
        WHERE id = ? AND schedule_id = ?`,
      args: [
        d.arrivalDate, d.arrivalTime, d.departurePoint, d.arrivalPoint, d.carrier,
        d.amenities, d.intermediateStops, d.stopsTimeline,
        trip.id, schedule.id,
      ],
    })
  }
  return statements
}

async function ensureStateTable() {
  await db.execute(`CREATE TABLE IF NOT EXISTS schedule_generation_state (
    schedule_id INTEGER PRIMARY KEY,
    generated_until TEXT NOT NULL
  )`)
}

// backfill: true — идти от сегодня и заполнить все пропуски (после массового удаления рейсов)
async function generateUpcomingTrips(daysAhead = 60, { backfill = false } = {}) {
  if (!Number.isInteger(daysAhead) || daysAhead < 0) {
    throw new Error('daysAhead must be a non-negative integer')
  }

  await ensureStateTable()
  const today = formatDate(todayInKyiv())

  const [schedulesResult, exceptionsResult, futureTripsResult, latestResult, stateResult] = await Promise.all([
    db.execute(`
      SELECT id, route_id, days_of_week, departure_time, seats, price, departure_point,
        arrival_point, bus_model, carrier, amenities, stops, valid_from, valid_until
      FROM route_schedules WHERE active = 1
    `),
    db.execute(`SELECT schedule_id, date FROM schedule_exceptions WHERE action = 'cancel'`),
    db.execute({
      sql: `SELECT id, route_id, schedule_id, date, time, arrival_date, arrival_time, departure_point,
              arrival_point, carrier, amenities, intermediate_stops, stops_timeline
            FROM trips WHERE date >= ?`,
      args: [today],
    }),
    db.execute(`SELECT schedule_id, MAX(date) AS latest_date FROM trips
                WHERE schedule_id IS NOT NULL GROUP BY schedule_id`),
    db.execute(`SELECT schedule_id, generated_until FROM schedule_generation_state`),
  ])

  const cancelled = new Set(exceptionsResult.rows.map(r => `${r.schedule_id}:${r.date}`))
  const latestBySchedule = new Map(latestResult.rows.map(r => [r.schedule_id, r.latest_date]))
  const stateBySchedule = new Map(stateResult.rows.map(r => [r.schedule_id, r.generated_until]))
  const existingBySchedule = new Set() // schedule_id:date
  const existingBySlot = new Set() // route_id:date:time
  const tripsBySchedule = new Map()
  for (const trip of futureTripsResult.rows) {
    existingBySlot.add(`${trip.route_id}:${trip.date}:${trip.time}`)
    if (trip.schedule_id == null) continue
    existingBySchedule.add(`${trip.schedule_id}:${trip.date}`)
    if (!tripsBySchedule.has(trip.schedule_id)) tripsBySchedule.set(trip.schedule_id, [])
    tripsBySchedule.get(trip.schedule_id).push(trip)
  }

  const horizonDate = addDays(todayInKyiv(), daysAhead)
  const statements = []
  let created = 0

  for (const schedule of schedulesResult.rows) {
    const days = parseJson(schedule.days_of_week, [])
    const stops = parseJson(schedule.stops, [])
    if (!Array.isArray(days) || !Array.isArray(stops) || stops.length === 0) continue

    statements.push(...buildSyncStatements(schedule, stops, tripsBySchedule.get(schedule.id) || []))

    // Отметка «сгенерировано до»: всё, что до неё и отсутствует, считается удалённым вручную
    const mark = stateBySchedule.get(schedule.id) ?? latestBySchedule.get(schedule.id)
    let startDate = todayInKyiv()
    if (!backfill && mark) {
      const afterMark = addDays(new Date(`${mark}T00:00:00Z`), 1)
      if (afterMark > startDate) startDate = afterMark
    }

    for (let date = startDate; date <= horizonDate; date = addDays(date, 1)) {
      const dateString = formatDate(date)
      if (!days.includes(DAY_NAMES[date.getUTCDay()])) continue
      if (schedule.valid_from && dateString < schedule.valid_from) continue
      if (schedule.valid_until && dateString > schedule.valid_until) continue
      if (cancelled.has(`${schedule.id}:${dateString}`)) continue

      const scheduleKey = `${schedule.id}:${dateString}`
      const slotKey = `${schedule.route_id}:${dateString}:${schedule.departure_time}`
      if (existingBySchedule.has(scheduleKey) || existingBySlot.has(slotKey)) continue
      existingBySchedule.add(scheduleKey)
      existingBySlot.add(slotKey)

      const d = buildTripData(schedule, stops, date)
      statements.push({
        sql: `INSERT INTO trips
          (route_id, date, time, price, seats, arrival_date, arrival_time,
           departure_point, arrival_point, bus_model, carrier, amenities,
           intermediate_stops, schedule_id, stops_timeline)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          schedule.route_id, dateString, schedule.departure_time, schedule.price, schedule.seats,
          d.arrivalDate, d.arrivalTime, d.departurePoint, d.arrivalPoint,
          schedule.bus_model || null, d.carrier, d.amenities,
          d.intermediateStops, schedule.id, d.stopsTimeline,
        ],
      })
      created += 1
    }

    statements.push({
      sql: `INSERT INTO schedule_generation_state (schedule_id, generated_until) VALUES (?, ?)
            ON CONFLICT(schedule_id) DO UPDATE SET
              generated_until = MAX(generated_until, excluded.generated_until)`,
      args: [schedule.id, formatDate(horizonDate)],
    })
  }

  await runBatched(statements)
  return created
}

module.exports = { generateUpcomingTrips, calculateTimeline, todayInKyiv }