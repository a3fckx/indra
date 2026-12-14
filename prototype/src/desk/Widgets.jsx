import React, { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Maximize2, X } from 'lucide-react'

export function Segments({
  label,
  options,
  value,
  choose,
  navigation = false,
}) {
  const Group = navigation ? 'nav' : 'div'
  return (
    <Group
      className="dk-segments"
      aria-label={label}
      role={navigation ? undefined : 'group'}
    >
      {Object.entries(options).map(([id, name]) => (
        <button
          key={id}
          type="button"
          aria-current={navigation && id === value ? 'page' : undefined}
          aria-pressed={navigation ? undefined : id === value}
          onClick={() => choose(id)}
        >
          {name}
        </button>
      ))}
    </Group>
  )
}

export function CloseButton({ className = '', ...props }) {
  return (
    <button
      type="button"
      className={'dk-icon dk-widget-action ' + className}
      title={props['aria-label']}
      {...props}
    >
      <X aria-hidden="true" />
    </button>
  )
}

// Persistent pickers use the native dialog ref. Transient panels unmount
// immediately on dismissal so a deferred close event cannot hide the next panel.
export function PanelDialog({
  dialog,
  title,
  label = title,
  closeLabel,
  className = '',
  onClose,
  children,
}) {
  const transient = !!onClose
  useLayoutEffect(() => {
    if (!transient) return
    dialog.current.showModal()
    dialog.current.querySelector('[data-first]')?.focus()
  }, [dialog, transient])
  return (
    <dialog
      ref={dialog}
      className={'dk-directory ' + className}
      aria-label={label}
      onCancel={onClose}
    >
      <div className="dk-line">
        <h2>{title}</h2>
        <CloseButton
          aria-label={closeLabel}
          onClick={onClose || (() => dialog.current.close())}
        />
      </div>
      {children}
    </dialog>
  )
}

export function ResultFrame({ title, label, children }) {
  const inline = useRef(null)
  const modal = useRef(null)
  const trigger = useRef(null)
  // Move one mounted view between surfaces so the chart cursor and table
  // survive expansion without rendering a second copy of the result.
  const [view] = useState(() => document.createElement('div'))
  useLayoutEffect(() => {
    inline.current.append(view)
    return () => view.remove()
  }, [view])

  function expand() {
    inline.current.style.height = inline.current.offsetHeight + 'px'
    modal.current.append(view)
    modal.current.returnValue = ''
    modal.current.showModal()
  }
  function restore() {
    inline.current.append(view)
    inline.current.style.height = ''
    if (modal.current.returnValue !== 'navigate')
      trigger.current.focus({ preventScroll: true })
  }
  return (
    <div
      className="dk-result-frame"
      onClickCapture={(e) => {
        if (modal.current.open && e.target.closest('.dk-link'))
          modal.current.close('navigate')
      }}
    >
      <div className="dk-widget-heading">
        <strong>{title}</strong>
        <button
          type="button"
          ref={trigger}
          aria-haspopup="dialog"
          className="dk-icon dk-widget-action"
          onClick={expand}
          aria-label={'Expand ' + label}
          title={'Expand ' + label}
        >
          <Maximize2 aria-hidden="true" />
        </button>
      </div>
      <div ref={inline} />
      <dialog
        className="dk-expanded"
        aria-label={title}
        ref={modal}
        onClose={restore}
        onClick={(e) => {
          if (e.target !== modal.current) return
          const r = modal.current.getBoundingClientRect()
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            modal.current.close()
        }}
      >
        <div className="dk-widget-heading">
          <strong>{title}</strong>
          <CloseButton
            aria-label={'Close ' + label}
            onClick={() => modal.current.close()}
          />
        </div>
      </dialog>
      {createPortal(children, view)}
    </div>
  )
}
