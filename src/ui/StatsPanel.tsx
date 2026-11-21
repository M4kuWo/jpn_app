import { matureDays, type Stats } from '../domain/stats'

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

// Intensity level 0-4 for a heatmap day, relative to the busiest day.
const level = (count: number, max: number) => (count === 0 ? 0 : Math.min(4, Math.ceil((count / max) * 4)))

const weekday = (day: string) =>
  new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' })

export const StatsPanel = ({ stats, title = 'Progress' }: { stats: Stats; title?: string }) => {
  const total = stats.cards.new + stats.cards.learning + stats.cards.mature
  const activeDays = stats.heatmap.filter((d) => d.count > 0).length
  const answers = stats.heatmap.reduce((n, d) => n + d.count, 0)
  const max = Math.max(1, ...stats.heatmap.map((d) => d.count))
  const forecastMax = Math.max(1, ...stats.forecast.map((d) => d.count))

  if (total === 0) {
    return (
      <section className="panel">
        <h3>{title}</h3>
        <p className="muted">Nothing to show yet: save words or add cards, then review them.</p>
      </section>
    )
  }

  return (
    <section className="panel stats">
      <h3>{title}</h3>

      <div className="stat-tiles">
        <div className="stat-tile">
          <span className="stat-number">{stats.cards.new}</span>
          <span className="stat-label">new</span>
        </div>
        <div className="stat-tile">
          <span className="stat-number">{stats.cards.learning}</span>
          <span className="stat-label">learning</span>
        </div>
        <div className="stat-tile">
          <span className="stat-number">{stats.cards.mature}</span>
          <span className="stat-label">mature</span>
        </div>
        <div className="stat-tile">
          <span className="stat-number">
            {stats.recall30 ? `${Math.round((stats.recall30.right / stats.recall30.total) * 100)}%` : '–'}
          </span>
          <span className="stat-label">recalled</span>
        </div>
      </div>
      <p className="muted small-print">
        Review cards: mature means the next review is {matureDays}+ days away. Recalled: answers not marked “Again” on
        cards you'd seen before, last 30 days{stats.recall30 ? ` (${stats.recall30.right} of ${stats.recall30.total})` : ''}.
      </p>

      <h4>Last 12 weeks</h4>
      <p className="muted small-print">
        {answers > 0 ? `${plural(answers, 'answer')} on ${plural(activeDays, 'day')}.` : 'No reviews yet.'}
      </p>
      <div className="heatmap" role="img" aria-label={`Reviews per day: ${plural(answers, 'answer')} on ${plural(activeDays, 'day')}`}>
        {stats.heatmap.map((d) => (
          <span key={d.day} className={`heat l${level(d.count, max)}`} title={`${d.day}: ${plural(d.count, 'review')}`} />
        ))}
      </div>

      <h4>Due in the next 7 days</h4>
      <div className="forecast">
        {stats.forecast.map((d, i) => (
          <div key={d.day} className="forecast-day">
            <span className="forecast-count">{d.count}</span>
            <span className="forecast-bar" style={{ height: `${(d.count / forecastMax) * 48}px` }} aria-hidden="true" />
            <span className="forecast-label">{i === 0 ? 'Today' : weekday(d.day)}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
