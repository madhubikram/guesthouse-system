/* ═══════════════════════════════════════════════════════════════════
   Shared Utilities
   ═══════════════════════════════════════════════════════════════════ */
'use strict'

/* ── Toast ──────────────────────────────────────────────────────── */
function toast(msg, type = 'info') {
  const icons = { success: '✅', error: '❌', info: 'ℹ️' }
  const el = document.createElement('div')
  el.className = `toast toast-${type}`
  el.innerHTML = `<span>${icons[type] || ''}</span><span>${msg}</span>`
  document.getElementById('toast-container').appendChild(el)
  setTimeout(() => el.remove(), 3500)
}

/* ── Date / number helpers ──────────────────────────────────────── */
function today() { return new Date().toISOString().slice(0, 10) }

function fmtDate(d) {
  if (!d) return '—'
  return new Date(d + 'T00:00:00').toLocaleDateString('en-US',
    { day: 'numeric', month: 'short', year: 'numeric' })
}

function fmtMoney(n) { return 'Rs. ' + Number(n || 0).toLocaleString('en-IN') }

function daysBetween(a, b) {
  return Math.max(1, Math.round((new Date(b) - new Date(a)) / 86400000))
}

/* ── Escape single quotes for inline onclick attributes ────────── */
function esc(s) { return (s || '').replace(/'/g, "\\'") }

/* ── Loading / empty state HTML ─────────────────────────────────── */
function loadingHTML() {
  return `<div class="loading"><div class="spinner"></div><p>${t('loading')}</p></div>`
}
function emptyHTML(icon, msg) {
  return `<div class="empty-state"><div class="empty-icon">${icon}</div><p>${msg}</p></div>`
}

/* ── Modal ──────────────────────────────────────────────────────── */
function openModal(id)  { document.getElementById(id).classList.add('open') }
function closeModal(id) { document.getElementById(id).classList.remove('open') }

/* ── Format datetime for display ──────────────────────────────── */
function fmtDateTime(dt) {
  if (!dt) return '—'
  const d = new Date(dt)
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }) +
    ' ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
}
