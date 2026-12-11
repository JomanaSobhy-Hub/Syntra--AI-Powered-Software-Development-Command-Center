const PATHS = {
  command: 'M4 5h16v14H4z M8 9l2.5 2.5L8 14 M13 14h4',
  flow: 'M5 6h4v4H5z M15 14h4v4h-4z M9 8h3a2 2 0 0 1 2 2v4',
  board: 'M4 5h5v14H4z M10.5 5h5v9h-5z M17 5h3v12h-3z',
  activity: 'M4 12h3l2-5 3 10 2.5-6 1.5 3h4',
  agents: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M3 19a5 5 0 0 1 10 0 M16.5 11a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z M14 19a4 4 0 0 1 7-2.5',
  gavel: 'M4 20h9 M13 4l7 7 M15 6l3-3 M9 10l5 5 M6 13l5 5 M8 11l5 5',
  check: 'M5 13l4 4L19 7',
  chart: 'M4 20V6 M4 20h16 M8 16v-4 M12 16V8 M16 16v-6',
  package: 'M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z M4 7.5l8 4.5 8-4.5 M12 12v9',
  play: 'M8 5l11 7-11 7z',
  reset: 'M4 10a8 8 0 1 1 2.5 8.5 M4 4v6h6',
  plus: 'M12 5v14 M5 12h14',
  arrow: 'M5 12h14 M13 6l6 6-6 6',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7v5l3.5 2',
  alert: 'M12 4l9 16H3L12 4z M12 10v4 M12 17h.01',
  download: 'M12 4v10 M8 11l4 4 4-4 M4 19h16',
  filter: 'M4 6h16 M7 12h10 M10 18h4',
  x: 'M6 6l12 12 M18 6L6 18',
  dot: 'M12 12h.01',
  lock: 'M6 11h12v9H6z M9 11V8a3 3 0 0 1 6 0v3',
  spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z',
  bolt: 'M13 3L5 14h6l-1 7 8-11h-6l1-7z',
  layers: 'M12 3l8 4-8 4-8-4 8-4z M4 12l8 4 8-4 M4 17l8 4 8-4',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21a8 8 0 0 1 16 0',
  logout: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3 M10 12H3 M6 8l-3 4 3 4',
  copy: 'M9 9h10v10H9z M5 15V5h10',
}

export default function Icon({ name, size = 18, className = '', strokeWidth = 1.6 }) {
  const d = PATHS[name] || PATHS.dot
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {d.split(' M').map((seg, i) => (
        <path key={i} d={i === 0 ? seg : `M${seg}`} />
      ))}
    </svg>
  )
}
