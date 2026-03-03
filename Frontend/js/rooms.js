/* ═══════════════════════════════════════════════════════════════════
   Rooms View — Attach & Common Room Grid
   ═══════════════════════════════════════════════════════════════════ */
'use strict'

registerView('rooms', async () => {
  const el = document.getElementById('rooms-grid')
  el.innerHTML = loadingHTML()
  try {
    const rooms = await API.getRooms()
    const vCnt = rooms.filter(r => r.status === 'vacant').length
    const oCnt = rooms.filter(r => r.status === 'occupied').length
    const pCnt = rooms.filter(r => r.status === 'partial').length
    document.getElementById('rooms-summary').innerHTML = `
      <span class="badge badge-success">🟢 ${vCnt} ${t('vacant')}</span>
      ${pCnt ? `<span class="badge badge-warning">🟡 ${pCnt} ${t('partial')}</span>` : ''}
      <span class="badge badge-danger">🔴 ${oCnt} ${t('occupied')}</span>
    `
    el.innerHTML = rooms.map(r => {
      const cat = r.category === 'common' ? t('roomCommon') : t('roomAttach')
      let guestInfo = ''

      if (r.category === 'common') {
        const occBeds = r.occupied_beds || 0
        const totalBeds = r.total_beds || 1
        if (occBeds > 0 && occBeds < totalBeds) {
          guestInfo = `<div class="room-guest" style="color:var(--warning)">${t('available')} (${totalBeds - occBeds} ${t('bedsLeft')})</div>`
        } else if (occBeds >= totalBeds) {
          guestInfo = `<div class="room-guest" style="color:var(--danger)">${t('fullyBooked')}</div>`
        } else {
          guestInfo = `<div class="room-guest" style="color:var(--success)">${t('available')} (${totalBeds} ${t('bedsLabel')})</div>`
        }
      } else {
        guestInfo = r.status === 'occupied' && r.guest
          ? `<div class="room-guest">👤 ${r.guest.name}</div>`
          : `<div class="room-guest" style="color:var(--success)">${t('available')}</div>`
      }

      const statusClass = r.status === 'partial' ? 'occupied' : r.status
      return `
        <div class="room-card ${statusClass}" onclick="showRoomDetail(${r.id})">
          <div class="room-status-dot ${statusClass}"></div>
          <div class="room-number">${r.room_number}</div>
          <div class="room-type">${tRoom(r.room_type)} · ${cat}</div>
          <div class="room-price">${fmtMoney(r.price_per_night)}${t('perNight')}</div>
          ${guestInfo}
        </div>
      `
    }).join('')
  } catch (e) { toast(e.message, 'error') }
})


async function showRoomDetail(roomId) {
  try {
    const rooms = await API.getRooms()
    const room = rooms.find(x => x.id === roomId)
    if (!room) return
    const body = document.getElementById('room-detail-body')

    let html = `
      <p><strong>${t('colRoom')}:</strong> ${room.room_number} (${tRoom(room.room_type)})</p>
      <p><strong>${t('roomCategory')}:</strong> ${room.category === 'common' ? t('roomCommon') : t('roomAttach')}</p>
      <p><strong>${t('rateLabel')}:</strong> ${fmtMoney(room.price_per_night)}${t('perNight')}</p>
    `

    if (room.category === 'common') {
      // Show bed-level detail
      html += `<div class="divider"></div><p><strong>${t('bedStatus')}:</strong></p>`
      if (room.beds && room.beds.length) {
        html += `<div class="bed-grid">`
        room.beds.forEach(b => {
          const cls = b.is_occupied ? 'bed-occupied' : 'bed-vacant'
          html += `
            <div class="bed-item ${cls}">
              <span class="bed-num">${t('bedLabel')} ${b.bed_number}</span>
              <span class="bed-guest">${b.is_occupied ? (b.guest_name || t('occupied')) : t('empty')}</span>
            </div>
          `
        })
        html += `</div>`
      }

      // Show all guests in this room
      if (room.guests && room.guests.length) {
        html += `<div class="divider"></div>`
        room.guests.forEach(g => {
          html += `
            <div class="card" style="margin-bottom:0.5rem;padding:0.75rem">
              <p><strong>${g.name}</strong> · ${g.contact || '—'}</p>
              <p style="font-size:0.82rem;color:var(--text-muted)">${t('colCheckin')}: ${fmtDate(g.check_in_date)}</p>
              <div style="display:flex;gap:0.5rem;margin-top:0.5rem">
                <button class="btn btn-sm btn-warning" onclick="closeModal('room-detail-modal');startCheckout(${g.id})">${t('btnCheckoutShort')}</button>
                <button class="btn btn-sm btn-outline" onclick="closeModal('room-detail-modal');navigate('extras')">${t('btnAddExtra')}</button>
              </div>
            </div>
          `
        })
      }

      if (room.status !== 'occupied') {
        html += `<div style="margin-top:1rem">
          <button class="btn btn-primary btn-full" onclick="closeModal('room-detail-modal');navigate('checkin')">${t('checkinGuestHere')}</button>
        </div>`
      }
    } else {
      // Attach room
      if (room.status === 'occupied' && room.guest) {
        const g = room.guest
        html += `
          <p style="margin-top:0.5rem"><strong>${t('statusLabel')}:</strong> <span class="badge badge-danger">${t('occupied')}</span></p>
          <div class="divider"></div>
          <p><strong>${t('colGuest')}:</strong> ${g.name}</p>
          <p><strong>${t('labelContact')}:</strong> ${g.contact || '—'}</p>
          <p><strong>${t('colCheckin')}:</strong> ${fmtDate(g.check_in_date)}</p>
          <p><strong>${t('labelCheckoutDate')}:</strong> ${g.expected_checkout ? fmtDate(g.expected_checkout) : `<span style="color:var(--text-muted)">${t('openEnded')}</span>`}</p>

          <div class="divider"></div>
          <div class="form-group" style="margin-bottom:0.75rem">
            <label class="form-label">${t('updateExpectedCheckout')}</label>
            <div style="display:flex;gap:0.5rem">
              <input type="date" id="modal-update-checkout" class="form-input" value="${g.expected_checkout || ''}" />
              <button class="btn btn-sm btn-primary" onclick="updateGuestCheckout(${g.id})">${t('btnUpdate')}</button>
            </div>
          </div>

          <div style="display:flex;gap:0.75rem">
            <button class="btn btn-warning btn-full" onclick="closeModal('room-detail-modal');startCheckout(${g.id})">${t('btnCheckoutShort')}</button>
            <button class="btn btn-outline btn-full" onclick="closeModal('room-detail-modal');navigate('meals')">${t('btnLogMeal')}</button>
          </div>
        `
      } else {
        html += `
          <p style="margin-top:0.5rem"><strong>${t('statusLabel')}:</strong> <span class="badge badge-success">${t('vacant')}</span></p>
          <div style="margin-top:1rem">
            <button class="btn btn-primary btn-full" onclick="closeModal('room-detail-modal');navigate('checkin')">${t('checkinGuestHere')}</button>
          </div>
        `
      }
    }

    body.innerHTML = html
    openModal('room-detail-modal')
  } catch (e) { toast(e.message, 'error') }
}


async function updateGuestCheckout(guestId) {
  const dateVal = document.getElementById('modal-update-checkout').value
  if (!dateVal) return
  try {
    await API.updateGuest(guestId, { expected_checkout: dateVal })
    toast(t('guestUpdated'), 'success')
    closeModal('room-detail-modal')
    const activeNav = document.querySelector('.nav-item.active')
    if (activeNav) navigate(activeNav.dataset.view)
  } catch (e) { toast(e.message, 'error') }
}
