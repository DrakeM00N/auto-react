import { Link, useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useData } from '../context/DataContext'
import { isPrerender, useSiteStats, useUpcomingTrips } from '../lib/useTrips'
import { formatDate } from '../lib/format'
import { useDocumentMeta } from '../lib/useDocumentMeta'
import { useCountUp } from '../lib/useCountUp'
import { routePath } from '../lib/routeSlug'
import './Home.css'
import HeroBus from '../components/HeroBus'

const FAQ_ITEMS = [
  {
    question: 'Як забронювати квиток?',
    answer: 'Оберіть маршрут або рейс, натисніть "Забронювати", заповніть ім\'я, прізвище та номер телефону — і квиток ваш. Електронний квиток можна роздрукувати або зберегти на телефоні.',
  },
  {
    question: 'Чи можна скасувати бронювання?',
    answer: 'Так, скасувати бронювання можна в особистому кабінеті у розділі "Мої бронювання". Зверніться також до нашої підтримки за телефоном якщо виникли труднощі.',
  },
  {
    question: 'За скільки днів наперед можна купити квиток?',
    answer: 'Квитки доступні на всі заплановані рейси. Рекомендуємо бронювати заздалегідь — особливо на вихідні та святкові дні, коли місця розбирають швидко.',
  },
  {
    question: 'Що робити якщо я запізнився на рейс?',
    answer: 'На жаль, у разі запізнення квиток не переноситься і не повертається. Рекомендуємо приїжджати на місце відправлення за 10–15 хвилин до рейсу.',
  },
  {
    question: 'Скільки багажу можна взяти?',
    answer: 'Кожен пасажир може взяти одну велику валізу (до 20 кг) та один ручний багаж. Великогабаритний багаж уточнюйте у підтримки за телефоном.',
  },
  {
    question: 'Чи є знижки для дітей та пільговиків?',
    answer: 'Діти до 5 років їдуть безкоштовно на колінах у батьків. Для дітей від 5 до 12 років та пільговиків діє знижка 50%. Уточнюйте деталі при бронюванні.',
  },
]

const ICONS = {
  ticket: <><path d="M8 18h48v9a5 5 0 0 0 0 10v9H8v-9a5 5 0 0 0 0-10z" /><path d="M40 20v5m0 5v5m0 5v5" /></>,
  card: <><rect x="8" y="15" width="48" height="34" rx="5" /><path d="M8 26h48M16 40h12" /></>,
  phone: <><rect x="18" y="6" width="28" height="52" rx="6" /><path d="M25 22h6v6h-6zM35 22h4v4h-4zM25 34h4v4h-4zM33 32h6v6h-6zM28 50h8" /></>,
  user: <><circle cx="32" cy="22" r="11" /><path d="M11 54c2-12 10-18 21-18s19 6 21 18" /></>,
}


const BENEFITS = [
  ['ticket', 'Квиток онлайн', 'Оберіть рейс і забронюйте місце без черги в касі.'],
  ['card', 'Оплата карткою', 'Сплачуйте за квиток одразу під час бронювання.'],
  ['phone', 'Квиток у телефоні', 'Електронний квиток можна зберегти або роздрукувати.'],
  ['user', 'Особистий кабінет', 'Усі ваші бронювання зібрані в одному місці.'],
]

function TripSearch({ routes }) {
  const navigate = useNavigate()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [date, setDate] = useState('')
useEffect(() => setDate(new Date().toLocaleDateString('sv-SE')), [])
  const sorted = list => [...new Set(list)].sort((x, y) => x.localeCompare(y, 'uk'))
  const fromCities = sorted(routes.map(r => r.from))
  const toCities = sorted(routes.filter(r => !from || r.from === from).map(r => r.to))

  const submit = e => {
    e.preventDefault()
    const params = new URLSearchParams(Object.entries({ from, to, date }).filter(([, v]) => v))
    navigate(`/schedule?${params}`)
  }

  return (
    <form className="home-search" onSubmit={submit}>
      <label>Звідки
        <select value={from} onChange={e => { setFrom(e.target.value); setTo('') }}>
          <option value="">Оберіть місто</option>
          {fromCities.map(c => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label>Куди
        <select value={to} onChange={e => setTo(e.target.value)}>
          <option value="">Оберіть місто</option>
          {toCities.map(c => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label>Дата
        <input type="date" value={date} min={new Date().toLocaleDateString('sv-SE')} onChange={e => setDate(e.target.value)} />
      </label>
      <button type="submit">Знайти рейс</button>
    </form>
  )
}

function FaqItem({ item }) {
  const [open, setOpen] = useState(false)
  return (
    <div style={{ borderRadius: '16px', background: 'var(--bg2)', border: '1px solid var(--border)', overflow: 'hidden' }}>
      <button
        onClick={() => setOpen(prev => !prev)}
        style={{
          width: '100%', padding: '20px 24px', display: 'flex',
          justifyContent: 'space-between', alignItems: 'center', gap: '16px',
          background: 'none', border: 'none', color: 'var(--text)', cursor: 'pointer',
          textAlign: 'left', fontSize: '1rem', fontWeight: 600,
        }}
      >
        {item.question}
        <span style={{
          color: 'var(--accent)', fontSize: '1.4rem', lineHeight: 1,
          transform: open ? 'rotate(45deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0,
        }}>+</span>
      </button>
      {open && (
        <div style={{
          padding: '16px 24px 20px', color: 'var(--text2)', lineHeight: 1.7,
          fontSize: '0.95rem', borderTop: '1px solid var(--border)',
        }}>
          {item.answer}
        </div>
      )}
    </div>
  )
}

function Stat({ value, label }) {
  const display = useCountUp(value)
  return (
    <div className="stat">
      <div style={{ fontFamily: 'Unbounded', fontSize: '2rem', fontWeight: 700, color: 'var(--accent)' }}>{value == null ? '—' : display}</div>
      <div style={{ color: 'var(--text2)', fontSize: '0.9rem', marginTop: '4px' }}>{label}</div>
    </div>
  )
}

function Home() {
  useDocumentMeta({
    title: 'Автобусні квитки онлайн по Україні',
    description: 'Купуйте автобусні квитки онлайн: розклад рейсів, популярні маршрути, бронювання з оплатою картою та електронний квиток на телефон.',
  })

  // Головна НЕ завантажує весь каталог рейсів: три найближчі та лічильники
  // приходять двома невеликими запитами (/trips/upcoming, /stats).
  const { routes, loading: routesLoading } = useData()
  const prerender = isPrerender()
  const upcoming = useUpcomingTrips({ limit: 3, enabled: !prerender })
  const { stats } = useSiteStats({ enabled: !prerender })
  const loading = prerender || routesLoading || upcoming.loading
  const upcomingTrips = upcoming.trips
  const routesCount = stats?.routes ?? (routes.length || null)
  const tripsCount = stats?.trips ?? null
  const citiesCovered = stats?.cities ?? (routes.length ? new Set(routes.flatMap(r => [r.from, r.to])).size : null)

  return (
    <div>

      <section className="home-hero">
        <h1>Автобусні квитки по Україні</h1>
        <p>Оберіть напрямок і дату, а місце забронюйте онлайн</p>
        <TripSearch routes={routes} />
        <HeroBus />
      </section>

      <section className="home-stats">
        <Stat value={routesCount} label="Маршрутів" />
        <Stat value={tripsCount} label="Рейсів" />
        <Stat value={citiesCovered} label="Міст у мережі" />
      </section>

      <section className="home-band">
        <h2>Чому BusToRIA</h2>
        <ul className="home-benefits">
          {BENEFITS.map(([icon, title, text]) => (
            <li key={title}>
              <span className="home-icon"><svg viewBox="0 0 64 64" aria-hidden="true">{ICONS[icon]}</svg></span>
              <h3>{title}</h3><p>{text}</p></li>
          ))}
        </ul>
      </section>

      {/* НАЙБЛИЖЧІ РЕЙСИ */}
      <section style={{ padding: '60px 2rem', maxWidth: '900px', margin: '0 auto' }}>
        <h2 style={{ fontFamily: 'Unbounded', fontSize: '1.4rem', marginBottom: '8px' }}>
          Найближчі рейси
        </h2>
        <p style={{ color: 'var(--text2)', marginBottom: '32px' }}>
          Актуальні рейси на найближчі дні
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {loading ? (
            <>
              <div style={{ height: '80px', background: 'var(--bg3)', borderRadius: '12px' }} />
              <div style={{ height: '80px', background: 'var(--bg3)', borderRadius: '12px' }} />
              <div style={{ height: '80px', background: 'var(--bg3)', borderRadius: '12px' }} />
            </>
          ) : upcomingTrips.length ? upcomingTrips.map(trip => {
            const route = routes.find(r => r.id === trip.routeId)
            const freeSeats = trip.seats - (trip.bookedCount || 0)
            return (
              <div key={trip.id} className="trip-card" style={{
                display: 'flex', alignItems: 'center',
                justifyContent: 'space-between', padding: '20px 24px',
                flexWrap: 'wrap', gap: '16px',
              }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '1.05rem', marginBottom: '4px' }}>
                    <Link to={route ? routePath(route) : '/routes'}>{route?.from} → {route?.to}</Link>
                  </div>
                  <div style={{ color: 'var(--text2)', fontSize: '0.9rem' }}>
                    {formatDate(trip.date)} • відправлення о {trip.time}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text2)' }}>Місць</div>
                    <div style={{ fontWeight: 600, color: freeSeats < 10 ? '#E74C3C' : 'var(--accent)' }}>{freeSeats}</div>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text2)' }}>Ціна</div>
                    <div style={{ fontWeight: 600 }}>{trip.price} грн</div>
                  </div>
                  <Link to={`/booking?tripId=${trip.id}`} className="trip-card__cta">
                    Забронювати <span aria-hidden="true">→</span>
                  </Link>
                </div>
              </div>
            )
          }) : (
            <p style={{ color: 'var(--text2)' }}>Найближчих рейсів поки немає. Перевірте розклад пізніше.</p>
          )}
        </div>
        <div style={{ textAlign: 'center', marginTop: '32px' }}>
          <Link to="/schedule" style={{ color: 'var(--accent)', fontWeight: 500, borderBottom: '1px solid var(--accent)', paddingBottom: '2px', textDecoration: 'none' }}>
            Переглянути всі рейси →
          </Link>
        </div>
      </section>

      <section style={{ padding: '0 2rem 60px', maxWidth: '900px', margin: '0 auto' }}>
        <h2 style={{ fontFamily: 'Unbounded', fontSize: '1.4rem', marginBottom: '20px' }}>Популярні маршрути</h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
          {routes.slice(0, 6).map(route => (
            <Link key={route.id} to={routePath(route)} style={{ color: 'var(--accent)', border: '1px solid var(--border2)', borderRadius: '999px', padding: '9px 14px' }}>
              {route.from} — {route.to}
            </Link>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section style={{ padding: '60px 2rem', maxWidth: '760px', margin: '0 auto' }}>
        <h2 style={{ fontFamily: 'Unbounded', fontSize: '1.4rem', marginBottom: '8px', textAlign: 'center' }}>
          Часті запитання
        </h2>
        <p style={{ color: 'var(--text2)', marginBottom: '32px', textAlign: 'center' }}>
          Відповіді на найпоширеніші питання про наш сервіс
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {FAQ_ITEMS.map((item, i) => (
            <FaqItem key={i} item={item} />
          ))}
        </div>
      </section>

    </div>
  )
}

export default Home