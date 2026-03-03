/* ═══════════════════════════════════════════════════════════════════
   Settings View — Language, PINs, Prices, Rooms, Extra Items
   ═══════════════════════════════════════════════════════════════════ */
'use strict'

/* ── Inline SVG Flags ──────────────────────────────────────────── */
const FLAG_GB = `<svg viewBox="0 0 60 40" class="flag-svg"><rect width="60" height="40" fill="#012169"/>
<path d="M0 0L60 40M60 0L0 40" stroke="#fff" stroke-width="7"/>
<path d="M0 0L60 40M60 0L0 40" stroke="#C8102E" stroke-width="4"/>
<path d="M30 0V40M0 20H60" stroke="#fff" stroke-width="12"/>
<path d="M30 0V40M0 20H60" stroke="#C8102E" stroke-width="7"/>
</svg>`

const FLAG_NP = `<svg viewBox="0 0 50 60" class="flag-svg flag-np"><defs>
<clipPath id="np-clip"><path d="M0 0L50 20L20 30L50 50L0 60Z"/></clipPath>
</defs>
<rect width="50" height="60" fill="transparent"/>
<g clip-path="url(#np-clip)">
<rect width="50" height="60" fill="#DC143C"/>
<path d="M0 0L50 20L20 30L50 50L0 60Z" fill="#DC143C" stroke="#003893" stroke-width="4" stroke-linejoin="miter"/>
</g>
<circle cx="18" cy="17" r="5" fill="#fff"/>
<circle cx="18" cy="42" r="4" fill="#fff"/>
</svg>`


registerView('settings', async () => {
  const saved = localStorage.getItem('gh_server_url') || 'http://localhost:5000'
  document.getElementById('settings-server-url').value = saved

  // Inject flag HTML into the lang cards
  document.querySelectorAll('.lang-card').forEach(card => {
    const flagEl = card.querySelector('.lang-flag')
    if (card.dataset.lang === 'en') flagEl.innerHTML = FLAG_GB
    if (card.dataset.lang === 'ne') flagEl.innerHTML = FLAG_NP
  })

  // Owner-only sections
  if (isOwner()) {
    await loadSettingsPrices()
    await loadSettingsPins()
    await loadSettingsRooms()
    await loadSettingsExtraItems()
  }

  applyRoleVisibility()
  applyTranslations()
})


function saveSettings() {
  const url = document.getElementById('settings-server-url').value.trim()
  if (url) localStorage.setItem('gh_server_url', url)
  toast(t('settingsSaved'), 'success')
}


/* ═══════════════════════════════════════════════════════════════════
   Owner: PIN Management
   ═══════════════════════════════════════════════════════════════════ */
async function loadSettingsPins() {
  try {
    const settings = await API.getSettings()
    document.getElementById('settings-owner-pin').value = settings.owner_pin || '0000'
    document.getElementById('settings-staff-pin').value = settings.staff_pin || '1234'
  } catch (e) {}
}

async function savePins() {
  const ownerPin = document.getElementById('settings-owner-pin').value.trim()
  const staffPin = document.getElementById('settings-staff-pin').value.trim()
  if (!ownerPin || !staffPin) { toast(t('pinRequired'), 'error'); return }
  try {
    await API.updateSettings({ owner_pin: ownerPin, staff_pin: staffPin })
    toast(t('pinsSaved'), 'success')
  } catch (e) { toast(e.message, 'error') }
}


/* ═══════════════════════════════════════════════════════════════════
   Owner: Price Management
   ═══════════════════════════════════════════════════════════════════ */
async function loadSettingsPrices() {
  try {
    const prices = await API.getPrices()
    document.getElementById('settings-attach-rate').value = prices.attach_rate
    document.getElementById('settings-bed-rate').value = prices.bed_rate
    document.getElementById('settings-meal-veg').value = prices.meal_veg
    document.getElementById('settings-meal-egg').value = prices.meal_egg
    document.getElementById('settings-meal-chicken').value = prices.meal_chicken
  } catch (e) {}
}

async function savePrices() {
  try {
    await API.updateSettings({
      attach_rate:  document.getElementById('settings-attach-rate').value,
      bed_rate:     document.getElementById('settings-bed-rate').value,
      meal_veg:     document.getElementById('settings-meal-veg').value,
      meal_egg:     document.getElementById('settings-meal-egg').value,
      meal_chicken: document.getElementById('settings-meal-chicken').value,
    })
    toast(t('pricesSaved'), 'success')
  } catch (e) { toast(e.message, 'error') }
}


/* ═══════════════════════════════════════════════════════════════════
   Owner: Room Management
   ═══════════════════════════════════════════════════════════════════ */
async function loadSettingsRooms() {
  const el = document.getElementById('settings-rooms-list')
  if (!el) return
  try {
    const rooms = await API.getRooms()
    el.innerHTML = `
      <div class="table-wrap"><table>
        <thead><tr>
          <th>#</th><th>${t('roomType')}</th><th>${t('roomCategory')}</th>
          <th>${t('rateLabel')}</th><th>${t('labelBeds')}</th><th></th>
        </tr></thead>
        <tbody>${rooms.map(r => `
          <tr>
            <td><strong>${r.room_number}</strong></td>
            <td>${r.room_type}</td>
            <td>${r.category === 'common' ? t('roomCommon') : t('roomAttach')}</td>
            <td>${fmtMoney(r.price_per_night)}</td>
            <td>${r.category === 'common' ? r.total_beds : '—'}</td>
            <td>
              <button class="btn btn-sm btn-danger" onclick="deleteSettingsRoom(${r.id})">${t('btnDelete')}</button>
            </td>
          </tr>
        `).join('')}</tbody>
      </table></div>
    `
  } catch (e) {}
}


function showAddRoomForm() {
  const el = document.getElementById('add-room-form')
  el.style.display = el.style.display === 'none' ? '' : 'none'
}

function onAddRoomCategoryChange() {
  const cat = document.getElementById('add-room-category').value
  document.getElementById('add-room-beds-group').style.display = cat === 'common' ? '' : 'none'
}

async function submitAddRoom(e) {
  e.preventDefault()
  const btn = e.submitter; btn.disabled = true
  try {
    await API.addRoom({
      room_number: document.getElementById('add-room-number').value.trim(),
      room_type: document.getElementById('add-room-type').value,
      category: document.getElementById('add-room-category').value,
      price_per_night: parseFloat(document.getElementById('add-room-price').value),
      total_beds: parseInt(document.getElementById('add-room-beds').value || '1'),
    })
    toast(t('roomAdded'), 'success')
    e.target.reset()
    document.getElementById('add-room-form').style.display = 'none'
    await loadSettingsRooms()
  } catch (e) { toast(e.message, 'error') }
  finally { btn.disabled = false }
}

async function deleteSettingsRoom(roomId) {
  if (!confirm(t('deleteRoomConfirm'))) return
  try {
    await API.deleteRoom(roomId)
    toast(t('roomDeleted'), 'info')
    await loadSettingsRooms()
  } catch (e) { toast(e.message, 'error') }
}


/* ═══════════════════════════════════════════════════════════════════
   Owner: Extra Items Management
   ═══════════════════════════════════════════════════════════════════ */
async function loadSettingsExtraItems() {
  const el = document.getElementById('settings-extras-list')
  if (!el) return
  try {
    const items = await API.getExtraItems()
    if (!items.length) {
      el.innerHTML = emptyHTML('🏷️', t('noExtraItems'))
      return
    }
    el.innerHTML = `
      <div class="table-wrap"><table>
        <thead><tr><th>${t('extrasItem')}</th><th>${t('extrasDefaultPrice')}</th><th></th></tr></thead>
        <tbody>${items.map(i => `
          <tr>
            <td>${i.name}</td>
            <td>${fmtMoney(i.default_price)}</td>
            <td><button class="btn btn-sm btn-danger" onclick="deleteSettingsExtra(${i.id})">${t('btnDelete')}</button></td>
          </tr>
        `).join('')}</tbody>
      </table></div>
    `
  } catch (e) {}
}

async function submitAddExtraItem(e) {
  e.preventDefault()
  const btn = e.submitter; btn.disabled = true
  try {
    await API.addExtraItem({
      name: document.getElementById('add-extra-name').value.trim(),
      default_price: parseFloat(document.getElementById('add-extra-price').value),
    })
    toast(t('extraItemAdded'), 'success')
    e.target.reset()
    await loadSettingsExtraItems()
  } catch (e) { toast(e.message, 'error') }
  finally { btn.disabled = false }
}

async function deleteSettingsExtra(itemId) {
  if (!confirm(t('deleteExtraConfirm'))) return
  try {
    await API.deleteExtraItem(itemId)
    toast(t('extraItemDeleted'), 'info')
    await loadSettingsExtraItems()
  } catch (e) { toast(e.message, 'error') }
}
