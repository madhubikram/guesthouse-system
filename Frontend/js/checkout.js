/* ═══════════════════════════════════════════════════════════════════
   Check-Out View — Full Bill Breakdown
   ═══════════════════════════════════════════════════════════════════ */
'use strict'

registerView('checkout', () => { loadGuestList() })

let _checkoutState = {}

async function loadGuestList() {
  const el = document.getElementById('checkout-guest-list')
  el.innerHTML = loadingHTML()
  try {
    const guests = await API.getGuests()
    if (!guests.length) { el.innerHTML = emptyHTML('🛏️', t('noGuestsCheckout')); return }
    el.innerHTML = guests.map(g => `
      <div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap;margin-bottom:0.75rem">
        <div>
          <div style="font-weight:700;font-size:1rem">${g.name}</div>
          <div style="font-size:0.82rem;color:var(--text-muted)">${g.contact || ''} • ${t('roomLabel')} ${g.room_number || ''}</div>
          <div style="font-size:0.82rem;color:var(--text-muted)">
            ${t('inLabel')} ${fmtDate(g.check_in_date)}
            ${g.expected_checkout ? ` → ${t('expectedLabel')} ${fmtDate(g.expected_checkout)}` : ` · <em>${t('openEnded')}</em>`}
          </div>
        </div>
        <button class="btn btn-warning" onclick="startCheckout(${g.id})">${t('btnCheckoutShort')}</button>
      </div>
    `).join('')
  } catch (e) { toast(e.message, 'error') }
}


async function startCheckout(guestId) {
  try {
    const guest = await API.getGuest(guestId)
    _checkoutState = guest

    document.getElementById('co-guest-id').value = guestId
    document.getElementById('co-guest-name').textContent = guest.name
    document.getElementById('co-checkout-date').value = today()

    // Reset payment method, status, discount
    document.querySelectorAll('.payment-opt').forEach(b => {
      b.classList.toggle('active', b.dataset.method === 'cash')
    })
    document.getElementById('co-payment-method').value = 'cash'
    document.getElementById('co-payment-status').value = 'paid'
    document.getElementById('co-discount').value = '0'
    document.getElementById('co-notes').value = ''

    // Hide partial/loan fields
    document.getElementById('co-partial-fields').style.display = 'none'
    document.getElementById('co-loan-fields').style.display = 'none'
    document.getElementById('co-amount-paid').value = ''

    await updateBillPreview(guest)
    openModal('checkout-modal')
    applyTranslations()
  } catch (e) { toast(e.message, 'error') }
}


function selectPaymentMethod(method) {
  document.getElementById('co-payment-method').value = method
  document.querySelectorAll('.payment-opt').forEach(b => {
    b.classList.toggle('active', b.dataset.method === method)
  })
}


function onPaymentStatusChange() {
  const status = document.getElementById('co-payment-status').value
  document.getElementById('co-partial-fields').style.display = status === 'partial' ? '' : 'none'
  document.getElementById('co-loan-fields').style.display = status === 'loan' ? '' : 'none'
}


async function updateBillPreview(guest) {
  if (!guest) guest = _checkoutState
  const checkoutDate = document.getElementById('co-checkout-date').value || today()
  const discount = parseFloat(document.getElementById('co-discount').value) || 0

  const nights = daysBetween(guest.check_in_date, checkoutDate)
  const pricePerNight = guest.price_per_night || 0
  const roomTotal = nights * pricePerNight

  // Meals
  const meals = guest.meals || []
  const mealsByType = {}
  meals.forEach(m => {
    if (!mealsByType[m.meal_type]) mealsByType[m.meal_type] = { count: 0, total: 0 }
    mealsByType[m.meal_type].count++
    mealsByType[m.meal_type].total += m.price
  })
  const mealTotal = meals.reduce((s, m) => s + m.price, 0)

  // Extras
  const extras = guest.extras || []
  const extrasTotal = extras.reduce((s, e) => s + e.amount, 0)

  const subtotal = roomTotal + mealTotal + extrasTotal
  const grandTotal = Math.max(0, subtotal - discount)

  const nightWord = nights > 1 ? t('billNights') : t('billNight')

  let html = `
    <div class="bill-section">
      <div class="bill-section-title">${t('billRoomCharge')}</div>
      <div class="bill-row"><span>${guest.room_number || ''} × ${nights} ${nightWord} × ${fmtMoney(pricePerNight)}</span><span>${fmtMoney(roomTotal)}</span></div>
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

  html += `
    <div class="bill-divider"></div>
    <div class="bill-row"><span>${t('billSubtotal')}</span><span>${fmtMoney(subtotal)}</span></div>
  `
  if (discount > 0) {
    html += `<div class="bill-row discount"><span>${t('billDiscount')}</span><span>- ${fmtMoney(discount)}</span></div>`
  }
  html += `<div class="bill-row total"><span>${t('billGrandTotal')}</span><span>${fmtMoney(grandTotal)}</span></div>`

  document.getElementById('bill-preview').innerHTML = html
}


function tMealShort(type) {
  const map = { veg_dalbhat: 'mealVegShort', chicken_dalbhat: 'mealChickenShort', egg_dalbhat: 'mealEggShort' }
  return map[type] ? t(map[type]) : type
}


async function confirmCheckout() {
  const guestId = document.getElementById('co-guest-id').value
  const checkoutDate = document.getElementById('co-checkout-date').value
  const paymentMethod = document.getElementById('co-payment-method').value
  const paymentStatus = document.getElementById('co-payment-status').value
  const discount = parseFloat(document.getElementById('co-discount').value) || 0
  const notes = document.getElementById('co-notes').value.trim()
  let amountPaid = 0

  if (paymentStatus === 'partial') {
    amountPaid = parseFloat(document.getElementById('co-amount-paid').value) || 0
  }

  const btn = document.getElementById('co-confirm-btn')
  btn.disabled = true; btn.textContent = t('processing')

  try {
    const result = await API.checkOut(guestId, {
      actual_checkout: checkoutDate,
      payment_method: paymentMethod,
      payment_status: paymentStatus,
      discount: discount,
      amount_paid: amountPaid,
      notes: notes,
    })
    closeModal('checkout-modal')
    const statusLabel = paymentStatus === 'paid' ? t('payStatusPaid') :
                        paymentStatus === 'partial' ? t('payStatusPartial') : t('payStatusLoan')
    toast(`${t('checkoutSuccess')} ${fmtMoney(result.grand_total)} (${statusLabel})`, 'success')
    loadGuestList()
  } catch (e) {
    toast(e.message, 'error')
  } finally {
    btn.disabled = false; btn.textContent = t('btnConfirmCheckout')
  }
}
