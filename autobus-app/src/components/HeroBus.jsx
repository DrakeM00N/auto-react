import './HeroBus.css'

const WINDOWS = [104, 166, 228, 290, 352, 414]

const COLORS = ['#FF4D4D', '#FFD23F', '#4DC3FF', '#FF7AD9', '#7CFF6B']

// гірлянда: лампочки на дроті, що провисає дугами по 88px
const garland = y => Array.from({ length: 41 }, (_, i) => ({
  x: 100 + i * 11,
  y: y + 9 * Math.sin((Math.PI * (i % 8)) / 8),
}))

function Garland({ y }) {
  const bulbs = garland(y)
  return (
    <g>
      <polyline points={bulbs.map(b => `${b.x},${b.y}`).join(' ')} fill="none" stroke="#0E1512" strokeWidth="1.5" />
      {bulbs.filter((_, i) => i % 2 === 0).map((b, i) => (
        <g key={b.x} className="hb-bulb" style={{ animationDelay: `${-(i % 3) * 0.4}s` }} fill={COLORS[i % COLORS.length]}>
          <circle cx={b.x} cy={b.y + 3} r="9" opacity=".3" />
          <circle cx={b.x} cy={b.y + 3} r="3.8" />
        </g>
      ))}
    </g>
  )
}

export default function HeroBus() {
  return (
    <svg className="home-bus" viewBox="0 0 640 200" aria-hidden="true">
      <defs>
        <linearGradient id="hb-beam" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#FFD66B" stopOpacity="1" />
          <stop offset="1" stopColor="#FFD66B" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="hb-lamp" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFE6A8" stopOpacity=".65" />
          <stop offset="1" stopColor="#FFE6A8" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="hb-glow">
          <stop offset="0" stopColor="#FFD66B" stopOpacity=".9" />
          <stop offset="1" stopColor="#FFD66B" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* ліхтарі проїжджають позаду автобуса */}
      {[0, 1, 2, 3].map(i => (
        <g key={i} className="hb-lamp" style={{ animationDelay: `${-i * 1.5}s` }}>
          <path d="M0 8 L-70 180 H70 Z" fill="url(#hb-lamp)" />
          <path d="M-34 180V6H0" fill="none" stroke="#2F4A3B" strokeWidth="4" />
          <ellipse cy="180" rx="70" ry="9" fill="url(#hb-glow)" opacity=".5" />
          <circle cy="8" r="30" fill="url(#hb-glow)" />
          <circle cy="8" r="6" fill="#FFF3C4" />
        </g>
      ))}

      <path d="M0 180h640" stroke="#2F4A3B" strokeWidth="3" />
      <path className="hb-road" d="M0 192h640" stroke="#5CC47A" strokeWidth="3" strokeDasharray="36 28" opacity=".45" />

      <g className="hb-body">
        <path className="hb-beam" d="M556 128 L760 112 V180 L556 140 Z" fill="url(#hb-beam)" />
        <rect x="80" y="30" width="480" height="128" rx="24" fill="#2F9E4F" />
        <path d="M80 118h480v16a24 24 0 0 1-24 24H104a24 24 0 0 1-24-24z" fill="#1F6B3A" />
        {WINDOWS.map(x => (
          <rect key={x} x={x} y="48" width="52" height="46" rx="8" fill="#FFE9B0" />
        ))}
        <path d="M478 48h54a20 20 0 0 1 20 20v34h-74z" fill="#CDEBD8" />
        <rect x="80" y="106" width="480" height="7" fill="#EAF1EC" />
        <circle cx="553" cy="133" r="24" fill="url(#hb-glow)" />
        <rect x="546" y="126" width="14" height="14" rx="4" fill="#FFF3C4" />
        <rect x="80" y="126" width="9" height="14" rx="3" fill="#E5604D" />
        <Garland y={32} />
        <Garland y={104} />
      </g>

      {[170, 470].map(x => (
        <g key={x} transform={`translate(${x} 156)`}>
          <circle r="30" fill="#0E1512" />
          <g className="hb-wheel">
            <circle r="18" fill="#9FB0A6" />
            <path d="M-16 0H16M0-16V16" stroke="#0E1512" strokeWidth="3" />
          </g>
          <circle r="6" fill="#0E1512" />
        </g>
      ))}
    </svg>
  )
}