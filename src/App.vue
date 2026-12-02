<script setup>
import { computed, ref, onMounted, onUnmounted, watch } from 'vue'
import { initialEmployees, initialStations, initialLogs, statusLabels } from './data'
import EntryScreen from './views/EntryScreen.vue'
import DashboardView from './views/DashboardView.vue'
import LogsView from './views/LogsView.vue'
import EmployeesView from './views/EmployeesView.vue'
import SettingsView from './views/SettingsView.vue'
import QRMappingView from './views/QRMappingView.vue'
import QrModal from './components/QrModal.vue'
import ExtrasView from './views/ExtrasView.vue'
import AdminAccountsView from './views/AdminAccountsView.vue'
import { initialAdminAccounts } from './adminAccounts'

const employees = ref(initialEmployees.map(x => ({ ...x })))
const stations = ref(initialStations.map(x => ({ ...x })))
const logs = ref(initialLogs.map(x => ({ ...x })))
const cardSuspensions = ref({})
const adminAccounts = ref(initialAdminAccounts.map(account => ({ ...account })))
const currentAdminId = ref('ADMIN-001')
const mode = ref('')
const currentUser = ref(null)
const activePage = ref('dashboard')
const settingsSubpage = ref('')
const qrStation = ref(null)
const qrPurpose = ref('employee')
const suspendEmployeeId = ref('')
const inactivitySettings = ref({ enabled: true, idleMinutes: 5, warningSeconds: 30 })
const qrDisplaySeconds = ref(40)
const currentDateTime = ref(new Date())
const employeeStationStats = computed(() => ({
  total: stations.value.length,
  charging: stations.value.filter(station => station.status === 'charging').length,
  available: stations.value.filter(station => station.status === 'available').length,
  fault: stations.value.filter(station => station.status === 'fault').length
}))
const formattedCurrentDateTime = computed(() => new Intl.DateTimeFormat('zh-TW', {
  year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
}).format(currentDateTime.value))
const vehicleOccupancyMinutes = ref(60)
const systemSettings = computed(() => ({
  ...inactivitySettings.value,
  qrDisplaySeconds: qrDisplaySeconds.value,
  vehicleOccupancyMinutes: vehicleOccupancyMinutes.value
}))
const showInactivityWarning = ref(false)
const inactivityCountdown = ref(30)
const inactivityRemaining = ref(300)
let inactivityDeadline = null
let inactivityTimer = null
let warningTimer = null
let countdownTimer = null
let displayCountdownTimer = null
let currentDateTimeTimer = null

const navItems = [
  { id: 'dashboard', label: '設備狀態管理', icon: '▦' },
  { id: 'logs', label: '設備使用紀錄', icon: '≡' },
  { id: 'reports', label: '統計報表', icon: '▥' },
  { id: 'employees', label: '卡片管理', icon: '♙' },
  { id: 'admin-accounts', label: '管理者帳號管理', icon: '♧' },
  { id: 'points', label: '員工積點（暫定功能）', icon: '★' },
  { id: 'settings', label: '系統設定', icon: '⚙' }
]

const pageTitle = computed(() => ({
  dashboard: '設備狀態管理',
  logs: '設備使用紀錄',
  employees: '卡片管理',
  'admin-accounts': '管理者帳號管理'
}[activePage.value] || navItems.find(x => x.id === activePage.value)?.label || '設備總覽'))

function clearInactivityTimers() {
  clearTimeout(inactivityTimer)
  clearTimeout(warningTimer)
  clearInterval(countdownTimer)
  inactivityTimer = null
  warningTimer = null
  countdownTimer = null
  clearInterval(displayCountdownTimer)
  displayCountdownTimer = null
}
function formatRemaining(seconds) {
  const safe = Math.max(0, Number(seconds) || 0)
  const minutes = Math.floor(safe / 60).toString().padStart(2, '0')
  const secs = Math.floor(safe % 60).toString().padStart(2, '0')
  return `${minutes}:${secs}`
}
function closeInactivityWarning() {
  showInactivityWarning.value = false
  clearInterval(countdownTimer)
  countdownTimer = null
}
function startInactivityCountdown() {
  showInactivityWarning.value = true
  inactivityCountdown.value = Math.max(5, Number(inactivitySettings.value.warningSeconds) || 30)
  clearInterval(countdownTimer)
  countdownTimer = setInterval(() => {
    inactivityCountdown.value -= 1
    if (inactivityCountdown.value <= 0) {
      clearInactivityTimers()
      showInactivityWarning.value = false
      logout()
    }
  }, 1000)
}
function resetInactivityTimer() {
  if (!currentUser.value || !inactivitySettings.value.enabled || showInactivityWarning.value) return
  clearTimeout(inactivityTimer)
  clearTimeout(warningTimer)
  const idleSeconds = Math.max(1, Number(inactivitySettings.value.idleMinutes) || 5) * 60
  inactivityRemaining.value = idleSeconds
  inactivityDeadline = Date.now() + idleSeconds * 1000
  clearInterval(displayCountdownTimer)
  displayCountdownTimer = setInterval(() => {
    if (!currentUser.value || showInactivityWarning.value) return
    inactivityRemaining.value = Math.max(0, Math.ceil((inactivityDeadline - Date.now()) / 1000))
  }, 250)
  inactivityTimer = setTimeout(startInactivityCountdown, idleSeconds * 1000)
}
function continueUsing() {
  closeInactivityWarning()
  resetInactivityTimer()
}
function saveSystemSettings(payload) {
  const clean = {
    enabled: !!payload.enabled,
    idleMinutes: Math.min(120, Math.max(1, Number(payload.idleMinutes) || 5)),
    warningSeconds: Math.min(120, Math.max(5, Number(payload.warningSeconds) || 30)),
    qrDisplaySeconds: [30,40,60,90].includes(Number(payload.qrDisplaySeconds)) ? Number(payload.qrDisplaySeconds) : 40,
    vehicleOccupancyMinutes: [30,60,90,120,180].includes(Number(payload.vehicleOccupancyMinutes)) ? Number(payload.vehicleOccupancyMinutes) : 60
  }
  inactivitySettings.value = {
    enabled: clean.enabled,
    idleMinutes: clean.idleMinutes,
    warningSeconds: clean.warningSeconds
  }
  qrDisplaySeconds.value = clean.qrDisplaySeconds
  vehicleOccupancyMinutes.value = clean.vehicleOccupancyMinutes
  try {
    localStorage.setItem('safc-system-settings', JSON.stringify(clean))
    localStorage.setItem('safc-inactivity-settings', JSON.stringify(inactivitySettings.value))
  } catch {}
  if (currentUser.value) resetInactivityTimer()
}
const activityEvents = ['pointerdown','keydown','touchstart','click']
onMounted(() => {
  currentDateTimeTimer = setInterval(() => { currentDateTime.value = new Date() }, 1000)
  try {
    const savedSystem = JSON.parse(localStorage.getItem('safc-system-settings') || 'null')
    if (savedSystem) {
      inactivitySettings.value = {
        enabled: savedSystem.enabled ?? inactivitySettings.value.enabled,
        idleMinutes: savedSystem.idleMinutes ?? inactivitySettings.value.idleMinutes,
        warningSeconds: savedSystem.warningSeconds ?? inactivitySettings.value.warningSeconds
      }
      qrDisplaySeconds.value = Number(savedSystem.qrDisplaySeconds) || 40
      vehicleOccupancyMinutes.value = Number(savedSystem.vehicleOccupancyMinutes) || 60
    } else {
      const saved = JSON.parse(localStorage.getItem('safc-inactivity-settings') || 'null')
      if (saved) inactivitySettings.value = { ...inactivitySettings.value, ...saved }
    }
  } catch {}
  activityEvents.forEach(event => window.addEventListener(event, resetInactivityTimer, { passive: true }))
})
onUnmounted(() => {
  clearInactivityTimers()
  clearInterval(currentDateTimeTimer)
  activityEvents.forEach(event => window.removeEventListener(event, resetInactivityTimer))
})
watch(currentUser, user => {
  if (user) resetInactivityTimer()
  else { clearInactivityTimers(); showInactivityWarning.value = false; inactivityRemaining.value = 0 }
})
watch(() => inactivitySettings.value.enabled, enabled => {
  if (!enabled) { clearInactivityTimers(); showInactivityWarning.value = false }
  else if (currentUser.value) resetInactivityTimer()
})

function authenticate(uid) {
  const suspension = cardSuspensions.value[uid]
  const now = Date.now()
  if (suspension && now >= new Date(suspension.start).getTime() && now <= new Date(suspension.end).getTime()) {
    return { ok: false, message: '此卡片目前停用中，請於停用期限結束後再使用。' }
  }
  const person = employees.value.find(e => e.uid === uid && e.active)
  if (!person) return { ok: false, message: '卡片未授權、尚未綁定或已停用，請確認後再試。' }
  if (mode.value === 'manage' && person.role !== '管理者') {
    return { ok: false, message: '此卡片沒有管理者權限，無法進入管理後台。' }
  }
  currentUser.value = person
  if (mode.value === 'manage') activePage.value = 'dashboard'
  return { ok: true }
}
function enterManagementDemo() {
  mode.value = 'manage'
  currentUser.value = employees.value.find(employee => employee.role === '管理者' && employee.active)
    || { id: 'DEMO-ADMIN', name: '展示管理者', dept: '管理部', role: '管理者', active: true }
  activePage.value = 'dashboard'
}
function toggleEmployeeRole(id) {
  const employee = employees.value.find(e => e.id === id)
  if (!employee) return
  if (employee.role === '管理者' && employees.value.filter(e => e.role === '管理者' && e.active).length <= 1) return alert('系統至少需保留一位啟用中的管理者。')
  employee.role = employee.role === '管理者' ? '一般員工' : '管理者'
}
function toggleEmployeeActive(id) {
  const employee = employees.value.find(e => e.id === id)
  if (!employee) return
  if (employee.active && employee.role === '管理者' && employees.value.filter(e => e.role === '管理者' && e.active).length <= 1) return alert('系統至少需保留一位啟用中的管理者。')
  employee.active = !employee.active
}
function updateStationQr(id, url) { const station = stations.value.find(s => s.id === id); if (station) station.qrUrl = url }
function logout() {
  currentUser.value = null
  mode.value = ''
  activePage.value = 'dashboard'
  settingsSubpage.value = ''
  qrStation.value = null
}
function openQr(station, purpose = 'admin') {
  qrStation.value = station
  qrPurpose.value = purpose
  if (purpose === 'employee' && currentUser.value) {
    const now = new Date()
    const date = now.toISOString().slice(0, 10)
    const time = now.toLocaleTimeString('zh-TW', { hour12: false })
    logs.value.unshift({
      id: Date.now(), date, emp: currentUser.value.id, name: currentUser.value.name,
      dept: currentUser.value.dept, station: station.id, qrTime: time,
      start: '待偵測', end: '待偵測', duration: '待偵測', status: '僅發放 QR', kwh: '待硬體確認'
    })
  }
}
function closeQr() { qrStation.value = null }

function addEmployee(employee) {
  employees.value.push({ ...employee, active: true, role: employee.role || '一般員工' })
}
function toggleEmployee(id) {
  const employee = employees.value.find(e => e.id === id)
  if (employee) employee.active = !employee.active
}
function clearSuspendTarget() {
  suspendEmployeeId.value = ''
}
function updateEmployeeCard(id, uid, name, dept) {
  let employee = employees.value.find(e => e.id === id)
  if (!employee && uid) {
    employee = { id, name, dept, uid, role: '一般員工', active: true }
    employees.value.push(employee)
    return
  }
  if (employee) {
    if (name) employee.name = name
    if (dept) employee.dept = dept
    employee.uid = uid
  }
}
function setCardSuspension(uid, suspension) {
  if (suspension) cardSuspensions.value[uid] = suspension
  else delete cardSuspensions.value[uid]
}
function addAdminAccount(account) {
  adminAccounts.value.push({ ...account, id: `ADMIN-${Date.now()}`, createdAt: new Date().toISOString() })
  alert('管理者新增成功。')
}
function updateAdminAccount(payload) {
  const account = adminAccounts.value.find(item => item.id === payload.id)
  if (account) Object.assign(account, payload)
  alert('管理者資料已更新。')
}
function deleteAdminAccount(id) {
  if (id === currentAdminId.value || adminAccounts.value.length <= 1) return
  adminAccounts.value = adminAccounts.value.filter(account => account.id !== id)
  alert('管理者已刪除。')
}
function importEmployees(rows) {
  const next = rows.map(row => ({
    id: String(row.id || '').trim(), name: String(row.name || '').trim(), dept: row.dept || '未設定',
    uid: String(row.uid || '').trim(), role: row.role || '一般員工', active: true,
    cardStatus: row.cardStatus || (row.uid ? '使用中' : '未綁定'),
    suspendStart: row.suspendStart || '', suspendEnd: row.suspendEnd || '', importReason: row.reason || ''
  })).filter(e => e.id && e.name)
  const ids = new Set(next.map(e => e.id))
  if (ids.size !== next.length) { alert('匯入失敗：員工編號重複'); return { added:0, updated:0, skipped:rows.length } }
  const uids = next.map(e=>e.uid).filter(Boolean)
  if (new Set(uids).size !== uids.length) { alert('匯入失敗：RFID UID 重複'); return { added:0, updated:0, skipped:rows.length } }
  employees.value = next
  return { added: next.length, updated: 0, skipped: 0 }
}

function exportLogs(rows) {
  const header = ['日期','員工編號','員工姓名','部門','設備編號','QR Code 顯示時間','電流開始時間','電流結束時間','使用時間','狀態']
  const data = rows.map(l => [l.date,l.emp,l.name,l.dept,l.station,l.qrTime,l.start,l.end,l.duration,l.status])
  downloadCsv('充電使用紀錄.csv', [header, ...data])
}
function exportEmployees() {
  const header = ['員工編號','員工姓名','部門','卡片 UID','角色','狀態']
  const data = employees.value.map(e => [e.id,e.name,e.dept,e.uid,e.role,e.active ? '啟用' : '停用'])
  downloadCsv('員工卡片資料.csv', [header, ...data])
}
function importEmployeeFile(rows) {
  return importEmployees(rows)
}
function downloadTemplate() {
  downloadCsv('員工卡片匯入範本_請以Excel編輯.csv', [
    ['員工編號','員工姓名','部門','RFID UID','管理者權限','卡片狀態','停用開始日','停用結束日','本次異動說明'],
    ['E009','測試員工','資訊部','A0012353','N','使用中','','','新進員工，首次配發卡片'],
    ['','','','A0012356','N','未綁定','','','離職員工繳回卡片，轉為未綁定']
  ])
}

function downloadCsv(filename, rows) {
  const csv = '\ufeff' + rows.map(row => row.map(v => `"${String(v ?? '').replaceAll('"','""')}"`).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <EntryScreen v-if="!currentUser" :employees="employees" @choose="mode = $event" @authenticate="authenticate" @manage-demo="enterManagementDemo" @back="mode = ''" />
  <div v-else-if="mode === 'charge'" class="employee-shell">
    <header class="employee-dashboard-header">
      <div class="employee-dashboard-brand">
        <div class="employee-dashboard-brand-icon" aria-hidden="true">
          <svg viewBox="0 0 48 48" fill="none"><path d="M16 7v9m16-9v9M13 16h22v6a11 11 0 0 1-22 0v-6Zm11 17v9" /></svg>
        </div>
        <div class="employee-dashboard-title">
          <h1>電動車充電樁中央監控看板</h1>
          <div class="employee-dashboard-subtitle"><span class="employee-dashboard-eyebrow"><span class="employee-live-dot"></span> LIVE</span><p>{{ formattedCurrentDateTime }}</p></div>
        </div>
      </div>
      <div class="employee-dashboard-account">
        <div class="employee-account-identity"><strong>{{ currentUser.name }}</strong><span>{{ currentUser.id }}</span></div>
        <span v-if="inactivitySettings.enabled" class="idle-clock" title="閒置自動登出倒數"><span class="idle-clock-dot"></span>{{ formatRemaining(showInactivityWarning ? inactivityCountdown : inactivityRemaining) }}</span>
        <button class="btn btn-light" @click="logout">登出</button>
      </div>
      <div class="employee-dashboard-stats" aria-label="充電設備狀態統計">
        <div class="employee-dashboard-stat"><span>設備總數</span><strong>{{ employeeStationStats.total }}</strong></div>
        <div class="employee-dashboard-stat is-charging"><span>使用中</span><strong>{{ employeeStationStats.charging }}</strong></div>
        <div class="employee-dashboard-stat is-available"><span>可使用</span><strong>{{ employeeStationStats.available }}</strong></div>
        <div class="employee-dashboard-stat is-fault"><span>故障異常</span><strong>{{ employeeStationStats.fault }}</strong></div>
      </div>
    </header>
    <div class="station-grid employee-grid">
      <article v-for="station in stations" :key="station.id" class="station-card selectable-station employee-station-card" :class="[`station-state-${station.status}`, { disabled: station.status !== 'available' }]">
        <div class="station-top"><strong>{{ station.id }}</strong><span class="status employee-station-status" :class="station.status">
          <svg v-if="station.status==='available'" viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/><path d="m6.5 10 2.2 2.2 4.8-5"/></svg>
          <svg v-else-if="station.status==='charging'" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m11.3 2.5-6 8h4.5l-1.1 7 6-9h-4.5l1.1-6Z"/></svg>
          <svg v-else-if="station.status==='fault'" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 2.5 18 17H2L10 2.5Z"/><path d="M10 7v4m0 3h.01"/></svg>
          <svg v-else-if="station.status==='maintenance'" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M12 3a5 5 0 0 0-6 6l-4 4a2.1 2.1 0 0 0 3 3l4-4a5 5 0 0 0 6-6l-3 3-3-3 3-3Z"/></svg>
          <svg v-else viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3 7a11 11 0 0 1 14 0M5.5 10a7 7 0 0 1 9 0M8 13a3 3 0 0 1 4 0M10 16h.01M2.5 2.5l15 15"/></svg>
          {{ statusLabels[station.status] }}
        </span></div>
        <div class="station-charge-icon" :class="`station-charge-icon-${station.status}`" aria-hidden="true">
          <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
            <template v-if="station.status==='available'"><circle cx="24" cy="24" r="17"/><path d="m16 24 5 5 11-11"/></template>
            <template v-else-if="station.status==='charging'"><path d="M16 5v10M32 5v10M13 15h22v6a11 11 0 0 1-22 0v-6ZM24 32v11"/><path d="m26 17-7 10h6l-3 7 10-12h-7l2-5Z"/></template>
            <template v-else-if="station.status==='fault'"><path d="M24 5 44 41H4L24 5Z"/><path d="M24 17v11m0 6h.02"/></template>
            <template v-else-if="station.status==='maintenance'"><path d="M28 8a11 11 0 0 0-13 14L5 32a5 5 0 0 0 7 7l10-10A11 11 0 0 0 36 16l-7 7-7-7 6-8Z"/></template>
            <template v-else><path d="M8 18a24 24 0 0 1 32 0M13 24a16 16 0 0 1 22 0M19 30a7 7 0 0 1 10 0M24 37h.02"/><path d="m7 7 34 34"/></template>
          </svg>
        </div>
        <div class="employee-station-copy">
          <strong>{{ station.status === 'available' ? '閒置待機' : station.status === 'charging' ? '充電中' : statusLabels[station.status] }}</strong>
          <small>{{ station.status === 'available' ? 'READY · 隨時可供使用' : station.status === 'charging' ? 'IN USE · 車輛已連接供電' : station.status === 'fault' ? '目前無法使用' : station.status === 'maintenance' ? '設備維護中' : '設備目前離線' }}</small>
        </div>
        <button v-if="station.status === 'available'" class="employee-station-action" type="button" @click="openQr(station, 'employee')">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v6h-6v-2"/></svg>
          取得 QR Code
        </button>
        <div v-else class="employee-station-occupancy" aria-disabled="true"><span class="employee-occupancy-dot"></span>{{ station.status === 'charging' ? '機台占用中' : '目前無法使用' }}</div>
      </article>
    </div>
  </div>
  <div v-else class="admin-layout">
    <aside class="sidebar">
      <div class="brand"><div class="brand-mark">⚡</div><div><strong>充電管理中控台</strong></div></div>
      <nav class="nav-list">
        <button v-for="item in navItems" :key="item.id" :class="{ active: activePage === item.id }" @click="activePage = item.id">
          <span class="nav-icon">{{ item.icon }}</span>{{ item.label }}
        </button>
      </nav>
      <div class="sidebar-bottom">
        <div class="sidebar-foot">離線模式・本機資料示意<br>設備狀態為展示用模擬資料</div>
      </div>
    </aside>
    <main class="main-area">
        <header class="topbar">
        <div><h1>{{ pageTitle }}</h1></div>
        <div class="account-actions admin-account-actions"><span class="account-name">{{ currentUser.name }}（管理者）</span><span v-if="inactivitySettings.enabled" class="idle-clock" title="閒置自動登出倒數"><span class="idle-clock-dot"></span>{{ formatRemaining(showInactivityWarning ? inactivityCountdown : inactivityRemaining) }}</span><button class="btn btn-light" @click="logout">登出</button></div>
      </header>
      <div v-if="activePage==='settings' && settingsSubpage==='announcements'" class="subpage-back"><button class="btn btn-outline" @click="settingsSubpage=''">← 返回系統設定</button></div>
      <ExtrasView v-if="['dashboard','reports','points'].includes(activePage) || (activePage==='settings' && settingsSubpage==='announcements')" :page="activePage === 'dashboard' ? 'equipment' : activePage === 'points' ? 'points' : (settingsSubpage==='announcements' ? 'announcements' : 'reports')" :stations="stations" :logs="logs" :operator="currentUser?.name || '管理者'" />
      <LogsView v-else-if="activePage === 'logs'" :logs="logs" @export="exportLogs" />
      <EmployeesView v-else-if="activePage === 'employees'" :employees="employees" :suspensions="cardSuspensions" :operator="currentUser?.name || '管理者'" :suspend-employee-id="suspendEmployeeId" @bind-card="updateEmployeeCard" @set-suspension="setCardSuspension" @clear-suspend-target="clearSuspendTarget" />
      <AdminAccountsView v-else-if="activePage === 'admin-accounts'" :accounts="adminAccounts" :current-admin-id="currentAdminId" @create="addAdminAccount" @update="updateAdminAccount" @delete="deleteAdminAccount" />
      <div v-else-if="activePage === 'settings' && settingsSubpage === 'qr'"><div class="subpage-back"><button class="btn btn-outline" @click="settingsSubpage = ''">← 返回系統設定</button></div><QRMappingView :stations="stations" @update-qr="updateStationQr" @back="settingsSubpage = ''" /></div>
      <SettingsView v-else-if="activePage === 'settings' && !settingsSubpage" :system-settings="systemSettings" @save-settings="saveSystemSettings" @open-qr="settingsSubpage = 'qr'" @open-announcements="settingsSubpage = 'announcements'" />
    </main>
  </div>
  <QrModal v-if="qrStation" :station="qrStation" :purpose="qrPurpose" :display-seconds="qrDisplaySeconds" @close="closeQr" />
  <div v-if="showInactivityWarning" class="inactivity-overlay" role="dialog" aria-modal="true" aria-labelledby="inactivity-title">
    <section class="inactivity-dialog"><div class="inactivity-symbol">⏱</div><h2 id="inactivity-title">即將自動登出</h2><p>系統偵測到一段時間沒有操作，請確認是否繼續使用。</p><div class="inactivity-countdown"><strong>{{ inactivityCountdown }}</strong><span>秒後自動登出</span></div><button class="btn btn-primary inactivity-continue" @click="continueUsing">繼續使用</button></section>
  </div>
</template>
