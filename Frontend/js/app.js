/* ═══════════════════════════════════════════════════════════════════
   Guest House Management — Main App Logic
   ═══════════════════════════════════════════════════════════════════ */

'use strict'

/* ── Toast ──────────────────────────────────────────────────────── */
function toast(msg, type = 'info') {
  const icons = { success: '✅', error: '❌', info: 'ℹ️' }
  const el = document.createElement('div')
  el.className = `toast toast-${type}`
  el.innerHTML = `<span>${icons[type]}</span><span>${msg}</span>`
  document.getElementById('toast-container').appendChild(el)
  setTimeout(() => el.remove(), 3500)
}

/* ── Date helpers ───────────────────────────────────────────────── */
function today() { return new Date().toISOString().slice(0, 10) }
function fmtDate(d) {
  if (!d) return '—'
  return new Date(d + 'T00:00:00').toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
}
function fmtMoney(n) { return 'Rs. ' + Number(n || 0).toLocaleString('en-IN') }
function daysBetween(a, b) {
  const diff = new Date(b) - new Date(a)
  return Math.max(1, Math.round(diff / 86400000))
}

/* ── Loading helpers ────────────────────────────────────────────── */
function loadingHTML() {
  return `<div class="loading"><div class="spinner"></div><p>Loading…</p></div>`
}
function emptyHTML(icon, msg) {
  return `<div class="empty-state"><div class="empty-icon">${icon}</div><p>${msg}</p></div>`
}

/* ── Router ─────────────────────────────────────────────────────── */
const views = {}
function registerView(id, loader) { views[id] = loader }

function navigate(viewId) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'))
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'))
  const view = document.getElementById('view-' + viewId)
  if (view) view.classList.add('active')
  const nav = document.querySelector(`.nav-item[data-view="${viewId}"]`)
  if (nav) nav.classList.add('active')
  document.getElementById('top-bar-title').textContent = nav?.dataset.label || 'Dashboard'
  if (views[viewId]) views[viewId]()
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

/* ── Modal helpers ──────────────────────────────────────────────── */
function openModal(id) { document.getElementById(id).classList.add('open') }
function closeModal(id) { document.getElementById(id).classList.remove('open') }

/* ═══════════════════════════════════════════════════════════════════
   VIEW: DASHBOARD
   ═══════════════════════════════════════════════════════════════════ */
registerView('dashboard', async () => {
  document.getElementById('dashboard-stats').innerHTML = loadingHTML()
  try {
    const d = await API.dashboard()
    document.getElementById('dashboard-stats').innerHTML = `
      <div class="stat-card">
        <div class="stat-icon blue">🏨</div>
        <div class="stat-info">
          <div class="stat-value">${d.current_guests}</div>
          <div class="stat-label">Guests Staying</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon green">✅</div>
        <div class="stat-info">
          <div class="stat-value">${d.occupied_rooms}/${d.total_rooms}</div>
          <div class="stat-label">Rooms Occupied</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon red">🚪</div>
        <div class="stat-info">
          <div class="stat-value">${d.checkouts_today}</div>
          <div class="stat-label">Checkouts Today</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon amber">💰</div>
        <div class="stat-info">
          <div class="stat-value">${fmtMoney(d.today_revenue)}</div>
          <div class="stat-label">Today's Revenue</div>
        </div>
      </div>
    `

    // Quick actions row
    document.getElementById('dash-quick').innerHTML = `
      <button class="btn btn-primary btn-lg" onclick="navigate('checkin')">➕ Check In Guest</button>
      <button class="btn btn-warning btn-lg" onclick="navigate('checkout')">🚪 Check Out Guest</button>
      <button class="btn btn-outline btn-lg" onclick="navigate('rooms')">🏠 View Rooms</button>
      <button class="btn btn-ghost btn-lg" onclick="navigate('arrivals')">📅 Arrivals</button>
    `

    // Recent guests
    loadDashboardGuests()
  } catch (e) { toast(e.message, 'error') }
})

async function loadDashboardGuests() {
  try {
    const guests = await API.getGuests()
    const el = document.getElementById('dash-guests')
    if (!guests.length) { el.innerHTML = emptyHTML('🛏️', 'No guests currently staying'); return }
    el.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead><tr>
            <th>Guest</th><th>Room</th><th>Check-In</th><th>Expected Out</th><th>Action</th>
          </tr></thead>
          <tbody>
            ${guests.map(g => `
              <tr>
                <td><div class="td-name">${g.name}</div><div class="td-sub">${g.contact || '—'}</div></td>
                <td><strong>${g.room_number}</strong></td>
                <td>${fmtDate(g.check_in_date)}</td>
                <td>${fmtDate(g.expected_checkout)}</td>
                <td>
                  <button class="btn btn-sm btn-warning" onclick="startCheckout(${g.id}, '${g.name}', '${g.check_in_date}', ${g.price_per_night})">Checkout</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `
  } catch(e) { /* silently fail */ }
}


/* ═══════════════════════════════════════════════════════════════════
   VIEW: ROOMS
   ═══════════════════════════════════════════════════════════════════ */
registerView('rooms', async () => {
  const el = document.getElementById('rooms-grid')
  el.innerHTML = loadingHTML()
  try {
    const rooms = await API.getRooms()
    const vacant  = rooms.filter(r => r.status === 'vacant').length
    const occupied = rooms.filter(r => r.status === 'occupied').length
    document.getElementById('rooms-summary').innerHTML = `
      <span class="badge badge-success">🟢 ${vacant} Vacant</span>
      <span class="badge badge-danger">🔴 ${occupied} Occupied</span>
    `
    el.innerHTML = rooms.map(r => `
      <div class="room-card ${r.status}" onclick="showRoomDetail(${r.id})">
        <div class="room-status-dot ${r.status}"></div>
        <div class="room-number">${r.room_number}</div>
        <div class="room-type">${r.room_type}</div>
        <div class="room-price">${fmtMoney(r.price_per_night)}/night</div>
        ${r.status === 'occupied' && r.guest
          ? `<div class="room-guest">👤 ${r.guest.name}</div>`
          : `<div class="room-guest" style="color:var(--success)">Available</div>`}
      </div>
    `).join('')
  } catch(e) { toast(e.message, 'error') }
})

async function showRoomDetail(roomId) {
  try {
    const r = await API.getRooms()
    const room = r.find(x => x.id === roomId)
    if (!room) return
    const body = document.getElementById('room-detail-body')
    if (room.status === 'occupied' && room.guest) {
      const g = room.guest
      body.innerHTML = `
        <p><strong>Room:</strong> ${room.room_number} (${room.room_type})</p>
        <p style="margin-top:0.5rem"><strong>Status:</strong> <span class="badge badge-danger">Occupied</span></p>
        <div class="divider"></div>
        <p><strong>Guest:</strong> ${g.name}</p>
        <p><strong>Contact:</strong> ${g.contact || '—'}</p>
        <p><strong>Check-In:</strong> ${fmtDate(g.check_in_date)}</p>
        <p><strong>Expected Out:</strong> ${fmtDate(g.expected_checkout)}</p>
        <div style="margin-top:1rem;display:flex;gap:0.75rem">
          <button class="btn btn-warning btn-full" onclick="closeModal('room-detail-modal');startCheckout(${g.id},'${g.name}','${g.check_in_date}',${room.price_per_night})">🚪 Checkout</button>
          <button class="btn btn-outline btn-full" onclick="closeModal('room-detail-modal');navigate('meals')">🍽️ Log Meal</button>
        </div>
      `
    } else {
      body.innerHTML = `
        <p><strong>Room:</strong> ${room.room_number} (${room.room_type})</p>
        <p><strong>Rate:</strong> ${fmtMoney(room.price_per_night)}/night</p>
        <p style="margin-top:0.5rem"><strong>Status:</strong> <span class="badge badge-success">Vacant</span></p>
        <div style="margin-top:1rem">
          <button class="btn btn-primary btn-full" onclick="closeModal('room-detail-modal');navigate('checkin')">➕ Check In Guest Here</button>
        </div>
      `
    }
    openModal('room-detail-modal')
  } catch(e) { toast(e.message, 'error') }
}


/* ═══════════════════════════════════════════════════════════════════
   VIEW: CHECK-IN
   ═══════════════════════════════════════════════════════════════════ */
registerView('checkin', async () => {
  // Populate room dropdown with vacant rooms only
  try {
    const rooms = await API.getRooms()
    const vacant = rooms.filter(r => r.status === 'vacant')
    const sel = document.getElementById('ci-room')
    sel.innerHTML = '<option value="">-- Select an available room --</option>' +
      vacant.map(r => `<option value="${r.id}">${r.room_number} — ${r.room_type} (${fmtMoney(r.price_per_night)}/night)</option>`).join('')
  } catch(e) {}
  // Set default dates
  document.getElementById('ci-checkin-date').value = today()
  const nextWeek = new Date(); nextWeek.setDate(nextWeek.getDate() + 1)
  document.getElementById('ci-checkout-date').value = nextWeek.toISOString().slice(0, 10)
})

async function submitCheckIn(e) {
  e.preventDefault()
  const btn = e.submitter
  btn.disabled = true; btn.textContent = 'Checking in…'
  const data = {
    name:              document.getElementById('ci-name').value.trim(),
    contact:           document.getElementById('ci-contact').value.trim(),
    room_id:           parseInt(document.getElementById('ci-room').value),
    check_in_date:     document.getElementById('ci-checkin-date').value,
    expected_checkout: document.getElementById('ci-checkout-date').value,
  }
  try {
    await API.checkIn(data)
    toast(`${data.name} checked in successfully! 🎉`, 'success')
    e.target.reset()
    navigate('checkin') // Refresh
  } catch(err) {
    toast(err.message, 'error')
  } finally {
    btn.disabled = false; btn.textContent = '✅ Check In Guest'
  }
}


/* ═══════════════════════════════════════════════════════════════════
   VIEW: CHECK-OUT
   ═══════════════════════════════════════════════════════════════════ */
registerView('checkout', async () => {
  loadGuestList()
})

async function loadGuestList() {
  const el = document.getElementById('checkout-guest-list')
  el.innerHTML = loadingHTML()
  try {
    const guests = await API.getGuests()
    if (!guests.length) { el.innerHTML = emptyHTML('🛏️', 'No guests currently staying'); return }
    el.innerHTML = guests.map(g => `
      <div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap;margin-bottom:0.75rem">
        <div>
          <div style="font-weight:700;font-size:1rem">${g.name}</div>
          <div style="font-size:0.82rem;color:var(--text-muted)">${g.contact || ''} • Room ${g.room_number || ''}</div>
          <div style="font-size:0.82rem;color:var(--text-muted)">In: ${fmtDate(g.check_in_date)} → Expected: ${fmtDate(g.expected_checkout)}</div>
        </div>
        <button class="btn btn-warning" onclick="startCheckout(${g.id}, '${g.name}', '${g.check_in_date}', ${g.price_per_night})">
          🚪 Checkout
        </button>
      </div>
    `).join('')
  } catch(e) { toast(e.message, 'error') }
}

async function startCheckout(guestId, guestName, checkInDate, pricePerNight) {
  // Fill the checkout modal
  document.getElementById('co-guest-id').value = guestId
  document.getElementById('co-guest-name').textContent = guestName
  document.getElementById('co-checkout-date').value = today()
  updateBillPreview(checkInDate, today(), pricePerNight, guestId)
  openModal('checkout-modal')

  // Listen for date change
  document.getElementById('co-checkout-date').onchange = async (e) => {
    const meals = await API.getGuestMeals(guestId)
    const mealTotal = meals.reduce((s, m) => s + m.price, 0)
    updateBillPreview(checkInDate, e.target.value, pricePerNight, guestId, mealTotal)
  }
}

async function updateBillPreview(checkIn, checkOut, pricePerNight, guestId, mealTotal = null) {
  const nights = daysBetween(checkIn, checkOut)
  const roomTotal = nights * pricePerNight
  if (mealTotal === null) {
    try {
      const meals = await API.getGuestMeals(guestId)
      mealTotal = meals.reduce((s, m) => s + m.price, 0)
    } catch { mealTotal = 0 }
  }
  document.getElementById('bill-preview').innerHTML = `
    <div class="bill-row"><span>Room (${nights} night${nights > 1 ? 's' : ''} × ${fmtMoney(pricePerNight)})</span><span>${fmtMoney(roomTotal)}</span></div>
    <div class="bill-row"><span>Meals Total</span><span>${fmtMoney(mealTotal)}</span></div>
    <div class="bill-row total"><span>TOTAL BILL</span><span>${fmtMoney(roomTotal + mealTotal)}</span></div>
  `
}

async function confirmCheckout() {
  const guestId = document.getElementById('co-guest-id').value
  const checkoutDate = document.getElementById('co-checkout-date').value
  const btn = document.getElementById('co-confirm-btn')
  btn.disabled = true; btn.textContent = 'Processing…'
  try {
    const result = await API.checkOut(guestId, { actual_checkout: checkoutDate })
    closeModal('checkout-modal')
    toast(`Checkout complete! Total: ${fmtMoney(result.total_bill)} 💰`, 'success')
    loadGuestList()
  } catch(e) {
    toast(e.message, 'error')
  } finally {
    btn.disabled = false; btn.textContent = '✅ Confirm Checkout'
  }
}


/* ═══════════════════════════════════════════════════════════════════
   VIEW: MEALS
   ═══════════════════════════════════════════════════════════════════ */
const MEAL_PRICES = { veg_dalbhat: 150, chicken_dalbhat: 250, egg_dalbhat: 200 }
const MEAL_LABELS = { veg_dalbhat: '🥦 Veg Dal Bhat', chicken_dalbhat: '🍗 Chicken Dal Bhat', egg_dalbhat: '🥚 Egg Dal Bhat' }

registerView('meals', async () => {
  await loadMealsGuestDropdown()
})

async function loadMealsGuestDropdown() {
  try {
    const guests = await API.getGuests()
    const sel = document.getElementById('meal-guest-sel')
    sel.innerHTML = '<option value="">-- Select Guest --</option>' +
      guests.map(g => `<option value="${g.id}" data-name="${g.name}">Room ${g.room_number} — ${g.name}</option>`).join('')
    document.getElementById('meal-guest-meals').innerHTML = emptyHTML('🍽️', 'Select a guest to view their meals')
  } catch(e) {}
  document.getElementById('meal-date').value = today()
}

async function onMealGuestChange() {
  const guestId = document.getElementById('meal-guest-sel').value
  if (!guestId) { document.getElementById('meal-guest-meals').innerHTML = ''; return }
  await loadGuestMeals(guestId)
}

async function loadGuestMeals(guestId) {
  const el = document.getElementById('meal-guest-meals')
  el.innerHTML = loadingHTML()
  try {
    const meals = await API.getGuestMeals(guestId)
    const total = meals.reduce((s, m) => s + m.price, 0)
    if (!meals.length) { el.innerHTML = emptyHTML('🍽️', 'No meals logged yet'); return }
    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.75rem">
        <strong>Meal History</strong>
        <span class="badge badge-primary">Total: ${fmtMoney(total)}</span>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Date</th><th>Time</th><th>Meal</th><th>Price</th><th></th></tr></thead>
          <tbody>
            ${meals.map(m => `
              <tr>
                <td>${fmtDate(m.meal_date)}</td>
                <td style="text-transform:capitalize">${m.meal_time}</td>
                <td>${MEAL_LABELS[m.meal_type] || m.meal_type}</td>
                <td>${fmtMoney(m.price)}</td>
                <td><button class="btn btn-sm btn-danger" onclick="deleteMealRow(${m.id}, ${guestId})">✕</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `
  } catch(e) { el.innerHTML = emptyHTML('⚠️', 'Could not load meals') }
}

function onMealTypeChange() {
  const type = document.getElementById('meal-type').value
  document.getElementById('meal-price').value = MEAL_PRICES[type] || ''
}

async function submitMeal(e) {
  e.preventDefault()
  const guestId = document.getElementById('meal-guest-sel').value
  if (!guestId) { toast('Please select a guest', 'error'); return }
  const btn = e.submitter; btn.disabled = true
  try {
    await API.logMeal({
      guest_id:  parseInt(guestId),
      meal_type: document.getElementById('meal-type').value,
      meal_time: document.getElementById('meal-time').value,
      meal_date: document.getElementById('meal-date').value,
      price:     parseFloat(document.getElementById('meal-price').value),
    })
    toast('Meal logged! 🍽️', 'success')
    await loadGuestMeals(guestId)
  } catch(e) { toast(e.message, 'error') }
  finally { btn.disabled = false }
}

async function deleteMealRow(mealId, guestId) {
  if (!confirm('Delete this meal entry?')) return
  try {
    await API.deleteMeal(mealId)
    toast('Meal removed', 'info')
    await loadGuestMeals(guestId)
  } catch(e) { toast(e.message, 'error') }
}


/* ═══════════════════════════════════════════════════════════════════
   VIEW: ARRIVALS
   ═══════════════════════════════════════════════════════════════════ */
registerView('arrivals', async () => {
  await loadArrivals()
  // Populate room dropdown
  try {
    const rooms = await API.getRooms()
    const sel = document.getElementById('arr-room')
    sel.innerHTML = '<option value="">-- No room assigned yet --</option>' +
      rooms.filter(r => r.status === 'vacant').map(r =>
        `<option value="${r.id}">${r.room_number} (${r.room_type})</option>`).join('')
  } catch {}
  document.getElementById('arr-date').value = today() + 'T14:00'
})

async function loadArrivals() {
  const el = document.getElementById('arrivals-list')
  el.innerHTML = loadingHTML()
  try {
    const arrivals = await API.getArrivals()
    if (!arrivals.length) { el.innerHTML = emptyHTML('📅', 'No scheduled arrivals'); return }
    el.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead><tr><th>Guest</th><th>Contact</th><th>Room</th><th>Expected Arrival</th><th>Notes</th><th></th></tr></thead>
          <tbody>
            ${arrivals.map(a => `
              <tr>
                <td class="td-name">${a.guest_name}</td>
                <td>${a.contact || '—'}</td>
                <td>${a.room_number || '—'}</td>
                <td>${a.expected_arrival ? new Date(a.expected_arrival).toLocaleString('en-US', {day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}) : '—'}</td>
                <td style="color:var(--text-muted);font-size:0.85rem">${a.notes || '—'}</td>
                <td><button class="btn btn-sm btn-danger" onclick="deleteArrivalRow(${a.id})">✕</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `
  } catch(e) { toast(e.message, 'error') }
}

async function submitArrival(e) {
  e.preventDefault()
  const btn = e.submitter; btn.disabled = true
  try {
    await API.addArrival({
      guest_name:       document.getElementById('arr-name').value.trim(),
      contact:          document.getElementById('arr-contact').value.trim(),
      room_id:          document.getElementById('arr-room').value || null,
      expected_arrival: document.getElementById('arr-date').value,
      notes:            document.getElementById('arr-notes').value.trim(),
    })
    toast('Arrival scheduled! 📅', 'success')
    e.target.reset()
    await loadArrivals()
  } catch(e) { toast(e.message, 'error') }
  finally { btn.disabled = false }
}

async function deleteArrivalRow(id) {
  if (!confirm('Remove this scheduled arrival?')) return
  try {
    await API.deleteArrival(id)
    toast('Arrival removed', 'info')
    await loadArrivals()
  } catch(e) { toast(e.message, 'error') }
}


/* ═══════════════════════════════════════════════════════════════════
   VIEW: REVENUE
   ═══════════════════════════════════════════════════════════════════ */
registerView('revenue', async () => {
  await loadRevenue('day')
  await loadRevenueChart()
})

async function loadRevenue(period) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.period === period))
  const el = document.getElementById('revenue-summary')
  el.innerHTML = loadingHTML()
  try {
    const r = await API.getRevenue(period)
    el.innerHTML = `
      <div style="text-align:center;margin-bottom:1.5rem">
        <div style="font-size:0.875rem;color:var(--text-muted);font-weight:600;text-transform:uppercase;letter-spacing:.05em">${r.label}</div>
        <div style="font-size:3rem;font-weight:800;color:var(--primary);margin:0.25rem 0">${fmtMoney(r.total)}</div>
        <div style="font-size:0.875rem;color:var(--text-muted)">Total Revenue</div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem">
        <div class="card" style="text-align:center">
          <div style="font-size:1.5rem">🏨</div>
          <div style="font-size:1.5rem;font-weight:800;color:var(--primary)">${fmtMoney(r.room_revenue)}</div>
          <div style="font-size:0.8rem;color:var(--text-muted)">Room Revenue</div>
        </div>
        <div class="card" style="text-align:center">
          <div style="font-size:1.5rem">🍽️</div>
          <div style="font-size:1.5rem;font-weight:800;color:var(--success)">${fmtMoney(r.meal_revenue)}</div>
          <div style="font-size:0.8rem;color:var(--text-muted)">Meal Revenue</div>
        </div>
      </div>
    `
  } catch(e) { toast(e.message, 'error') }
}

async function loadRevenueChart() {
  const el = document.getElementById('revenue-chart')
  try {
    const data = await API.getRevenueChart()
    const max = Math.max(...data.map(d => d.total), 1)
    el.innerHTML = data.map(d => {
      const h = Math.round((d.total / max) * 100)
      const label = new Date(d.date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short' })
      return `
        <div class="rev-bar-wrap">
          <div class="rev-bar-val">${d.total > 0 ? fmtMoney(d.total).replace('Rs. ','') : ''}</div>
          <div class="rev-bar" style="height:${h}%"></div>
          <div class="rev-bar-label">${label}</div>
        </div>
      `
    }).join('')
  } catch {}
}


/* ═══════════════════════════════════════════════════════════════════
   VIEW: HISTORY
   ═══════════════════════════════════════════════════════════════════ */
registerView('history', async () => {
  const el = document.getElementById('history-list')
  el.innerHTML = loadingHTML()
  try {
    const guests = await API.getHistory()
    if (!guests.length) { el.innerHTML = emptyHTML('📜', 'No checkout history yet'); return }
    el.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead><tr><th>Guest</th><th>Room</th><th>Check-In</th><th>Check-Out</th><th>Nights</th></tr></thead>
          <tbody>
            ${guests.map(g => {
              const nights = g.actual_checkout ? daysBetween(g.check_in_date, g.actual_checkout) : '—'
              return `
                <tr>
                  <td><div class="td-name">${g.name}</div><div class="td-sub">${g.contact || '—'}</div></td>
                  <td>${g.room_number || '—'}</td>
                  <td>${fmtDate(g.check_in_date)}</td>
                  <td>${fmtDate(g.actual_checkout)}</td>
                  <td>${nights}</td>
                </tr>
              `
            }).join('')}
          </tbody>
        </table>
      </div>
    `
  } catch(e) { toast(e.message, 'error') }
})


/* ═══════════════════════════════════════════════════════════════════
   INIT
   ═══════════════════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  // Update date in topbar
  const now = new Date()
  document.getElementById('top-bar-date').textContent =
    now.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

  // Nav clicks
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => navigate(item.dataset.view))
  })

  // Hamburger
  document.getElementById('hamburger').addEventListener('click', openSidebar)
  document.querySelector('.sidebar-overlay').addEventListener('click', closeSidebar)

  // Start on dashboard
  navigate('dashboard')

  // Register service worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  }
})
