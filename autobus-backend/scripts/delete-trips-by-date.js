require('dotenv').config()

const { db } = require('../db')

// Использование:
//   node scripts/delete-trips-by-date.js --dates=2026-12-24,2026-12-25
//   node scripts/delete-trips-by-date.js --dates=2026-12-24..2026-12-26 --routes=14,15
//   добавьте --apply для удаления, --cancel чтобы дополнительно записать даты в schedule_exceptions

function parseArgs(args) {
  const opts = { apply: false, cancel: false, dates: [], routes: [] }
  for (const arg of args) {
    if (arg === '--apply') opts.apply = true
    else if (arg === '--cancel') opts.cancel = true
    else if (arg.startsWith('--dates=')) opts.dates = expandDates(arg.slice(8))
    else if (arg.startsWith('--routes=')) {
      opts.routes = arg.slice(9).split(',').map(Number).filter(Number.isInteger)
    } else throw new Error(`Unknown option: ${arg}`)
  }
  if (!opts.dates.length) throw new Error('Укажите даты: --dates=2026-12-24,2026-12-25 или 2026-12-24..2026-12-26')
  return opts
}

function expandDates(value) {
  const result = new Set()
  for (const part of value.split(',')) {
    const [from, to = from] = part.split('..')
    for (const d of [from, to]) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error(`Неверная дата: ${d}`)
    }
    for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
      result.add(d.toISOString().slice(0, 10))
    }
  }
  return [...result].sort()
}

function placeholders(list) {
  return list.map(() => '?').join(', ')
}

async function getTrips(executor, dates, routes) {
  let sql = `SELECT t.id, t.route_id, t.date, t.time, t.schedule_id, r.from_city, r.to_city,
               (SELECT COUNT(*) FROM bookings b WHERE b.trip_id = t.id) AS booking_count,
               (SELECT COUNT(*) FROM pending_bookings p WHERE p.trip_id = t.id) AS order_count
             FROM trips t
             LEFT JOIN routes r ON r.id = t.route_id
             WHERE t.date IN (${placeholders(dates)})`
  const args = [...dates]
  if (routes.length) {
    sql += ` AND t.route_id IN (${placeholders(routes)})`
    args.push(...routes)
  }
  sql += ' ORDER BY t.date, t.route_id, t.time, t.id'
  const { rows } = await executor.execute({ sql, args })
  return rows.map(row => ({
    ...row,
    hasTickets: Number(row.booking_count) > 0 || Number(row.order_count) > 0,
  }))
}

async function main() {
  const { apply, cancel, dates, routes } = parseArgs(process.argv.slice(2))
  console.log(`Даты: ${dates.join(', ')}`)
  console.log(`Маршруты: ${routes.length ? routes.join(', ') : 'все'}`)

  const tx = await db.transaction('write')
  try {
    const trips = await getTrips(tx, dates, routes)
    const toDelete = trips.filter(t => !t.hasTickets)
    const kept = trips.filter(t => t.hasTickets)

    console.log(`Найдено рейсов: ${trips.length}`)
    console.log(`К удалению (без броней/заказов): ${toDelete.length}`)
    console.log(`Пропущено (есть брони/заказы): ${kept.length}`)
    for (const t of kept) {
      console.log(
        `  #${t.id} ${t.date} ${t.time} ${t.from_city || '—'} → ${t.to_city || '—'}` +
        ` (броней: ${t.booking_count}, заказов: ${t.order_count})`,
      )
    }

    if (!apply) {
      await tx.rollback()
      console.log('Dry-run: база данных не изменена. Для удаления передайте --apply.')
      return
    }

    for (const t of toDelete) {
      await tx.execute({
        sql: `DELETE FROM trips WHERE id = ?
              AND NOT EXISTS (SELECT 1 FROM bookings WHERE trip_id = ?)
              AND NOT EXISTS (SELECT 1 FROM pending_bookings WHERE trip_id = ?)`,
        args: [t.id, t.id, t.id],
      })
    }

    if (cancel) {
      const scheduled = new Set(toDelete.filter(t => t.schedule_id != null).map(t => `${t.schedule_id}|${t.date}`))
      for (const key of scheduled) {
        const [scheduleId, date] = key.split('|')
        await tx.execute({
          sql: `INSERT OR IGNORE INTO schedule_exceptions (schedule_id, date, action) VALUES (?, ?, 'cancel')`,
          args: [Number(scheduleId), date],
        })
      }
      console.log(`Записано исключений в schedule_exceptions: ${scheduled.size}`)
    }

    await tx.commit()
    console.log(`Удалено рейсов: ${toDelete.length}`)
  } catch (error) {
    try { await tx.rollback() } catch {}
    throw error
  }
}

main()
  .catch(error => {
    console.error(`Ошибка: ${error.message}`)
    process.exitCode = 1
  })
  .finally(() => db.close())