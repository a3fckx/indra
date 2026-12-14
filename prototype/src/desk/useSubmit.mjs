import { useRef, useState } from 'react'

// Lock only the current control group, including during the project refresh.
// A ref also covers a second event before React renders the disabled state.
export function useSubmit(act) {
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  async function submit(request, next) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    try {
      await act(request, next)
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  return [busy, submit]
}
