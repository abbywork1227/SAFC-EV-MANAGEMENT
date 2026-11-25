<script setup>
import { ref, watch } from 'vue'

const props = defineProps({
  systemSettings: { type: Object, required: true }
})
const emit = defineEmits(['open-qr','open-announcements','save-settings'])
const draft = ref({ ...props.systemSettings })
const isDirty = ref(false)

watch(() => props.systemSettings, value => {
  draft.value = { ...value }
  isDirty.value = false
}, { deep: true })

watch(draft, () => { isDirty.value = true }, { deep: true })

function save() {
  emit('save-settings', { ...draft.value })
}
</script>

<template>
  <section class="settings-page">
    <div class="settings-grid settings-entry-grid">
      <button class="setting-card setting-card-action" type="button" @click="emit('open-announcements')">
        <div class="setting-icon">▤</div>
        <h3>首頁公告管理</h3>
        <p>透過 USB 匯入公告圖片、設定公告排序、啟用狀態及輪播時間。</p>
        <span class="text-hint">進入公告管理　→</span>
      </button>
      <button class="setting-card setting-card-action" type="button" @click="emit('open-qr')">
        <div class="setting-icon">▧</div>
        <h3>設備與 QR 對應</h3>
        <p>查看各充電位置目前使用的原廠 QR Code。若原廠更換 QR Code，可更新對應。</p>
        <span class="text-hint">進入 QR Code 管理　→</span>
      </button>
    </div>

    <section class="system-parameter-panel">
      <div class="system-parameter-heading">
        <div>
          <h2>系統參數設定</h2>
          <p>調整完成後，請統一儲存設定。</p>
        </div>
        <span v-if="isDirty" class="settings-dirty">設定尚未儲存</span>
      </div>

      <div class="system-parameter-grid">
        <article class="parameter-card">
          <div class="parameter-card-title"><span class="parameter-icon">▣</span><h3>QR Code 顯示時間</h3></div>
          <p>員工選擇充電設備後，QR Code 顯示指定時間，時間到自動返回設備列表。</p>
          <label class="parameter-field">顯示時間
            <select v-model.number="draft.qrDisplaySeconds">
              <option :value="30">30 秒</option>
              <option :value="40">40 秒（預設）</option>
              <option :value="60">60 秒</option>
              <option :value="90">90 秒</option>
            </select>
          </label>
        </article>

        <article class="parameter-card">
          <div class="parameter-card-title parameter-card-title-between">
            <span class="parameter-title-group"><span class="parameter-icon">◷</span><h3>閒置提醒時間</h3></span>
            <label class="parameter-enable parameter-enable-header"><input v-model="draft.enabled" type="checkbox"> 啟用</label>
          </div>
          <p>使用者閒置達到設定時間後，系統顯示倒數提醒。</p>
          <label class="parameter-field">提醒時間
            <select v-model.number="draft.idleMinutes" :disabled="!draft.enabled">
              <option :value="1">1 分鐘</option>
              <option :value="2">2 分鐘</option>
              <option :value="3">3 分鐘</option>
              <option :value="5">5 分鐘（預設）</option>
              <option :value="10">10 分鐘</option>
              <option :value="15">15 分鐘</option>
              <option :value="30">30 分鐘</option>
            </select>
          </label>
        </article>

        <article class="parameter-card">
          <div class="parameter-card-title"><span class="parameter-icon">↪</span><h3>閒置倒數登出</h3></div>
          <p>提醒時間結束後，若仍無操作，系統將自動登出。</p>
          <label class="parameter-field">倒數時間
            <select v-model.number="draft.warningSeconds" :disabled="!draft.enabled">
              <option :value="15">15 秒</option>
              <option :value="30">30 秒（預設）</option>
              <option :value="45">45 秒</option>
              <option :value="60">60 秒</option>
            </select>
          </label>
        </article>

        <article class="parameter-card parameter-card-tentative">
          <div class="parameter-card-title">
            <span class="parameter-icon">♧</span><h3>車輛逾時占用時間</h3>
            <span class="tentative-label">暫定</span>
          </div>
          <p>預計設定車輛占用充電車位的逾時時間；實際偵測方式及功能可行性尚待確認。</p>
          <label class="parameter-field">預計逾時時間
            <select v-model.number="draft.vehicleOccupancyMinutes">
              <option :value="30">30 分鐘</option>
              <option :value="60">60 分鐘（預設）</option>
              <option :value="90">90 分鐘</option>
              <option :value="120">120 分鐘</option>
              <option :value="180">180 分鐘</option>
            </select>
          </label>
        </article>
      </div>

      <div class="system-parameter-actions">
        <span v-if="!isDirty" class="settings-saved">目前設定已儲存</span>
        <button class="btn btn-primary" type="button" :disabled="!isDirty" @click="save">儲存系統設定</button>
      </div>
    </section>
    <div class="note-box">目前設定儲存在此瀏覽器的本機儲存空間；正式環境需再整合本機資料庫。</div>
  </section>
</template>
