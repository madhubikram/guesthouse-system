/* ═══════════════════════════════════════════════════════════════════
   Meals View — Dynamic Prices from Settings
   ═══════════════════════════════════════════════════════════════════ */
'use strict'

let MEAL_PRICES = { veg_dalbhat: 150, chicken_dalbhat: 250, egg_dalbhat: 200 }

registerView('meals', async () => {
  // Fetch prices from settings
  try {
    const prices = await API.getPrices()
    MEAL_PRICES = {
      veg_dalbhat:     prices.meal_veg,
      egg_dalbhat:     prices.meal_egg,
      chicken_dalbhat: prices.meal_chicken,
    }
  } catch (e) {}

  // Update meal type dropdown labels with current prices
  const typeSel = document.getElementById('meal-type')
  if (typeSel) {
    typeSel.innerHTML = `
      <option value="veg_dalbhat">🥦 ${t('mealVegName')} (${fmtMoney(MEAL_PRICES.veg_dalbhat)})</option>
      <option value="egg_dalbhat">🥚 ${t('mealEggName')} (${fmtMoney(MEAL_PRICES.egg_dalbhat)})</option>
      <option value="chicken_dalbhat">🍗 ${t('mealChickenName')} (${fmtMoney(MEAL_PRICES.chicken_dalbhat)})</option>
    `
  }

  await loadMealsGuestDropdown()
  onMealTypeChange()
  applyTranslations()
})

async function loadMealsGuestDropdown() {
  try {
    const guests = await API.getGuests()
    const sel = document.getElementById('meal-guest-sel')
    sel.innerHTML = `<option value="">${t('placeholderGuest')}</option>` +
      guests.map(g => `<option value="${g.id}">${t('roomLabel')} ${g.room_number} — ${g.name}</option>`).join('')
    document.getElementById('meal-guest-meals').innerHTML = emptyHTML('🍽️', t('selectGuestFirst'))
  } catch (e) {}
  document.getElementById('meal-date').value = today()
}

async function onMealGuestChange() {
  const guestId = document.getElementById('meal-guest-sel').value
  if (!guestId) { document.getElementById('meal-guest-meals').innerHTML = ''; return }
  await loadGuestMeals(guestId)
}

async function loadGuestMeals(guestId) {
  const el = document.getElementById('meal-guest-meals')
  el.innerHTML = loadingHTML()
  try {
    const meals = await API.getGuestMeals(guestId)
    const total = meals.reduce((s, m) => s + m.price, 0)
    if (!meals.length) { el.innerHTML = emptyHTML('🍽️', t('noMealsYet')); return }
    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.75rem">
        <strong>${t('mealHistory')}</strong>
        <span class="badge badge-primary">${t('mealTotalLabel')} ${fmtMoney(total)}</span>
      </div>
      <div class="table-wrap"><table>
        <thead><tr>
          <th>${t('labelMealDate')}</th>
          <th>${t('labelMealTime')}</th>
          <th>${t('labelMealType')}</th>
          <th>${t('labelMealPrice')}</th>
          <th></th>
        </tr></thead>
        <tbody>${meals.map(m => `
          <tr>
            <td>${fmtDate(m.meal_date)}</td>
            <td>${tMealTime(m.meal_time)}</td>
            <td>${tMeal(m.meal_type)}</td>
            <td>${fmtMoney(m.price)}</td>
            <td><button class="btn btn-sm btn-danger" onclick="deleteMealRow(${m.id},${guestId})">${t('btnDelete')}</button></td>
          </tr>
        `).join('')}</tbody>
      </table></div>
    `
  } catch (e) { el.innerHTML = emptyHTML('⚠️', t('noConnection')) }
}

function tMealTime(time) {
  const map = { breakfast: 'mealBreakfast', lunch: 'mealLunch', dinner: 'mealDinner' }
  return map[time] ? t(map[time]) : time
}

function onMealTypeChange() {
  const type = document.getElementById('meal-type').value
  document.getElementById('meal-price').value = MEAL_PRICES[type] || ''
}

async function submitMeal(e) {
  e.preventDefault()
  const guestId = document.getElementById('meal-guest-sel').value
  if (!guestId) { toast(t('errSelectGuest'), 'error'); return }
  const btn = e.submitter; btn.disabled = true
  try {
    await API.logMeal({
      guest_id:  parseInt(guestId),
      meal_type: document.getElementById('meal-type').value,
      meal_time: document.getElementById('meal-time').value,
      meal_date: document.getElementById('meal-date').value,
      price:     parseFloat(document.getElementById('meal-price').value),
    })
    toast(t('mealLogged'), 'success')
    await loadGuestMeals(guestId)
  } catch (e) { toast(e.message, 'error') }
  finally { btn.disabled = false }
}

async function deleteMealRow(mealId, guestId) {
  if (!confirm(t('deleteMealConfirm'))) return
  try {
    await API.deleteMeal(mealId)
    toast(t('mealDeleted'), 'info')
    await loadGuestMeals(guestId)
  } catch (e) { toast(e.message, 'error') }
}
