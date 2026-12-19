// Adapted for Indra from block/buzz-app efadeb8b3a2801eb5f9b9287d622a73d2b49ec4e
// src/shared/design-system/ui/{Tabs.tsx,useScrollEdges.ts}
// Copyright 2026 Block, Inc. Apache-2.0 (licenses/buzz-app.txt).
// Changed to persistent native links, hash routes and horizontal scrolling
// without React. Reselecting the active tab opens its root.
const embed = new URLSearchParams(location.search).has('embed')
if (embed) document.body.classList.add('embed')
function trackScrollEdges(scroller) {
  let frame = 0
  const update = () => {
    if (frame) {
      cancelAnimationFrame(frame)
      frame = 0
    }
    const scrolled = Math.abs(scroller.scrollLeft)
    const hidden = scroller.scrollWidth - scroller.clientWidth
    scroller.toggleAttribute('data-overflow-start', scrolled > 1)
    scroller.toggleAttribute('data-overflow-end', hidden - scrolled > 1)
  }
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update)
  }
  scroller.addEventListener('scroll', update, { passive: true })
  const content = new MutationObserver(schedule)
  content.observe(scroller, {
    childList: true,
    subtree: true,
    characterData: true,
  })
  const size =
    typeof ResizeObserver === 'undefined'
      ? undefined
      : new ResizeObserver(update)
  for (const box of [scroller, ...scroller.children]) size?.observe(box)
  update()
}

function createNavigation(list) {
  const items = embed
    ? [
        { value: 'discover', label: 'Studies' },
        { value: 'data', label: 'Datasets' },
      ]
    : [
        { value: 'discover', label: 'Studies' },
        { value: 'communities', label: 'Communities' },
        { value: 'data', label: 'Datasets' },
        { value: 'forks', label: 'My forks' },
        { value: 'profile', label: 'Interests' },
      ]
  const last = new Map()
  const tabs = items.map((item) => {
    const tab = document.createElement('a')
    tab.id = item.value
    tab.dataset.tabValue = item.value
    tab.textContent = item.label
    list.append(tab)
    return tab
  })
  trackScrollEdges(list)
  list.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const i = tabs.indexOf(event.target)
    const target = {
      Home: 0,
      End: tabs.length - 1,
      ArrowRight: (i + 1) % tabs.length,
      ArrowLeft: (i + tabs.length - 1) % tabs.length,
    }[event.key]
    if (i >= 0 && Number.isInteger(target)) {
      event.preventDefault()
      tabs[target].focus()
    }
  })
  return (value, route) => {
    last.set(value, route)
    items.forEach((item, i) => {
      const tab = tabs[i],
        selected = item.value === value
      tab.toggleAttribute('data-selected', selected)
      if (selected) tab.setAttribute('aria-current', 'page')
      else tab.removeAttribute('aria-current')
      const destination = selected
        ? item.value
        : last.get(item.value) || item.value
      tab.href = '#' + destination
      tab.title =
        selected && route !== value
          ? 'All ' + item.label.toLowerCase()
          : item.label
      if (item.value === 'forks')
        tab.textContent =
          'My forks' + (forks.length ? ' (' + forks.length + ')' : '')
      if (selected) {
        const bounds = tab.getBoundingClientRect(),
          viewport = list.getBoundingClientRect()
        if (bounds.left < viewport.left + 8)
          list.scrollLeft += bounds.left - viewport.left - 12
        else if (bounds.right > viewport.right - 8)
          list.scrollLeft += bounds.right - viewport.right + 12
      }
    })
  }
}
