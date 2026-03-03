/* ═══════════════════════════════════════════════════════════════════
   App Core — Router, Navigation, Init
   ──────────────────────────────────────────────────────────────────
   All feature logic is in separate files:
     auth.js, dashboard.js, rooms.js, checkin.js, checkout.js,
     meals.js, extras.js, arrivals.js, revenue.js, history.js,
     settings.js
   ═══════════════════════════════════════════════════════════════════ */
'use strict'

/* ═══════════════════════════════════════════════════════════════════
   ROUTER
   ═══════════════════════════════════════════════════════════════════ */
const views = {}
function registerView(id, loader) { views[id] = loader }

function navigate(viewId) {
  // Role guard
  if (!isLoggedIn()) { showLoginScreen(); return }
  if (viewId === 'revenue' && !isOwner()) { toast(t('ownerOnly'), 'error'); return }

  // Switch visible section
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'))
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'))

  const view = document.getElementById('view-' + viewId)
  if (view) view.classList.add('active')
  const nav = document.querySelector(`.nav-item[data-view="${viewId}"]`)
  if (nav) nav.classList.add('active')

  // Update top-bar title in correct language
  const i18nKey = nav?.getAttribute('data-i18n-nav')
  document.getElementById('top-bar-title').textContent = i18nKey ? t(i18nKey) : viewId

  // Run view loader
  if (views[viewId]) views[viewId]()

  // Close mobile sidebar
  closeSidebar()
}


/* ── Sidebar (mobile) ───────────────────────────────────────────── */
function openSidebar() {
  document.querySelector('.sidebar').classList.add('open')
  document.querySelector('.sidebar-overlay').classList.add('open')
}
function closeSidebar() {
  document.querySelector('.sidebar').classList.remove('open')
  document.querySelector('.sidebar-overlay').classList.remove('open')
}


/* ═══════════════════════════════════════════════════════════════════
   INIT
   ═══════════════════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  // 1. Apply saved language immediately
  applyTranslations()

  // 2. Set date in topbar
  document.getElementById('top-bar-date').textContent =
    new Date().toLocaleDateString('en-US',
      { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

  // 3. Nav click handlers
  document.querySelectorAll('.nav-item').forEach(item =>
    item.addEventListener('click', () => navigate(item.dataset.view))
  )

  // 4. Mobile hamburger
  document.getElementById('hamburger').addEventListener('click', openSidebar)
  document.querySelector('.sidebar-overlay').addEventListener('click', closeSidebar)

  // 5. Check auth
  if (isLoggedIn()) {
    document.getElementById('login-screen').style.display = 'none'
    document.getElementById('app-layout').style.display = ''
    applyRoleVisibility()
    navigate('dashboard')
  } else {
    showLoginScreen()
  }

  // 6. Register service worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  }
})
