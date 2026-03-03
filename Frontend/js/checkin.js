/* ═══════════════════════════════════════════════════════════════════
   Check-In View
   ═══════════════════════════════════════════════════════════════════ */
'use strict'

registerView('checkin', async () => {
  try {
    const rooms = await API.getRooms()
    const sel = document.getElementById('ci-room')
    sel.innerHTML = `<option value="">${t('placeholderRoom')}</option>` +
      rooms.filter(r => {
        if (r.category === 'attach') return r.status === 'vacant'
        if (r.category === 'common') return r.status !== 'occupied' // partial or vacant
        return r.status === 'vacant'
      }).map(r => {
        const cat = r.category === 'common' ? t('roomCommon') : t('roomAttach')
        const avail = r.category === 'common' ? ` — ${r.total_beds - (r.occupied_beds||0)} ${t('bedsAvail')}` : ''
        return `<option value="${r.id}" data-category="${r.category}">${r.room_number} — ${tRoom(r.room_type)} (${cat}) ${fmtMoney(r.price_per_night)}${t('perNight')}${avail}</option>`
      }).join('')
  } catch (e) {}

  document.getElementById('ci-checkin-date').value = today()
  document.getElementById('ci-checkout-date').value = ''

  // Reset bed selector
  const bedGroup = document.getElementById('ci-bed-group')
  if (bedGroup) bedGroup.style.display = 'none'

  // Reset group fields
  const groupField = document.getElementById('ci-group-size-group')
  if (groupField) groupField.style.display = 'none'

  applyTranslations()
})


function onRoomChange() {
  const sel = document.getElementById('ci-room')
  const opt = sel.options[sel.selectedIndex]
  const bedGroup = document.getElementById('ci-bed-group')

  if (opt && opt.dataset.category === 'common') {
    bedGroup.style.display = ''
    loadBedSelector(parseInt(sel.value))
  } else {
    bedGroup.style.display = 'none'
  }
}


async function loadBedSelector(roomId) {
  const sel = document.getElementById('ci-bed')
  try {
    const rooms = await API.getRooms()
    const room = rooms.find(r => r.id === roomId)
    if (room && room.beds) {
      sel.innerHTML = `<option value="">${t('placeholderBed')}</option>` +
        room.beds.filter(b => !b.is_occupied).map(b =>
          `<option value="${b.id}">${t('bedLabel')} ${b.bed_number}</option>`
        ).join('')
    }
  } catch (e) {}
}


function onBookingTypeChange() {
  const type = document.getElementById('ci-booking-type').value
  const groupField = document.getElementById('ci-group-size-group')
  groupField.style.display = type === 'group' ? '' : 'none'
}


async function submitCheckIn(e) {
  e.preventDefault()
  const btn = document.getElementById('ci-submit-btn')
  btn.disabled = true; btn.textContent = t('checkingIn')

  const checkoutVal = document.getElementById('ci-checkout-date').value
  const roomSel = document.getElementById('ci-room')
  const opt = roomSel.options[roomSel.selectedIndex]
  const isCommon = opt && opt.dataset.category === 'common'

  const data = {
    name:              document.getElementById('ci-name').value.trim(),
    contact:           document.getElementById('ci-contact').value.trim(),
    room_id:           parseInt(roomSel.value),
    check_in_date:     document.getElementById('ci-checkin-date').value,
    id_type:           document.getElementById('ci-id-type').value,
    id_number:         document.getElementById('ci-id-number').value.trim(),
    booking_type:      document.getElementById('ci-booking-type').value,
    group_size:        parseInt(document.getElementById('ci-group-size').value || '1'),
  }

  if (checkoutVal) data.expected_checkout = checkoutVal
  if (isCommon) {
    const bedVal = document.getElementById('ci-bed').value
    if (bedVal) data.bed_id = parseInt(bedVal)
  }

  try {
    await API.checkIn(data)
    toast(`${data.name} ${t('checkinSuccess')}`, 'success')
    e.target.reset()
    navigate('checkin')
  } catch (err) {
    toast(err.message, 'error')
  } finally {
    btn.disabled = false; btn.textContent = t('btnCheckin')
  }
}
