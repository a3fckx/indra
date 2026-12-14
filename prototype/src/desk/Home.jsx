import React, { useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  ChevronDown,
  Layers,
  MessageCircle,
  NotebookPen,
  X,
} from 'lucide-react'
import { Signal } from './Inbox.jsx'
import './home.css'

// Store only a turn ID in this browser. Dismissing a prompt changes
// neither the shared answer nor the research record.
export function NextQuestion({ card, draft, dismiss }) {
  return (
    <div
      role="group"
      className="dk-nudge"
      aria-label="Next question"
      data-id={card.turn}
    >
      <div className="dk-line">
        <small>Next question</small>
        <button
          type="button"
          className="dk-icon"
          aria-label="Dismiss next question"
          onClick={dismiss}
        >
          <X />
        </button>
      </div>
      <button
        type="button"
        className="dk-stack-question"
        title="Edit before sending"
        onClick={() => draft(card)}
      >
        {card.question}
        <ArrowUpRight aria-hidden="true" />
      </button>
    </div>
  )
}

// Card content comes from the project snapshot. Only local, typed references
// are interactive. Suggestions enter the original chat as editable drafts.
export function HomeStack({ cards, selectThread, navigate, draft, tasks }) {
  const [expanded, expand] = useState(false)
  const [limit, show] = useState(6)
  const root = useRef(null)
  const toggle = useRef(null)
  const list = useRef(null)
  useLayoutEffect(() => {
    if (expanded) {
      list.current.scrollTop = 0
      root.current.scrollIntoView({ block: 'nearest' })
    }
  }, [expanded])
  function close() {
    expand(false)
    show(6)
    toggle.current?.focus({ preventScroll: true })
  }
  return (
    <section
      ref={root}
      className="dk-stack"
      aria-label="Continue research"
      data-expanded={expanded}
      onKeyDown={(e) => {
        if (expanded && e.key === 'Escape') {
          e.stopPropagation()
          close()
        }
      }}
    >
      <button
        type="button"
        className="dk-stack-toggle"
        ref={toggle}
        aria-expanded={expanded}
        aria-controls="dk-queue"
        onClick={() => (expanded ? close() : expand(true))}
      >
        <Layers aria-hidden="true" /> Continue research
        <span>{cards.length}</span>
        {expanded ? (
          <X aria-hidden="true" />
        ) : (
          <ChevronDown aria-hidden="true" />
        )}
      </button>
      <div
        id="dk-queue"
        ref={list}
        role="region"
        aria-label="Research cards"
        tabIndex={expanded ? 0 : undefined}
      >
        {cards.slice(0, expanded ? limit : 1).map((card) => (
          <article key={card.turn} data-id={card.turn}>
            <button
              type="button"
              className="dk-stack-entry"
              onClick={() => {
                close()
                selectThread(card.thread + '/' + card.turn)
              }}
            >
              <strong>
                {card.decision && <Signal urgent label="Decision" />}{' '}
                {card.title}
              </strong>
              <ArrowUpRight aria-hidden="true" />
              <span>{card.detail}</span>
            </button>
            {card.question && (
              <button
                type="button"
                className="dk-stack-question"
                title="Draft in original chat"
                onClick={() => {
                  close()
                  draft(card)
                }}
              >
                <MessageCircle aria-hidden="true" />
                {card.question}
              </button>
            )}
            {expanded && (
              <>
                <div className="dk-stack-links">
                  <time dateTime={card.at}>
                    {new Date(card.at).toLocaleDateString(undefined, {
                      day: 'numeric',
                      month: 'short',
                    })}
                  </time>
                  {(card.decision || card.task) && (
                    <button type="button" className="dk-link" onClick={tasks}>
                      {card.decision ? 'Review' : 'Follow-up'}
                    </button>
                  )}
                  {card.links.map((link) => (
                    <button
                      type="button"
                      className="dk-link"
                      key={link.kind + link.id}
                      onClick={() =>
                        link.kind === 'chat'
                          ? selectThread(link.id)
                          : navigate('desk/notebook/' + link.id)
                      }
                    >
                      {link.kind === 'chat' ? (
                        <MessageCircle aria-hidden="true" />
                      ) : (
                        <NotebookPen aria-hidden="true" />
                      )}
                      {link.id}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="dk-link"
                    onClick={() => {
                      close()
                      selectThread(card.thread)
                    }}
                  >
                    Open chat <ArrowUpRight aria-hidden="true" />
                  </button>
                </div>
              </>
            )}
          </article>
        ))}
        {expanded && cards.length > limit && (
          <button
            type="button"
            className="dk-link"
            onClick={() => show((n) => n + 6)}
          >
            Show more <ChevronDown />
          </button>
        )}
      </div>
    </section>
  )
}
