import React, { useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import '../../../design/tokens.css'
import '../../../design/components.css'
import '../style.css'
import { Desk } from './Desk.jsx'
import { allRuns } from '../client.mjs'
import data from 'virtual:indra-pilot'

function Preview() {
  const [dark, setDark] = useState(() => localStorage.indraTheme === 'night')
  const [page, setPage] = useState(location.hash.slice(1) || 'desk/chat')
  useEffect(() => {
    const change = () => setPage(location.hash.slice(1) || 'desk/chat')
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'night' : 'paper'
    localStorage.indraTheme = document.documentElement.dataset.theme
  }, [dark])
  const ctx = {
    preview: true,
    data,
    page,
    runs: data.threads.flatMap(allRuns),
    navigate: (to) => {
      location.hash = to
    },
  }
  return <Desk ctx={ctx} dark={dark} toggleTheme={() => setDark(!dark)} />
}
if (!location.hash) location.replace('./discover.html')
else createRoot(document.getElementById('root')).render(<Preview />)
