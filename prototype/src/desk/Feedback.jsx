import React, { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Check, X } from 'lucide-react'
import { mutate } from '../client.mjs'

export function Feedback({ ctx, target, close, openReply }) {
  const modal = useRef(null)
  const [text, write] = useState('')
  const [busy, lock] = useState(false)
  const [error, fail] = useState('')
  const [saved, confirm] = useState(false)
  const { turnId, quote } = target
  const notes = ctx.data.productFeedback.filter(
    (n) => !turnId || n.turnId === turnId,
  )
  useEffect(() => {
    modal.current.showModal()
  }, [])
  async function submit(e) {
    e.preventDefault()
    if (!text.trim() || busy) return
    lock(true)
    fail('')
    try {
      await mutate(
        'shareFeedback',
        { turnId: 'ID', text: 'String!' },
        { turnId, text },
        'id',
      )
      await ctx.act(async () => {})
      write('')
      confirm(true)
      modal.current?.scrollTo(0, 0)
    } catch (err) {
      fail(err.message)
    } finally {
      lock(false)
    }
  }
  return (
    <dialog
      ref={modal}
      className="dk-directory dk-feedback"
      aria-label="Product feedback"
      onClose={close}
    >
      <div className="dk-line">
        <h2>{turnId ? 'Reply feedback' : 'Product feedback'}</h2>
        <button
          className="dk-icon"
          aria-label="Close feedback"
          onClick={() => modal.current.close()}
        >
          <X />
        </button>
      </div>
      {quote && (
        <blockquote>
          {quote.slice(0, 180)}
          {quote.length > 180 ? '…' : ''}
        </blockquote>
      )}
      <form onSubmit={submit}>
        <label htmlFor="product-note">What worked or needs fixing?</label>
        <textarea
          id="product-note"
          rows={3}
          maxLength={1200}
          required
          value={text}
          onChange={(e) => {
            write(e.target.value)
            confirm(false)
          }}
          placeholder={
            turnId
              ? 'What should Indra have answered?'
              : 'What did you try, and what happened?'
          }
        />
        <p>
          Everyone in this project can see your feedback and sign-in name (
          {ctx.data.scope?.user}). The host and their AI assistant can review
          them to improve Indra.
        </p>
        <div className="dk-line">
          <button className="dk-new" disabled={busy || !text.trim()}>
            {busy ? 'Sharing…' : 'Share feedback'}
          </button>
          {saved && (
            <span role="status">
              <Check /> Shared
            </span>
          )}
        </div>
        {error && (
          <p className="dk-error" role="alert">
            {error}
          </p>
        )}
      </form>
      {notes.length > 0 && (
        <h3>{turnId ? 'On this reply' : 'Project feedback'}</h3>
      )}
      {notes.map((n) => (
        <section key={n.id} data-id={n.id}>
          <strong>{n.author}</strong>
          <small>{new Date(n.at).toLocaleString()}</small>
          <div>{n.text}</div>
          {n.turnId && (
            <button className="dk-link" onClick={() => openReply(n)}>
              Open reply <ArrowUpRight />
            </button>
          )}
        </section>
      ))}
    </dialog>
  )
}
