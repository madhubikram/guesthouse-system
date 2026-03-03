/* ═══════════════════════════════════════════════════════════════════
   Auth — Login Screen & Role Management
   ═══════════════════════════════════════════════════════════════════ */
'use strict'

/* ── Role helpers ──────────────────────────────────────────────────── */
function getRole()     { return localStorage.getItem('gh_role') || '' }
function isOwner()     { return getRole() === 'owner' }
function isStaff()     { return getRole() === 'staff' }
function isLoggedIn()  { return !!getRole() }

function setRole(role) {
  localStorage.setItem('gh_role', role)
  applyRoleVisibility()
}

function logout() {
  localStorage.removeItem('gh_role')
  showLoginScreen()
}


/* ── Nav visibility based on role ──────────────────────────────────── */
function applyRoleVisibility() {
  const role = getRole()
  document.querySelectorAll('.nav-item').forEach(item => {
    const view = item.dataset.view
    // Staff can't see: revenue, settings (full)
    if (role === 'staff' && (view === 'revenue')) {
      item.style.display = 'none'
    } else {
      item.style.display = ''
    }
  })

  // Show/hide owner-only sections in settings
  document.querySelectorAll('.owner-only').forEach(el => {
    el.style.display = role === 'owner' ? '' : 'none'
  })

  // Show logout button
  const logoutBtn = document.getElementById('logout-btn')
  if (logoutBtn) logoutBtn.style.display = role ? '' : 'none'
}


/* ── Login screen ──────────────────────────────────────────────────── */
function showLoginScreen() {
  document.getElementById('app-layout').style.display = 'none'
  const loginEl = document.getElementById('login-screen')
  loginEl.style.display = 'flex'
  loginEl.innerHTML = `
    <div class="login-card">
      <div class="login-logo">🏠</div>
      <h2 data-i18n="appName">${t('appName')}</h2>
      <p class="login-sub" data-i18n="appSub">${t('appSub')}</p>
      <div class="login-divider"></div>
      <label class="form-label" data-i18n="loginPinLabel">${t('loginPinLabel')}</label>
      <input type="password" id="login-pin" class="form-input login-pin-input"
             maxlength="6" inputmode="numeric" pattern="[0-9]*"
             placeholder="••••" autofocus />
      <div id="login-error" class="login-error"></div>
      <button class="btn btn-primary btn-full login-btn" onclick="doLogin()"
              data-i18n="loginBtn">${t('loginBtn')}</button>
    </div>
  `
  // Enter key
  document.getElementById('login-pin').addEventListener('keydown', e => {
    if (e.key === 'Enter') doLogin()
  })
  applyTranslations()
}


async function doLogin() {
  const pin = document.getElementById('login-pin').value.trim()
  const errEl = document.getElementById('login-error')
  if (!pin) { errEl.textContent = t('loginPinRequired'); return }

  try {
    const res = await API.login({ pin })
    setRole(res.role)
    document.getElementById('login-screen').style.display = 'none'
    document.getElementById('app-layout').style.display = ''
    navigate('dashboard')
    toast(`${t('loginWelcome')} (${res.role === 'owner' ? t('roleOwner') : t('roleStaff')})`, 'success')
  } catch (e) {
    errEl.textContent = t('loginInvalidPin')
    document.getElementById('login-pin').value = ''
    document.getElementById('login-pin').focus()
  }
}
