/* ─── API base URL ─────────────────────────────────────────────────────────
   Change this on your server device to point to the Flask IP.
   e.g.  const BASE = 'http://192.168.1.100:5000'
   ────────────────────────────────────────────────────────────────────────── */
const BASE = 'http://localhost:5000'

async function request(method, path, body = null) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' },
  }
  if (body) opts.body = JSON.stringify(body)
  const res = await fetch(BASE + path, opts)
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || 'Server error')
  return data
}

const get  = (path)         => request('GET',    path)
const post = (path, body)   => request('POST',   path, body)
const del  = (path)         => request('DELETE', path)

// Dashboard
const API = {
  dashboard:       ()         => get('/api/dashboard'),

  // Rooms
  getRooms:        ()         => get('/api/rooms'),

  // Guests
  getGuests:       ()         => get('/api/guests'),
  getGuest:        (id)       => get(`/api/guests/${id}`),
  checkIn:         (data)     => post('/api/guests/checkin', data),
  checkOut:        (id, data) => post(`/api/guests/${id}/checkout`, data),
  getHistory:      ()         => get('/api/guests/history'),

  // Meals
  logMeal:         (data)     => post('/api/meals', data),
  getGuestMeals:   (id)       => get(`/api/meals/guest/${id}`),
  deleteMeal:      (id)       => del(`/api/meals/${id}`),

  // Arrivals
  getArrivals:     ()         => get('/api/arrivals'),
  addArrival:      (data)     => post('/api/arrivals', data),
  deleteArrival:   (id)       => del(`/api/arrivals/${id}`),

  // Revenue
  getRevenue:      (period)   => get(`/api/revenue?period=${period}`),
  getRevenueChart: ()         => get('/api/revenue/chart'),
}
