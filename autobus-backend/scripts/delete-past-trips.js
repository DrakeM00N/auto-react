require('dotenv').config()

const { db } = require('../db')
const { todayInKyiv } = require('../services/scheduleGenerator')

// Использование:
//   node scripts/delete-past-trips.js                      — dry-run, всё до сегодняшнего дня
//   node scripts/delete-past-trips.js --before=2026-12-10  — dry-run, рейсы строго до этой даты
//   добавьте --apply для удаления
// Удаляются только рейсы без броней и заказов. Сегодняшние и будущие рейсы не затрагиваются.

function parseArgs(args) {
  const today = todayInKyiv().toISOString().slice(0, 10)
  const opts = { apply: false, before: today }
  for (const arg of args) {
    if (arg === '--apply') opts.apply = true
    else if (arg.startsWith('--before=')) opts.before = arg.slice(9)
    else throw new Error(`Unknown option: ${arg}`)
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(opts.before)) throw new Error(`Неверная дата: ${opts.before}`)
  if (opts.before > today) throw new Error(`--before не может быть позже сегодняшней даты (${today})`)
  return opts
}

async function main() {
  const { apply, before } = parseArgs(process.argv.slice(2))
  console.log(`Рейсы строго до ${before}`)

  const stats = await db.execute({
    sql: `SELECT
            COUNT(*) AS total,
            SUM(CASE WHEN EXISTS (SELECT 1 FROM bookings b WHERE b.trip_id = t.id)
                       OR EXISTS (SELECT 1 FROM pending_bookings p WHERE p.trip_id = t.id)
                     THEN 1 ELSE 0 END) AS with_tickets,
            MIN(date) AS first_date,
            MAX(date) AS last_date
          FROM trips t WHERE t.date < ?`,
    args: [before],
  })
  const row = stats.rows[0]
  const total = Number(row.total)
  const withTickets = Number(row.with_tickets || 0)
  console.log(`Всего прошедших рейсов: ${total} (${row.first_date} .. ${row.last_date})`)
  console.log(`С бронями/заказами (останутся): ${withTickets}`)
  console.log(`Без броней/заказов (к удалению): ${total - withTickets}`)

  if (!apply) {
    console.log('Dry-run: база данных не изменена. Для удаления передайте --apply.')
    return
  }

  const result = await db.execute({
    sql: `DELETE FROM trips
          WHERE date < ?
            AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.trip_id = trips.id)
            AND NOT EXISTS (SELECT 1 FROM pending_bookings p WHERE p.trip_id = trips.id)`,
    args: [before],
  })
  console.log(`Удалено рейсов: ${result.rowsAffected}`)
}

main()
  .catch(error => {
    console.error(`Ошибка: ${error.message}`)
    process.exitCode = 1
  })
  .finally(() => db.close())