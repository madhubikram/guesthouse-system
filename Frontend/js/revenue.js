/* ═══════════════════════════════════════════════════════════════════
   Revenue View — Room / Meal / Extras + Discounts / Dues
   ═══════════════════════════════════════════════════════════════════ */
'use strict'

registerView('revenue', async () => {
  await loadRevenue('day')
  applyTranslations()
})

function selectRevenuePeriod(period) {
  document.querySelectorAll('.period-tab').forEach(b =>
    b.classList.toggle('active', b.dataset.period === period)
  )
  loadRevenue(period)
}

async function loadRevenue(period) {
  const el = document.getElementById('revenue-content')
  el.innerHTML = loadingHTML()
  try {
    const data = await API.getRevenue(period)

    el.innerHTML = `
      <div class="revenue-label">${data.label}</div>

      <div class="revenue-grid">
        <div class="revenue-card">
          <div class="revenue-icon" style="background:var(--primary-light);color:var(--primary)">🏠</div>
          <div class="revenue-amount">${fmtMoney(data.room_revenue)}</div>
          <div class="revenue-type">${t('roomRevenue')}</div>
        </div>
        <div class="revenue-card">
          <div class="revenue-icon" style="background:#fef3c7;color:#d97706">🍽️</div>
          <div class="revenue-amount">${fmtMoney(data.meal_revenue)}</div>
          <div class="revenue-type">${t('mealRevenue')}</div>
        </div>
        <div class="revenue-card">
          <div class="revenue-icon" style="background:#ede9fe;color:#7c3aed">🏷️</div>
          <div class="revenue-amount">${fmtMoney(data.extras_revenue)}</div>
          <div class="revenue-type">${t('extrasRevenue')}</div>
        </div>
      </div>

      <div class="revenue-summary">
        <div class="bill-row"><span>${t('revGross')}</span><span><strong>${fmtMoney(data.total)}</strong></span></div>
        <div class="bill-row discount"><span>${t('revDiscounts')}</span><span>- ${fmtMoney(data.total_discounts)}</span></div>
        <div class="bill-row" style="color:var(--danger)"><span>${t('revDuesOutstanding')}</span><span>- ${fmtMoney(data.total_dues)}</span></div>
        <div class="bill-divider"></div>
        <div class="bill-row total"><span>${t('revNetCollected')}</span><span>${fmtMoney(data.net_collected)}</span></div>
      </div>
    `

    // Load chart
    await loadRevenueChart()
  } catch (e) { toast(e.message, 'error') }
}


async function loadRevenueChart() {
  const el = document.getElementById('revenue-chart')
  if (!el) return
  try {
    const data = await API.getRevenueChart()
    if (!data.length) return

    const maxVal = Math.max(...data.map(d => d.total), 1)
    const barW = Math.floor(100 / data.length) - 2

    el.innerHTML = `
      <div class="bar-chart">
        ${data.map(d => {
          const pct = Math.round((d.total / maxVal) * 100)
          const dt = new Date(d.date + 'T00:00:00')
          const lbl = dt.toLocaleDateString('en-US', { weekday: 'short' })
          return `
            <div class="bar-col" style="width:${barW}%">
              <div class="bar-value">${d.total > 0 ? fmtMoney(d.total) : ''}</div>
              <div class="bar" style="height:${Math.max(pct, 2)}%">
                <div class="bar-room" style="height:${d.total ? Math.round(d.room/d.total*100) : 0}%" title="${t('roomRevenue')}: ${fmtMoney(d.room)}"></div>
                <div class="bar-meal" style="height:${d.total ? Math.round(d.meals/d.total*100) : 0}%" title="${t('mealRevenue')}: ${fmtMoney(d.meals)}"></div>
                <div class="bar-extra" style="height:${d.total ? Math.round((d.extras||0)/d.total*100) : 0}%" title="${t('extrasRevenue')}: ${fmtMoney(d.extras||0)}"></div>
              </div>
              <div class="bar-label">${lbl}</div>
            </div>
          `
        }).join('')}
      </div>
      <div class="chart-legend" style="margin-top:0.75rem">
        <span class="legend-item"><span class="legend-dot" style="background:var(--primary)"></span>${t('roomRevenue')}</span>
        <span class="legend-item"><span class="legend-dot" style="background:#f59e0b"></span>${t('mealRevenue')}</span>
        <span class="legend-item"><span class="legend-dot" style="background:#7c3aed"></span>${t('extrasRevenue')}</span>
      </div>
    `
  } catch (e) {}
}
