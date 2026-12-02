<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({
  employees: { type: Array, required: true },
  suspendEmployeeId: { type: String, default: '' },
  operator: { type: String, default: '管理者' },
  suspensions: { type: Object, default: () => ({}) }
})
const emit = defineEmits(['bind-card', 'set-suspension', 'clear-suspend-target'])

const fixedUids = ['A0012345','A0012346','A0012347','A0012348','A0012349','A0012350','A0012351','A0012352','A0012353','A0012354','A0012355']
const demoUids = Array.from({ length: 89 }, (_, index) => `DEMO-CARD-${String(index + 1).padStart(3, '0')}`)
const allUids = [...fixedUids, ...demoUids]
const bindings = ref(Object.fromEntries(props.employees.filter(employee => employee.uid).map(employee => [employee.uid, {
  id: employee.id, name: employee.name, dept: employee.dept
}])))
const now = ref(Date.now())
let clockTimer

const search = ref('')
const statusFilter = ref('全部狀態')
const page = ref(1)
const pageSize = 10
const bindingTarget = ref(null)
const bindingForm = ref({ id: '', name: '', dept: '' })
const unbindTarget = ref(null)
const unbindReason = ref('')
const unbindOtherReason = ref('')
const suspendTarget = ref(null)
const suspendStart = ref('')
const suspendEnd = ref('')
const cardTab = ref('list')
const bindingHistoryPage = ref(1)
const bindingHistory = ref([
  { id: 1, time: '2026/11/18 09:00', uid: 'A0012345', from: '未綁定', to: '王小明（E001）', reason: '初次綁定', operator: '管理者' },
  { id: 2, time: '2026/11/18 09:15', uid: 'A0012346', from: '陳小華（E002）', to: '未綁定', reason: '人員異動', operator: '管理者' }
])

const cards = computed(() => allUids.map(uid => {
  const binding = bindings.value[uid] || null
  const suspension = props.suspensions[uid] || null
  const activeSuspension = suspension && now.value >= new Date(suspension.start).getTime() && now.value <= new Date(suspension.end).getTime()
  return { uid, binding, suspension, status: !binding ? '未綁定' : activeSuspension ? '停用中' : '已綁定' }
}))
const filteredCards = computed(() => {
  const query = search.value.trim().toLowerCase()
  return cards.value.filter(card => {
    const matchesQuery = !query || [card.uid, card.binding?.id, card.binding?.name, card.binding?.dept].some(value => String(value || '').toLowerCase().includes(query))
    return matchesQuery && (statusFilter.value === '全部狀態' || card.status === statusFilter.value)
  })
})
const pageCount = computed(() => Math.max(1, Math.ceil(filteredCards.value.length / pageSize)))
const pagedCards = computed(() => filteredCards.value.slice((page.value - 1) * pageSize, page.value * pageSize))
const historyPageCount = computed(() => Math.max(1, Math.ceil(bindingHistory.value.length / pageSize)))
const pagedHistory = computed(() => bindingHistory.value.slice((bindingHistoryPage.value - 1) * pageSize, bindingHistoryPage.value * pageSize))
const boundCount = computed(() => cards.value.filter(card => card.status === '已綁定').length)
const unboundCount = computed(() => cards.value.filter(card => card.status === '未綁定').length)
const suspendedCount = computed(() => cards.value.filter(card => card.status === '停用中').length)

onMounted(() => { clockTimer = window.setInterval(() => { now.value = Date.now() }, 1000) })
onBeforeUnmount(() => window.clearInterval(clockTimer))
watch([search, statusFilter], () => { page.value = 1 })
watch(() => props.suspendEmployeeId, id => {
  if (!id) return
  const card = cards.value.find(item => item.binding?.id === id)
  if (card) openSuspend(card)
  emit('clear-suspend-target')
}, { immediate: true })

function recordChange(uid, from, to, reason) {
  bindingHistory.value.unshift({
    id: Date.now() + Math.random(),
    time: new Date().toLocaleString('zh-TW', { hour12: false }),
    uid, from: from || '未綁定', to: to || '未綁定', reason,
    operator: props.operator || '管理者'
  })
}
function changePage(next) { page.value = Math.min(pageCount.value, Math.max(1, next)) }
function changeHistoryPage(next) { bindingHistoryPage.value = Math.min(historyPageCount.value, Math.max(1, next)) }
function openBind(card) {
  bindingTarget.value = card
  bindingForm.value = { id: '', name: '', dept: '' }
}
function cancelBind() { bindingTarget.value = null }
function confirmBind() {
  const card = bindingTarget.value
  const employee = { id: bindingForm.value.id.trim(), name: bindingForm.value.name.trim(), dept: bindingForm.value.dept.trim() }
  if (!card || !employee.id || !employee.name || !employee.dept) return
  if (cards.value.some(item => item.uid !== card.uid && item.binding?.id === employee.id)) return alert('此員工已綁定其他卡片，請先解除原卡片綁定。')
  const existingEmployee = props.employees.find(item => item.id === employee.id)
  if (existingEmployee?.uid && existingEmployee.uid !== card.uid) return alert('此員工已有綁定卡片，請先解除原卡片綁定。')
  const previous = bindings.value[card.uid]
  if (previous) return alert('此卡片已綁定，請先解除綁定。')
  bindings.value[card.uid] = employee
  emit('bind-card', employee.id, card.uid, employee.name, employee.dept)
  recordChange(card.uid, '未綁定', `${employee.name}（${employee.id}）`, '卡片綁定')
  bindingTarget.value = null
}
function openUnbind(card) { unbindTarget.value = card; unbindReason.value = ''; unbindOtherReason.value = '' }
function confirmUnbind() {
  const card = unbindTarget.value
  if (!card?.binding || !unbindReason.value) return
  const reason = unbindReason.value === '其他' ? unbindOtherReason.value.trim() : unbindReason.value
  if (!reason) return alert('請填寫解除綁定原因。')
  const oldBinding = card.binding
  delete bindings.value[card.uid]
  emit('set-suspension', card.uid, null)
  emit('bind-card', oldBinding.id, '', oldBinding.name, oldBinding.dept)
  recordChange(card.uid, `${oldBinding.name}（${oldBinding.id}）`, '未綁定', reason)
  unbindTarget.value = null
}
function toLocalDateTimeInput(date) {
  const offset = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}
function openSuspend(card) {
  if (!card.binding) return
  const start = new Date()
  const end = new Date(start)
  end.setMonth(end.getMonth() + 3)
  suspendTarget.value = card
  suspendStart.value = toLocalDateTimeInput(start)
  suspendEnd.value = toLocalDateTimeInput(end)
}
function confirmSuspend() {
  const card = suspendTarget.value
  if (!card?.binding || !suspendStart.value || !suspendEnd.value) return
  const start = new Date(suspendStart.value)
  const end = new Date(suspendEnd.value)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return alert('停用結束時間必須晚於開始時間。')
  emit('set-suspension', card.uid, { start: start.toISOString(), end: end.toISOString() })
  recordChange(card.uid, `${card.binding.name}（${card.binding.id}）`, '預約停用', `停用期間 ${formatDateTime(start)} 至 ${formatDateTime(end)}`)
  suspendTarget.value = null
  now.value = Date.now()
}
function restoreSuspension(card) {
  if (card.status !== '停用中' || !card.binding) return
  emit('set-suspension', card.uid, null)
  recordChange(card.uid, '停用中', `${card.binding.name}（${card.binding.id}）`, '提前解除停用')
  now.value = Date.now()
}
function formatDateTime(value) {
  return new Intl.DateTimeFormat('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value))
}
</script>

<template>
 <section class="employees-view">
  <div class="stats-cards card-management-stats">
   <article><small>卡片總數</small><strong>{{cards.length}}</strong><span>張卡片</span></article>
   <article><small>已綁定</small><strong>{{boundCount}}</strong><span>張</span></article>
   <article><small>未綁定</small><strong>{{unboundCount}}</strong><span>張</span></article>
   <article><small>停用中</small><strong>{{suspendedCount}}</strong><span>張</span></article>
  </div>

  <div class="filter-panel card-management-filter">
   <div class="filter-field search-field"><label>搜尋卡片／員工</label><input v-model="search" placeholder="卡片 UID、員工編號、姓名或部門" /></div>
   <div class="filter-field"><label>卡片狀態</label><select v-model="statusFilter"><option>全部狀態</option><option>未綁定</option><option>已綁定</option><option>停用中</option></select></div>
  </div>

  <div class="management-tabs">
   <button :class="{active:cardTab==='list'}" @click="cardTab='list'">卡片清單</button>
   <button :class="{active:cardTab==='history'}" @click="cardTab='history'">卡片異動紀錄</button>
  </div>
  <div class="management-combined-section employee-card-management-panel">
   <section v-if="cardTab==='list'" class="management-list-block">
    <div class="section-heading"><div><h3>卡片清單</h3><p>共 {{cards.length}} 張卡片</p></div></div>
    <div class="table-wrap">
     <table class="managed-card-table">
      <thead><tr><th>卡片 UID</th><th>卡片狀態</th><th>員工編號</th><th>姓名</th><th>部門</th><th>停用期間</th><th>操作</th></tr></thead>
      <tbody>
       <tr v-for="card in pagedCards" :key="card.uid">
        <td><code>{{card.uid}}</code></td>
        <td><span class="status" :class="card.status==='已綁定'?'available':card.status==='停用中'?'fault':'neutral'">{{card.status}}</span></td>
        <td>{{card.binding?.id || '—'}}</td><td>{{card.binding?.name || '—'}}</td><td>{{card.binding?.dept || '—'}}</td>
        <td>{{card.status==='停用中' ? `${formatDateTime(card.suspension.start)} 至 ${formatDateTime(card.suspension.end)}` : card.suspension && new Date(card.suspension.start).getTime()>now ? `預約：${formatDateTime(card.suspension.start)} 至 ${formatDateTime(card.suspension.end)}` : '—'}}</td>
        <td class="card-actions">
         <button v-if="card.status==='未綁定'" class="btn btn-small btn-outline" @click="openBind(card)">綁定</button>
         <template v-else-if="card.status==='已綁定'"><button class="btn btn-small btn-outline" @click="openUnbind(card)">解除綁定</button><button class="btn btn-small btn-primary" @click="openSuspend(card)">預約停用</button></template>
         <button v-else-if="card.status==='停用中'" class="btn btn-small btn-outline" @click="restoreSuspension(card)">解除停用</button>
        </td>
       </tr>
       <tr v-if="!filteredCards.length"><td colspan="7" class="empty-cell">沒有符合條件的卡片</td></tr>
      </tbody>
     </table>
    </div>
    <div class="pagination-row"><span>共 {{filteredCards.length}} 張卡片｜每頁 {{pageSize}} 筆</span><div class="pagination-controls"><button class="btn btn-small btn-outline" :disabled="page<=1" @click="changePage(page-1)">上一頁</button><span>第 {{page}} / {{pageCount}} 頁</span><button class="btn btn-small btn-outline" :disabled="page>=pageCount" @click="changePage(page+1)">下一頁</button></div></div>
   </section>

   <section v-else class="management-history-block">
    <div class="section-heading"><div><h3>卡片異動紀錄</h3><p>共 {{bindingHistory.length}} 筆紀錄</p></div></div>
    <div class="table-wrap"><table><thead><tr><th>異動時間</th><th>卡片 UID</th><th>原綁定員工</th><th>新狀態／綁定員工</th><th>異動原因</th><th>操作人員</th></tr></thead><tbody>
     <tr v-for="item in pagedHistory" :key="item.id"><td>{{item.time}}</td><td><code>{{item.uid}}</code></td><td>{{item.from}}</td><td>{{item.to}}</td><td>{{item.reason}}</td><td>{{item.operator}}</td></tr>
     <tr v-if="!bindingHistory.length"><td colspan="6" class="empty-cell">尚無卡片異動紀錄</td></tr>
    </tbody></table></div>
    <div class="pagination-row"><span>共 {{bindingHistory.length}} 筆紀錄｜每頁 {{pageSize}} 筆</span><div class="pagination-controls"><button class="btn btn-small btn-outline" :disabled="bindingHistoryPage<=1" @click="changeHistoryPage(bindingHistoryPage-1)">上一頁</button><span>第 {{bindingHistoryPage}} / {{historyPageCount}} 頁</span><button class="btn btn-small btn-outline" :disabled="bindingHistoryPage>=historyPageCount" @click="changeHistoryPage(bindingHistoryPage+1)">下一頁</button></div></div>
   </section>
  </div>

  <div v-if="bindingTarget" class="modal-backdrop" @click.self="cancelBind"><section class="dialog card-management-dialog">
   <div class="dialog-head"><h3>綁定卡片</h3><button class="icon-close" aria-label="關閉" @click="cancelBind">×</button></div>
   <p>卡片 UID：<strong>{{bindingTarget.uid}}</strong></p>
   <label>員工編號<input v-model="bindingForm.id" placeholder="請輸入員工編號" /></label>
   <label>姓名<input v-model="bindingForm.name" placeholder="請輸入員工姓名" /></label>
   <label>部門<input v-model="bindingForm.dept" placeholder="請輸入員工部門" /></label>
   <div class="dialog-actions"><button class="btn btn-light" @click="cancelBind">取消</button><button class="btn btn-primary" :disabled="!bindingForm.id.trim() || !bindingForm.name.trim() || !bindingForm.dept.trim()" @click="confirmBind">確認綁定</button></div>
  </section></div>

  <div v-if="unbindTarget" class="modal-backdrop" @click.self="unbindTarget=null"><section class="dialog card-management-dialog">
   <div class="dialog-head"><h3>解除綁定</h3><button class="icon-close" aria-label="關閉" @click="unbindTarget=null">×</button></div>
   <p>卡片 UID：<strong>{{unbindTarget.uid}}</strong></p>
   <p>員工編號：{{unbindTarget.binding.id}}</p><p>姓名：{{unbindTarget.binding.name}}</p><p>部門：{{unbindTarget.binding.dept}}</p>
   <label>解除綁定原因<select v-model="unbindReason"><option value="" disabled>請選擇原因</option><option>人員異動</option><option>卡片遺失</option><option>卡片損壞</option><option>其他</option></select></label>
   <label v-if="unbindReason==='其他'">其他原因<input v-model="unbindOtherReason" placeholder="請填寫解除原因" /></label>
   <div class="dialog-actions"><button class="btn btn-light" @click="unbindTarget=null">取消</button><button class="btn btn-primary" :disabled="!unbindReason || (unbindReason==='其他' && !unbindOtherReason.trim())" @click="confirmUnbind">確認解除綁定</button></div>
  </section></div>

  <div v-if="suspendTarget" class="modal-backdrop" @click.self="suspendTarget=null"><section class="dialog card-management-dialog">
   <div class="dialog-head"><h3>預約停用卡片</h3><button class="icon-close" aria-label="關閉" @click="suspendTarget=null">×</button></div>
   <p>卡片 UID：<strong>{{suspendTarget.uid}}</strong></p><p>綁定員工：{{suspendTarget.binding.name}}（{{suspendTarget.binding.id}}）｜{{suspendTarget.binding.dept}}</p>
   <label>停用開始日期及時間<input type="datetime-local" v-model="suspendStart" /></label>
   <label>停用結束日期及時間<input type="datetime-local" v-model="suspendEnd" /></label>
   <div class="dialog-actions"><button class="btn btn-light" @click="suspendTarget=null">取消</button><button class="btn btn-primary" :disabled="!suspendStart || !suspendEnd || new Date(suspendEnd)<=new Date(suspendStart)" @click="confirmSuspend">儲存停用期間</button></div>
  </section></div>
 </section>
</template>
