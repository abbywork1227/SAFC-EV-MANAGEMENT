<script setup>
import { computed, ref } from 'vue'

const props = defineProps({ accounts: { type: Array, required: true }, currentAdminId: { type: String, required: true } })
const emit = defineEmits(['create', 'update', 'delete'])
const modalMode = ref('')
const editingId = ref('')
const form = ref(emptyForm())
const showPassword = ref(false)
const accountCount = computed(() => props.accounts.length)

function emptyForm() { return { username: '', password: '', confirmPassword: '', email: '' } }
function openCreate() { modalMode.value = 'create'; editingId.value = ''; form.value = emptyForm(); showPassword.value = false }
function openEdit(account) {
  modalMode.value = 'edit'
  editingId.value = account.id
  form.value = { username: account.username, password: '', confirmPassword: '', email: account.email }
  showPassword.value = false
}
function closeModal() { modalMode.value = ''; editingId.value = ''; form.value = emptyForm() }
function saveAccount() {
  const username = form.value.username.trim()
  const email = form.value.email.trim()
  const password = form.value.password
  if (!username || !email || (modalMode.value === 'create' && !password)) return alert('請填寫所有必填欄位。')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return alert('請輸入有效的 Email 格式。')
  if (props.accounts.some(account => account.id !== editingId.value && account.username.toLocaleLowerCase() === username.toLocaleLowerCase())) return alert('登入帳號已存在，請改用其他帳號。')
  if (password && password.length < 8) return alert('密碼至少需要 8 個字元。')
  if ((modalMode.value === 'create' || password) && password !== form.value.confirmPassword) return alert('密碼與確認密碼不一致。')
  if (modalMode.value === 'create') emit('create', { username, email, password })
  else emit('update', { id: editingId.value, username, email, ...(password ? { password } : {}) })
  closeModal()
}
function removeAccount(account) {
  if (account.id === props.currentAdminId) return
  if (props.accounts.length <= 1) return alert('系統至少需保留一位管理者。')
  if (confirm(`確定刪除管理者「${account.username}」？`)) emit('delete', account.id)
}
function formatDate(value) {
  return new Intl.DateTimeFormat('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value))
}
</script>

<template>
  <section class="admin-accounts-view">
    <div class="admin-accounts-actions"><button class="btn btn-primary" type="button" @click="openCreate">＋新增管理者</button></div>
    <div class="management-combined-section">
      <section class="management-list-block">
        <div class="section-heading"><div><h3>管理者清單</h3><p>共 {{ accountCount }} 位管理者</p></div></div>
        <div class="table-wrap"><table class="managed-card-table">
          <thead><tr><th>登入帳號</th><th>Email</th><th>建立時間</th><th>操作</th></tr></thead>
          <tbody>
            <tr v-for="account in accounts" :key="account.id">
              <td><strong>{{ account.username }}</strong><span v-if="account.id === currentAdminId" class="admin-self-tag">目前帳號</span></td>
              <td>{{ account.email }}</td><td>{{ formatDate(account.createdAt) }}</td>
              <td class="card-actions"><button class="btn btn-small btn-outline" type="button" @click="openEdit(account)">編輯</button><button v-if="account.id !== currentAdminId" class="btn btn-small btn-outline admin-delete-button" type="button" @click="removeAccount(account)">刪除</button></td>
            </tr>
            <tr v-if="!accounts.length"><td colspan="4" class="empty-cell">尚無管理者資料</td></tr>
          </tbody>
        </table></div>
      </section>
    </div>
    <div class="note-box">此頁使用前端 Mock Data 作為原型展示；帳號資料不會與員工、RFID 卡片或既有示意登入流程串接。</div>

    <div v-if="modalMode" class="modal-backdrop" @click.self="closeModal"><section class="dialog admin-account-dialog">
      <div class="dialog-head"><h3>{{ modalMode === 'create' ? '新增管理者' : '編輯管理者' }}</h3><button class="icon-close" type="button" aria-label="關閉" @click="closeModal">×</button></div>
      <form @submit.prevent="saveAccount">
        <label>登入帳號<input v-model="form.username" required autocomplete="off" placeholder="請設定管理者登入帳號" /></label>
        <label>Email<input v-model="form.email" type="email" required autocomplete="email" placeholder="name@example.com" /></label>
        <label>{{ modalMode === 'create' ? '密碼' : '新密碼（留空代表不修改）' }}<span class="admin-password-field"><input v-model="form.password" :type="showPassword ? 'text' : 'password'" :required="modalMode === 'create'" :minlength="modalMode === 'create' ? 8 : undefined" autocomplete="new-password" :placeholder="modalMode === 'create' ? '至少 8 個字元' : '不修改請留空'" /><button class="btn btn-small btn-outline" type="button" @click="showPassword = !showPassword">{{ showPassword ? '隱藏' : '顯示' }}</button></span></label>
        <label>{{ modalMode === 'create' ? '確認密碼' : '確認新密碼' }}<input v-model="form.confirmPassword" :type="showPassword ? 'text' : 'password'" :required="modalMode === 'create' || !!form.password" autocomplete="new-password" placeholder="再次輸入密碼" /></label>
        <div class="dialog-actions"><button class="btn btn-light" type="button" @click="closeModal">取消</button><button class="btn btn-primary" type="submit">{{ modalMode === 'create' ? '新增管理者' : '儲存變更' }}</button></div>
      </form>
    </section></div>
  </section>
</template>
