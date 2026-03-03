/* ═══════════════════════════════════════════════════════════════════
   Extras View — Extra Charges for Guests
   ═══════════════════════════════════════════════════════════════════ */
'use strict'

registerView('extras', async () => {
  await loadExtrasGuestDropdown()
  applyTranslations()
})


async function loadExtrasGuestDropdown() {
  try {
    const guests = await API.getGuests()
    const sel = document.getElementById('extra-guest-sel')
    sel.innerHTML = `<option value="">${t('placeholderGuest')}</option>` +
      guests.map(g => `<option value="${g.id}">${t('roomLabel')} ${g.room_number} — ${g.name}</option>`).join('')
    document.getElementById('extra-guest-charges').innerHTML = emptyHTML('🏷️', t('selectGuestFirst'))
  } catch (e) {}

  // Load item dropdown
  await loadExtraItemsDropdown()
}


async function loadExtraItemsDropdown() {
  try {
    const items = await API.getExtraItems()
    const sel = document.getElementById('extra-item-sel')
    sel.innerHTML = items.map(i =>
      `<option value="${i.id}" data-price="${i.default_price}">${i.name} (${fmtMoney(i.default_price)})</option>`
    ).join('') + `<option value="other">${t('extraOther')}</option>`

    // Set default price from first item
    onExtraItemChange()
  } catch (e) {}
}


function onExtraItemChange() {
  const sel = document.getElementById('extra-item-sel')
  const otherFields = document.getElementById('extra-other-fields')
  const priceInput = document.getElementById('extra-price')

  if (sel.value === 'other') {
    otherFields.style.display = ''
    priceInput.value = ''
  } else {
    otherFields.style.display = 'none'
    const opt = sel.options[sel.selectedIndex]
    priceInput.value = opt ? opt.dataset.price : ''
  }
}


async function onExtraGuestChange() {
  const guestId = document.getElementById('extra-guest-sel').value
  if (!guestId) { document.getElementById('extra-guest-charges').innerHTML = ''; return }
  await loadGuestExtraCharges(guestId)
}


async function loadGuestExtraCharges(guestId) {
  const el = document.getElementById('extra-guest-charges')
  el.innerHTML = loadingHTML()
  try {
    const charges = await API.getGuestCharges(guestId)
    const total = charges.reduce((s, c) => s + c.amount, 0)
    if (!charges.length) { el.innerHTML = emptyHTML('🏷️', t('noExtrasYet')); return }
    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.75rem">
        <strong>${t('extrasHistory')}</strong>
        <span class="badge badge-primary">${t('extrasTotal')} ${fmtMoney(total)}</span>
      </div>
      <div class="table-wrap"><table>
        <thead><tr>
          <th>${t('extrasItem')}</th>
          <th>${t('extrasAmount')}</th>
          <th>${t('extrasDate')}</th>
          <th></th>
        </tr></thead>
        <tbody>${charges.map(c => `
          <tr>
            <td>${c.description}</td>
            <td>${fmtMoney(c.amount)}</td>
            <td>${fmtDate(c.charged_at ? c.charged_at.slice(0,10) : '')}</td>
            <td>${isOwner() ? `<button class="btn btn-sm btn-danger" onclick="deleteExtraCharge(${c.id},${guestId})">${t('btnDelete')}</button>` : ''}</td>
          </tr>
        `).join('')}</tbody>
      </table></div>
    `
  } catch (e) { el.innerHTML = emptyHTML('⚠️', t('noConnection')) }
}


async function submitExtraCharge(e) {
  e.preventDefault()
  const guestId = document.getElementById('extra-guest-sel').value
  if (!guestId) { toast(t('errSelectGuest'), 'error'); return }

  const sel = document.getElementById('extra-item-sel')
  const isOther = sel.value === 'other'

  const description = isOther
    ? document.getElementById('extra-other-desc').value.trim()
    : sel.options[sel.selectedIndex].text.split(' (')[0]

  if (!description) { toast(t('extraDescRequired'), 'error'); return }

  const amount = parseFloat(document.getElementById('extra-price').value)
  if (isNaN(amount) || amount <= 0) { toast(t('extraPriceRequired'), 'error'); return }

  const btn = e.submitter; btn.disabled = true
  try {
    await API.addExtraCharge({
      guest_id: parseInt(guestId),
      item_id: isOther ? null : parseInt(sel.value),
      description,
      amount,
    })
    toast(t('extraAdded'), 'success')
    await loadGuestExtraCharges(guestId)
    if (isOther) document.getElementById('extra-other-desc').value = ''
  } catch (e) { toast(e.message, 'error') }
  finally { btn.disabled = false }
}


async function deleteExtraCharge(chargeId, guestId) {
  if (!confirm(t('extraDeleteConfirm'))) return
  try {
    await API.deleteExtraCharge(chargeId)
    toast(t('extraDeleted'), 'info')
    await loadGuestExtraCharges(guestId)
  } catch (e) { toast(e.message, 'error') }
}
