import { CircleAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { BoardColumn } from '../api/types'

interface ColumnProps {
  column: BoardColumn
}

export default function Column({ column }: ColumnProps) {
  const count = column.cards.length
  const isFull = count >= column.wipLimit
  const headingId = `column-${column.id}-heading`

  return (
    <section
      aria-labelledby={headingId}
      className="w-[min(20rem,calc(100vw-3rem))] shrink-0 snap-start rounded-xl border border-border bg-muted p-3 lg:w-auto lg:flex-1"
    >
      <header>
        <div className="flex items-baseline justify-between gap-2">
          <h3 id={headingId} className="min-w-0 truncate text-sm font-semibold text-foreground">
            {column.name}
          </h3>
          <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
            {count}/{column.wipLimit}
          </span>
        </div>

        <div className="mt-2 flex h-6 items-center gap-2">
          <div aria-hidden="true" className="flex flex-1 gap-0.5">
            {Array.from({ length: column.wipLimit }, (_, index) => (
              <span
                key={index}
                data-filled={index < count}
                className={cn(
                  'h-1.5 flex-1 rounded-full',
                  index < count ? (isFull ? 'bg-full' : 'bg-primary') : 'bg-border',
                )}
              />
            ))}
          </div>

          {isFull ? (
            <p className="inline-flex shrink-0 items-center gap-1 rounded-md bg-full-surface px-2 py-0.5 text-xs font-medium text-full-foreground">
              <CircleAlert role="img" aria-label="Column is full" className="size-3.5 text-full" />
              Full
            </p>
          ) : null}
        </div>
      </header>

      {column.cards.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No cards yet.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {column.cards.map((card) => (
            <li
              key={card.id}
              className="rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground shadow-card"
            >
              {card.title}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
