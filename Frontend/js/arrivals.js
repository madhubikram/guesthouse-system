/* ═══════════════════════════════════════════════════════════════════
   Arrivals View
   ═══════════════════════════════════════════════════════════════════ */
'use strict'

registerView('arrivals', async () => {
  await loadArrivals()
  try {
    const rooms = await API.getRooms()
    const sel = document.getElementById('arr-room')
    sel.innerHTML = `<option value="">${t('placeholderArrivalRoom')}</option>` +
      rooms.filter(r => r.status === 'vacant').map(r =>
        `<option value="${r.id}">${r.room_number} (${tRoom(r.room_type)})</option>`
      ).join('')
  } catch (e) {}
  const now = new Date(); now.setHours(14, 0, 0, 0)
  document.getElementById('arr-date').value = now.toISOString().slice(0, 16)
  applyTranslations()
})

async function loadArrivals() {
  const el = document.getElementById('arrivals-list')
  el.innerHTML = loadingHTML()
  try {
    const arrivals = await API.getArrivals()
    if (!arrivals.length) { el.innerHTML = emptyHTML('📅', t('noArrivals')); return }
    el.innerHTML = `
      <div class="table-wrap"><table>
        <thead><tr>
          <th>${t('colGuest')}</th>
          <th>${t('colContact')}</th>
          <th>${t('colRoom')}</th>
          <th>${t('labelArrivalDate')}</th>
          <th>${t('labelArrivalNotes')}</th>
          <th></th>
        </tr></thead>
        <tbody>${arrivals.map(a => `
          <tr>
            <td class="td-name">${a.guest_name}</td>
            <td>${a.contact || '—'}</td>
            <td>${a.room_number || '—'}</td>
            <td>${a.expected_arrival ? new Date(a.expected_arrival).toLocaleString('en-US',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}) : '—'}</td>
            <td style="color:var(--text-muted);font-size:0.85rem">${a.notes || '—'}</td>
            <td><button class="btn btn-sm btn-danger" onclick="deleteArrivalRow(${a.id})">${t('btnDelete')}</button></td>
          </tr>
        `).join('')}</tbody>
      </table></div>
    `
  } catch (e) { toast(e.message, 'error') }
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
    toast(t('arrivalAdded'), 'success')
    e.target.reset()
    await loadArrivals()
  } catch (e) { toast(e.message, 'error') }
  finally { btn.disabled = false }
}

async function deleteArrivalRow(id) {
  if (!confirm(t('deleteArrivalConfirm'))) return
  try {
    await API.deleteArrival(id)
    toast(t('arrivalDeleted'), 'info')
    await loadArrivals()
  } catch (e) { toast(e.message, 'error') }
}
