/* ═══════════════════════════════════════════════════════════════════
   API Client
   ──────────────────────────────────────────────────────────────────
   Reads server URL from localStorage or defaults to localhost.
   ═══════════════════════════════════════════════════════════════════ */
'use strict'

function getBaseURL() {
  const saved = localStorage.getItem('gh_server_url')
  if (saved) return saved.replace(/\/+$/, '')
  // Auto-detect: use current hostname so mobile access works on LAN
  const host = location.hostname || 'localhost'
  return `http://${host}:5000`
}

async function request(method, path, body = null) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' },
  }
  if (body) opts.body = JSON.stringify(body)
  const res = await fetch(getBaseURL() + path, opts)
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || 'Server error')
  return data
}

const _get   = (path)       => request('GET',    path)
const _post  = (path, body) => request('POST',   path, body)
const _put   = (path, body) => request('PUT',    path, body)
const _patch = (path, body) => request('PATCH',  path, body)
const _del   = (path)       => request('DELETE', path)

const API = {
  // Auth
  login:              (data)     => _post('/api/auth/login', data),

  // Dashboard
  dashboard:          ()         => _get('/api/dashboard'),

  // Rooms
  getRooms:           ()         => _get('/api/rooms'),
  getRoom:            (id)       => _get(`/api/rooms/${id}`),
  addRoom:            (data)     => _post('/api/rooms', data),
  updateRoom:         (id, data) => _put(`/api/rooms/${id}`, data),
  deleteRoom:         (id)       => _del(`/api/rooms/${id}`),

  // Guests
  getGuests:          ()         => _get('/api/guests'),
  getGuest:           (id)       => _get(`/api/guests/${id}`),
  checkIn:            (data)     => _post('/api/guests/checkin', data),
  checkOut:           (id, data) => _post(`/api/guests/${id}/checkout`, data),
  updateGuest:        (id, data) => _patch(`/api/guests/${id}`, data),
  getHistory:         (search)   => _get(`/api/guests/history${search ? '?search=' + encodeURIComponent(search) : ''}`),

  // Meals
  logMeal:            (data)     => _post('/api/meals', data),
  getGuestMeals:      (id)       => _get(`/api/meals/guest/${id}`),
  deleteMeal:         (id)       => _del(`/api/meals/${id}`),

  // Arrivals
  getArrivals:        ()         => _get('/api/arrivals'),
  addArrival:         (data)     => _post('/api/arrivals', data),
  deleteArrival:      (id)       => _del(`/api/arrivals/${id}`),

  // Revenue
  getRevenue:         (period)   => _get(`/api/revenue?period=${period}`),
  getRevenueChart:    ()         => _get('/api/revenue/chart'),

  // Settings
  getSettings:        ()         => _get('/api/settings'),
  updateSettings:     (data)     => _put('/api/settings', data),
  getPrices:          ()         => _get('/api/settings/prices'),

  // Extra Items (owner's menu)
  getExtraItems:      ()         => _get('/api/extras/items'),
  addExtraItem:       (data)     => _post('/api/extras/items', data),
  updateExtraItem:    (id, data) => _put(`/api/extras/items/${id}`, data),
  deleteExtraItem:    (id)       => _del(`/api/extras/items/${id}`),

  // Extra Charges (per guest)
  addExtraCharge:     (data)     => _post('/api/extras/charges', data),
  getGuestCharges:    (id)       => _get(`/api/extras/charges/guest/${id}`),
  deleteExtraCharge:  (id)       => _del(`/api/extras/charges/${id}`),

  // Payments / Dues
  getDues:            ()         => _get('/api/payments/dues'),
  markPaid:           (id, data) => _post(`/api/payments/${id}/mark-paid`, data),
  getGuestPayment:    (id)       => _get(`/api/payments/guest/${id}`),
}
