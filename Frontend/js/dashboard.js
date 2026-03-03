/* ═══════════════════════════════════════════════════════════════════
   Dashboard View
   ═══════════════════════════════════════════════════════════════════ */
'use strict'

registerView('dashboard', async () => {
  const statsEl = document.getElementById('dashboard-stats')
  statsEl.innerHTML = loadingHTML()
  try {
    const d = await API.dashboard()

    // ── Stat cards ──
    statsEl.innerHTML = `
      <div class="stat-card">
        <div class="stat-icon blue">🏨</div>
        <div class="stat-info">
          <div class="stat-value">${d.current_guests}</div>
          <div class="stat-label">${t('labelGuestsStaying')}</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon green">✅</div>
        <div class="stat-info">
          <div class="stat-value">${d.occupied_rooms}/${d.total_rooms}</div>
          <div class="stat-label">${t('labelRoomsOccupied')}</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon red">🚪</div>
        <div class="stat-info">
          <div class="stat-value">${d.checkouts_today}</div>
          <div class="stat-label">${t('labelCheckoutsToday')}</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon amber">💰</div>
        <div class="stat-info">
          <div class="stat-value">${fmtMoney(d.today_revenue)}</div>
          <div class="stat-label">${t('labelTodayRevenue')}</div>
        </div>
      </div>
    `

    // ── Quick action buttons ──
    document.getElementById('dash-quick').innerHTML = `
      <button class="btn btn-primary btn-lg" onclick="navigate('checkin')">${t('btnCheckinGuest')}</button>
      <button class="btn btn-warning btn-lg" onclick="navigate('checkout')">${t('btnCheckoutGuest')}</button>
      <button class="btn btn-outline btn-lg" onclick="navigate('rooms')">${t('btnViewRooms')}</button>
      <button class="btn btn-ghost btn-lg" onclick="navigate('arrivals')">${t('btnArrivals')}</button>
    `

    // ── Dues warning ──
    const duesEl = document.getElementById('dash-dues')
    if (duesEl && d.dues && d.dues.length) {
      duesEl.innerHTML = `
        <div class="dues-card">
          <div class="dues-header">
            <span>⚠️ ${t('duesPending')}</span>
            <span class="badge badge-danger">${fmtMoney(d.total_pending)}</span>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>${t('colGuest')}</th><th>${t('duesAmount')}</th><th>${t('duesType')}</th><th></th></tr></thead>
            <tbody>${d.dues.map(due => `
              <tr>
                <td><div class="td-name">${due.name}</div><div class="td-sub">${due.contact || ''}</div></td>
                <td><strong>${fmtMoney(due.remaining)}</strong></td>
                <td><span class="badge ${due.payment_status === 'loan' ? 'badge-danger' : 'badge-warning'}">${due.payment_status === 'loan' ? t('payStatusLoan') : t('payStatusPartial')}</span></td>
                <td>${isOwner() ? `<button class="btn btn-sm btn-success" onclick="showMarkPaid(${due.id},'${esc(due.name)}',${due.remaining})">${t('duesMarkPaid')}</button>` : ''}</td>
              </tr>
            `).join('')}</tbody>
          </table></div>
        </div>
      `
    } else if (duesEl) {
      duesEl.innerHTML = ''
    }

    // ── Line chart ──
    if (d.chart && d.chart.length) renderLineChart(d.chart)

    // ── Guest list ──
    await loadDashboardGuests()
  } catch (e) { toast(e.message, 'error') }
})


/* ── Mark Due as Paid (owner only) ──────────────────────────────── */
function showMarkPaid(paymentId, guestName, amount) {
  const body = document.getElementById('room-detail-body')
  body.innerHTML = `
    <h3>${t('duesMarkPaidTitle')} — ${guestName}</h3>
    <p>${t('duesAmountOwed')}: <strong>${fmtMoney(amount)}</strong></p>
    <div class="form-group">
      <label class="form-label">${t('labelPaymentMethod')}</label>
      <div class="payment-toggle">
        <button class="payment-opt active" data-method="cash" onclick="selectMarkPaidMethod('cash')">💵 ${t('payCash')}</button>
        <button class="payment-opt" data-method="online" onclick="selectMarkPaidMethod('online')">📱 ${t('payOnline')}</button>
      </div>
      <input type="hidden" id="mark-paid-method" value="cash" />
    </div>
    <button class="btn btn-success btn-full" onclick="confirmMarkPaid(${paymentId})">${t('duesConfirmPaid')}</button>
  `
  openModal('room-detail-modal')
}

function selectMarkPaidMethod(method) {
  document.getElementById('mark-paid-method').value = method
  document.querySelectorAll('#room-detail-body .payment-opt').forEach(b => {
    b.classList.toggle('active', b.dataset.method === method)
  })
}

async function confirmMarkPaid(paymentId) {
  const method = document.getElementById('mark-paid-method').value
  try {
    await API.markPaid(paymentId, { payment_method: method })
    toast(t('duesPaidSuccess'), 'success')
    closeModal('room-detail-modal')
    navigate('dashboard')
  } catch (e) { toast(e.message, 'error') }
}


/* ═══════════════════════════════════════════════════════════════════
   SVG Line Chart — 30-day revenue trend
   ═══════════════════════════════════════════════════════════════════ */
function renderLineChart(data) {
  const el = document.getElementById('dash-chart')
  if (!el) return

  const W  = 720, H = 260
  const PL = 60,  PR = 20, PT = 30, PB = 40
  const gW = W - PL - PR
  const gH = H - PT - PB

  const vals = data.map(d => d.total)
  const maxV = Math.max(...vals, 1)
  const minV = 0

  const sx = i => PL + (i / (data.length - 1)) * gW
  const sy = v => PT + gH - ((v - minV) / (maxV - minV)) * gH

  let gridHTML = ''
  for (let i = 0; i <= 4; i++) {
    const v = minV + (i / 4) * (maxV - minV)
    const y = sy(v)
    gridHTML += `
      <line x1="${PL}" y1="${y}" x2="${W - PR}" y2="${y}" stroke="var(--border)" stroke-width="1" />
      <text x="${PL - 8}" y="${y + 4}" text-anchor="end" fill="var(--text-muted)" font-size="11">${fmtMoney(Math.round(v)).replace('Rs. ','')}</text>
    `
  }

  let lineD = '', areaD = ''
  data.forEach((d, i) => {
    const x = sx(i), y = sy(d.total)
    lineD += (i === 0 ? 'M' : 'L') + `${x},${y} `
    areaD += (i === 0 ? 'M' : 'L') + `${x},${y} `
  })
  areaD += `L${sx(data.length - 1)},${PT + gH} L${sx(0)},${PT + gH} Z`

  let roomD = ''
  data.forEach((d, i) => { roomD += (i === 0 ? 'M' : 'L') + `${sx(i)},${sy(d.room)} ` })

  let mealD = ''
  data.forEach((d, i) => { mealD += (i === 0 ? 'M' : 'L') + `${sx(i)},${sy(d.meals)} ` })

  let xLabels = ''
  data.forEach((d, i) => {
    if (i % 5 === 0 || i === data.length - 1) {
      const dt = new Date(d.date + 'T00:00:00')
      const lbl = dt.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })
      xLabels += `<text x="${sx(i)}" y="${H - 5}" text-anchor="middle" fill="var(--text-muted)" font-size="11">${lbl}</text>`
    }
  })

  let dots = ''
  data.forEach((d, i) => {
    const x = sx(i), y = sy(d.total)
    const dt = new Date(d.date + 'T00:00:00').toLocaleDateString('en-US', { day: 'numeric', month: 'short' })
    dots += `
      <circle cx="${x}" cy="${y}" r="4" fill="var(--primary)" stroke="white" stroke-width="2" opacity="0" class="chart-dot">
        <title>${dt}: ${fmtMoney(d.total)} (${t('roomRevenue')}: ${fmtMoney(d.room)}, ${t('mealRevenue')}: ${fmtMoney(d.meals)})</title>
      </circle>
    `
  })

  el.innerHTML = `
    <div class="chart-legend">
      <span class="legend-item"><span class="legend-dot" style="background:var(--primary)"></span>${t('totalRevenue')}</span>
      <span class="legend-item"><span class="legend-dot" style="background:#10b981"></span>${t('roomRevenue')}</span>
      <span class="legend-item"><span class="legend-dot" style="background:#f59e0b"></span>${t('mealRevenue')}</span>
    </div>
    <svg viewBox="0 0 ${W} ${H}" class="line-chart-svg">
      <defs>
        <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--primary)" stop-opacity="0.25"/>
          <stop offset="100%" stop-color="var(--primary)" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      ${gridHTML}
      <path d="${areaD}" fill="url(#areaGrad)" />
      <path d="${mealD}" fill="none" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-dasharray="5,3" opacity="0.7"/>
      <path d="${roomD}" fill="none" stroke="#10b981" stroke-width="2" stroke-linecap="round" opacity="0.7"/>
      <path d="${lineD}" fill="none" stroke="var(--primary)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      ${dots}
      ${xLabels}
    </svg>
  `
}


/* ═══════════════════════════════════════════════════════════════════
   Dashboard Guest List
   ═══════════════════════════════════════════════════════════════════ */
async function loadDashboardGuests() {
  const el = document.getElementById('dash-guests')
  try {
    const guests = await API.getGuests()
    if (!guests.length) { el.innerHTML = emptyHTML('🛏️', t('noGuestsStaying')); return }
    el.innerHTML = `
      <div class="table-wrap"><table>
        <thead><tr>
          <th>${t('colGuest')}</th><th>${t('colRoom')}</th>
          <th>${t('colCheckin')}</th><th>${t('colCheckout')}</th><th></th>
        </tr></thead>
        <tbody>${guests.map(g => `
          <tr>
            <td><div class="td-name">${g.name}</div><div class="td-sub">${g.contact || '—'}</div></td>
            <td><strong>${g.room_number}</strong></td>
            <td>${fmtDate(g.check_in_date)}</td>
            <td>${g.expected_checkout ? fmtDate(g.expected_checkout) : `<span style="color:var(--text-muted);font-style:italic">${t('openEnded')}</span>`}</td>
            <td><button class="btn btn-sm btn-warning" onclick="startCheckout(${g.id})">${t('btnCheckoutShort')}</button></td>
          </tr>
        `).join('')}</tbody>
      </table></div>
    `
  } catch (e) { /* silently fail */ }
}
