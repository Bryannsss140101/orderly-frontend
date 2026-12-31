/** Brand mark: a kitchen ticket whose plate doubles as the initial O. Colors come from --mark and --mark-cut. */
export default function Logo({ stacked = false }: { stacked?: boolean }) {
  return <span className={`logo${stacked ? ' stacked' : ''}`}>
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <path className="mark" d="M8 12a8 8 0 0 1 8-8h32a8 8 0 0 1 8 8v48l-8-6-8 6-8-6-8 6-8-6-8 6z"/>
      <circle className="mark-cut" cx="32" cy="29" r="14"/>
    </svg>
    Ordearly
  </span>
}
