import { useId } from 'react'

/** The O of the name wearing a chef hat. `compact` shows only the O, for narrow places. */
export default function Logo({ compact = false }: { compact?: boolean }) {
  const mask = useId()
  return <span className={`logo${compact ? ' compact' : ''}`} role="img" aria-label="Ordearly">
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
        <rect width="64" height="64" fill="#fff"/>
        <circle cx="32" cy="44.5" r="20.6"/>
        <circle cx="32" cy="44.5" r="26" fill="none" stroke="#000" strokeWidth="1.8"/>
      </mask>
      <g className="hat" mask={`url(#${mask})`} transform="rotate(13 32 44.5)">
        <circle cx="20.5" cy="13" r="8.5"/><circle cx="32" cy="10.5" r="9.5"/><circle cx="43.5" cy="13" r="8.5"/>
        <path d="M18 12h28l-1.5 20h-25z"/>
      </g>
      <circle className="ring" cx="32" cy="44.5" r="13.75"/>
    </svg>
    {!compact && <span aria-hidden="true">rdearly</span>}
  </span>
}
