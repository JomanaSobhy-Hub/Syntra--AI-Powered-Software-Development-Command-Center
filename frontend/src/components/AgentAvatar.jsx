import { agentTheme } from './theme.js'

export default function AgentAvatar({ id, name, size = 34, active = false, title }) {
  const theme = agentTheme(id)
  return (
    <div
      title={title || name}
      className="relative flex shrink-0 items-center justify-center rounded-lg font-mono font-semibold"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.34,
        color: theme.color,
        backgroundColor: `${theme.color}1a`,
        border: `1px solid ${theme.color}3d`,
        boxShadow: active ? `0 0 0 1px ${theme.color}55, 0 0 18px -4px ${theme.color}80` : 'none',
      }}
    >
      {theme.initials}
      {active ? (
        <span
          className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-ink-900"
          style={{ backgroundColor: theme.color }}
        />
      ) : null}
    </div>
  )
}
