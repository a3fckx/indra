export function download(name, content, type = 'text/plain;charset=utf-8') {
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([content], { type }))
  link.download = name
  link.href = url
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
