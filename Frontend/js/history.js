/* ═══════════════════════════════════════════════════════════════════
   History View — Search, Due Badges, Bill Breakdown
   ═══════════════════════════════════════════════════════════════════ */
'use strict'

registerView('history', async () => {
  await loadHistory()
  applyTranslations()
})


async function loadHistory(search) {
  const el = document.getElementById('history-list')
  el.innerHTML = loadingHTML()
  try {
    const guests = await API.getHistory(search)
    if (!guests.length) {
      el.innerHTML = emptyHTML('📜', search ? t('noSearchResults') : t('noHistory'))
      return
    }
    el.innerHTML = `
      <div class="table-wrap"><table>
        <thead><tr>
          <th>${t('colGuest')}</th>
          <th>${t('colRoom')}</th>
          <th>${t('colCheckin')}</th>
          <th>${t('colCheckout')}</th>
          <th>${t('colNights')}</th>
          <th>${t('colPayment')}</th>
          <th></th>
        </tr></thead>
        <tbody>${guests.map(g => {
          const n = g.actual_checkout ? daysBetween(g.check_in_date, g.actual_checkout) : '—'
          const pi = g.payment_info
          let payBadge = ''
          if (pi) {
            if (pi.payment_status === 'loan') {
              payBadge = `<span class="badge badge-danger">${t('payStatusLoan')}</span>`
            } else if (pi.payment_status === 'partial') {
              const remaining = (pi.total_amount || 0) - (pi.discount || 0) - (pi.amount_paid || 0)
              payBadge = `<span class="badge badge-warning">${t('payStatusPartial')} (${fmtMoney(remaining)})</span>`
            } else {
              payBadge = g.payment_method === 'online'
                ? `<span class="badge badge-primary">${t('payOnline')}</span>`
                : `<span class="badge badge-success">${t('payCash')}</span>`
            }
          } else {
            payBadge = g.payment_method === 'online'
              ? `<span class="badge badge-primary">${t('payOnline')}</span>`
              : `<span class="badge badge-success">${t('payCash')}</span>`
          }
          return `
            <tr style="cursor:pointer" onclick="showGuestBill(${g.id})">
              <td><div class="td-name">${g.name}</div><div class="td-sub">${g.contact || '—'}</div></td>
              <td>${g.room_number || '—'}</td>
              <td>${fmtDate(g.check_in_date)}</td>
              <td>${fmtDate(g.actual_checkout)}</td>
              <td>${n}</td>
              <td>${payBadge}</td>
              <td><button class="btn btn-sm btn-outline" onclick="event.stopPropagation();showGuestBill(${g.id})">${t('btnViewBill')}</button></td>
            </tr>
          `
        }).join('')}</tbody>
      </table></div>
    `
  } catch (e) { toast(e.message, 'error') }
}


function onHistorySearch() {
  const q = document.getElementById('history-search').value.trim()
  loadHistory(q)
}

// Debounced search
let _historyTimer
function onHistorySearchInput() {
  clearTimeout(_historyTimer)
  _historyTimer = setTimeout(onHistorySearch, 400)
}


async function showGuestBill(guestId) {
  try {
    const guest = await API.getGuest(guestId)
    const body = document.getElementById('room-detail-body')

    const nights = guest.actual_checkout
      ? daysBetween(guest.check_in_date, guest.actual_checkout) : '—'
    const pricePerNight = guest.price_per_night || 0
    const roomTotal = typeof nights === 'number' ? nights * pricePerNight : 0

    const meals = guest.meals || []
    const mealsByType = {}
    meals.forEach(m => {
      if (!mealsByType[m.meal_type]) mealsByType[m.meal_type] = { count: 0, total: 0 }
      mealsByType[m.meal_type].count++
      mealsByType[m.meal_type].total += m.price
    })
    const mealTotal = meals.reduce((s, m) => s + m.price, 0)

    const extras = guest.extras || []
    const extrasTotal = extras.reduce((s, e) => s + e.amount, 0)

    const payment = guest.payment
    const discount = payment ? payment.discount : 0
    const subtotal = roomTotal + mealTotal + extrasTotal
    const grandTotal = subtotal - discount

    let html = `
      <h3 style="margin-bottom:1rem">${t('billTitle')} — ${guest.name}</h3>
      <p style="font-size:0.85rem;color:var(--text-muted)">${t('colRoom')}: ${guest.room_number} · ${t('colCheckin')}: ${fmtDate(guest.check_in_date)} · ${t('colCheckout')}: ${fmtDate(guest.actual_checkout)}</p>
      <div class="bill-divider" style="margin:1rem 0"></div>

      <div class="bill-section">
        <div class="bill-section-title">${t('billRoomCharge')}</div>
        <div class="bill-row"><span>${guest.room_number} × ${nights} ${t('billNights')} × ${fmtMoney(pricePerNight)}</span><span>${fmtMoney(roomTotal)}</span></div>
      </div>
    `

    if (meals.length) {
      html += `<div class="bill-section"><div class="bill-section-title">${t('billMeals')}</div>`
      for (const [type, info] of Object.entries(mealsByType)) {
        html += `<div class="bill-row"><span>${tMealShort(type)} × ${info.count}</span><span>${fmtMoney(info.total)}</span></div>`
      }
      html += `</div>`
    }

    if (extras.length) {
      html += `<div class="bill-section"><div class="bill-section-title">${t('billExtras')}</div>`
      extras.forEach(e => {
        const dt = e.charged_at ? fmtDate(e.charged_at.slice(0,10)) : ''
        html += `<div class="bill-row"><span>${e.description} — ${dt}</span><span>${fmtMoney(e.amount)}</span></div>`
      })
      html += `</div>`
    }

    html += `<div class="bill-divider"></div>
      <div class="bill-row"><span>${t('billSubtotal')}</span><span>${fmtMoney(subtotal)}</span></div>`

    if (discount > 0) {
      html += `<div class="bill-row discount"><span>${t('billDiscount')}</span><span>- ${fmtMoney(discount)}</span></div>`
    }

    html += `<div class="bill-row total"><span>${t('billGrandTotal')}</span><span>${fmtMoney(grandTotal)}</span></div>`

    if (payment) {
      html += `<div class="bill-divider"></div>
        <div class="bill-row"><span>${t('billAmountPaid')}</span><span>${fmtMoney(payment.amount_paid)}</span></div>`
      const remaining = grandTotal - payment.amount_paid
      if (remaining > 0) {
        html += `<div class="bill-row" style="color:var(--danger)"><span>${t('billAmountDue')}</span><span>${fmtMoney(remaining)}</span></div>`
      }
      if (payment.notes) {
        html += `<p style="margin-top:0.75rem;font-size:0.85rem;color:var(--text-muted)"><strong>${t('billNotes')}:</strong> ${payment.notes}</p>`
      }
    }

    body.innerHTML = html
    openModal('room-detail-modal')
  } catch (e) { toast(e.message, 'error') }
}


function tMealShort(type) {
  const map = { veg_dalbhat: 'mealVegShort', chicken_dalbhat: 'mealChickenShort', egg_dalbhat: 'mealEggShort' }
  return map[type] ? t(map[type]) : type
}
