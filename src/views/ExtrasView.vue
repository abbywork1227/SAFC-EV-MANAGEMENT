<script setup>
import { computed, ref, watch, onMounted } from 'vue'
const props = defineProps({ page: String, stations: Array, logs: Array, operator: { type: String, default: '管理者' } })
const title = computed(() => ({announcements:'首頁公告管理', reports:'統計報表', equipment:'設備狀態管理與異常紀錄', points:'員工積點（暫定功能）'}[props.page] || '管理功能'))
const defaultAnnouncements = [
 {id:1,title:'充電設備使用公告',file:'charging_notice.jpg',enabled:true,order:1},
 {id:2,title:'停車場安全提醒',file:'safety_reminder.png',enabled:true,order:2},
 {id:3,title:'設備維護通知',file:'maintenance.png',enabled:false,order:3}
]
const announcements = ref([...defaultAnnouncements])
const statusHistory = ref([])
const originalStatuses = ref(Object.fromEntries(props.stations.map(s => [s.id, s.status])))
const changeReasons = ref({})
const newTitle = ref('')
const selectedFile = ref('')
const period = ref('本月')
const dateFrom = ref('2026-11-01')
const dateTo = ref('2026-11-18')
const appliedFrom = ref(dateFrom.value)
const appliedTo = ref(dateTo.value)
const filteredLogs = computed(() => props.logs.filter(l => (!appliedFrom.value || l.date >= appliedFrom.value) && (!appliedTo.value || l.date <= appliedTo.value)))
const hourlyCounts = computed(() => Array.from({length:24},(_,h)=>filteredLogs.value.filter(l => { const t=String(l.start||''); return t.includes(':') && Number(t.slice(0,2))===h }).length))
const deviceCounts = computed(() => props.stations.map(st => ({ id:st.id, count:filteredLogs.value.filter(l=>l.station===st.id).length })))
const maxHourly = computed(() => Math.max(1,...hourlyCounts.value))
const deviceAxisMax = computed(() => Math.max(5, Math.ceil(Math.max(0,...deviceCounts.value.map(x=>x.count))/5)*5))
const deviceAxisTicks = computed(() => Array.from({length:6},(_,i)=>Math.round(deviceAxisMax.value*i/5)))
const activeUsers = {'A02':'陳小華','A05':'黃志偉','A07':'許庭瑜','F01-1':'王小明'}
function setPeriod(value){ period.value=value; const end='2026-11-18'; dateTo.value=end; if(value==='本月') dateFrom.value='2026-11-01'; else if(value==='本年度') dateFrom.value='2026-01-01'; else dateFrom.value='2026-10-20'; appliedFrom.value=dateFrom.value; appliedTo.value=dateTo.value }
function applyReportFilters(){ appliedFrom.value=dateFrom.value; appliedTo.value=dateTo.value }
function clearReportFilters(){ dateFrom.value=''; dateTo.value=''; appliedFrom.value=''; appliedTo.value='' }

const totalUseMinutes = computed(() => filteredLogs.value.reduce((sum, log) => {
 const d=String(log.duration||''); const h=d.match(/(\d+)\s*小時/); const m=d.match(/(\d+)\s*分/)
 return sum + (h ? Number(h[1])*60 : 0) + (m ? Number(m[1]) : 0)
},0))
const averageUseMinutes = computed(() => filteredLogs.value.length ? Math.round(totalUseMinutes.value/filteredLogs.value.length) : 0)
const totalUseHours = computed(() => (totalUseMinutes.value/60).toFixed(1))
const averageUseLabel = computed(() => `${Math.floor(averageUseMinutes.value/60)} 小時 ${averageUseMinutes.value%60} 分`)
const reportDays = computed(() => {
 const a=new Date(appliedFrom.value+'T00:00:00'), b=new Date(appliedTo.value+'T00:00:00')
 return Math.max(1,Math.floor((b-a)/86400000)+1)
})
const historicalUtilization = computed(() => {
 const capacity=props.stations.length*reportDays.value*24*60
 return capacity ? `${(totalUseMinutes.value/capacity*100).toFixed(1)}%` : '0%'
})
const activeTab = ref('usage')
const carouselSeconds = ref('3')
const carouselSavedSeconds = ref('3')
const carouselDirty = computed(() => carouselSeconds.value !== carouselSavedSeconds.value)
onMounted(() => {
 try {
  const savedAnnouncements = JSON.parse(localStorage.getItem('safc-announcements') || 'null')
  if (Array.isArray(savedAnnouncements)) announcements.value = savedAnnouncements
  const savedCarousel = localStorage.getItem('safc-carousel-seconds')
  if (['3','5','10'].includes(savedCarousel)) carouselSeconds.value = savedCarousel
  carouselSavedSeconds.value = carouselSeconds.value
 } catch {}
})
watch(announcements, value => {
 try { localStorage.setItem('safc-announcements', JSON.stringify(value)) } catch {}
}, { deep: true })
function saveCarouselSettings(){
 try { localStorage.setItem('safc-carousel-seconds', carouselSeconds.value) } catch {}
 carouselSavedSeconds.value = carouselSeconds.value
 alert('首頁輪播設定已儲存')
}
function deleteAnnouncement(item){
 if (!window.confirm(`確定要刪除公告「${item.title}」嗎？刪除後將無法復原。`)) return
 announcements.value = announcements.value.filter(x => x.id !== item.id)
 announcements.value.forEach((x,k) => x.order = k + 1)
}
const equipmentKeyword = ref('')
const statusDateFrom = ref('')
const statusDateTo = ref('')
const appliedStatusKeyword = ref('')
const appliedStatusFrom = ref('')
const appliedStatusTo = ref('')
const pageSize = 10
const stationPage = ref(1)
const statusHistoryPage = ref(1)
const equipmentTab = ref('list')
const pagedStations = computed(() => filteredStations.value.slice((stationPage.value-1)*pageSize, stationPage.value*pageSize))
const pagedStatusHistory = computed(() => filteredStatusHistory.value.slice((statusHistoryPage.value-1)*pageSize, statusHistoryPage.value*pageSize))
const stationPageCount = computed(() => Math.max(1, Math.ceil(filteredStations.value.length/pageSize)))
const statusHistoryPageCount = computed(() => Math.max(1, Math.ceil(filteredStatusHistory.value.length/pageSize)))
function changeStationPage(page){ stationPage.value=Math.min(stationPageCount.value,Math.max(1,page)) }
function changeStatusHistoryPage(page){ statusHistoryPage.value=Math.min(statusHistoryPageCount.value,Math.max(1,page)) }
const filteredStations = computed(() => props.stations.filter(s => !appliedStatusKeyword.value || `${s.id} ${s.name} ${s.status}`.toLowerCase().includes(appliedStatusKeyword.value.trim().toLowerCase())))
const filteredStatusHistory = computed(() => statusHistory.value.filter(x => {
 const day=String(x.time||'').slice(0,10).replaceAll('/','-')
 const dateOk=(!appliedStatusFrom.value || day>=appliedStatusFrom.value) && (!appliedStatusTo.value || day<=appliedStatusTo.value)
 const q=appliedStatusKeyword.value.trim().toLowerCase()
 return dateOk && (!q || `${x.station} ${x.from} ${x.to} ${x.reason} ${x.operator}`.toLowerCase().includes(q))
}))
function applyStatusFilters(){appliedStatusKeyword.value=equipmentKeyword.value;appliedStatusFrom.value=statusDateFrom.value;appliedStatusTo.value=statusDateTo.value;stationPage.value=1;statusHistoryPage.value=1}
function clearStatusFilters(){equipmentKeyword.value='';statusDateFrom.value='';statusDateTo.value='';appliedStatusKeyword.value='';appliedStatusFrom.value='';appliedStatusTo.value='';stationPage.value=1;statusHistoryPage.value=1}
const pointRows = ref([
 {id:'E002',name:'陳小華',points:1,reason:'疑似逾時占用（暫定）'},
 {id:'E003',name:'林大偉',points:3,reason:'逾時占用（暫定）'},
 {id:'E004',name:'張雅婷',points:0,reason:'—'},
 {id:'E009',name:'蔡承翰',points:2,reason:'管理者登記違規（暫定）'}
])
const pointModal = ref(null)
const pointHistory = ref([
 {time:'2026/11/17 10:30',id:'E003',name:'林大偉',amount:2,reason:'逾時占用（暫定）',operator:'系統'},
 {time:'2026/11/16 15:20',id:'E002',name:'陳小華',amount:1,reason:'違規占用（暫定）',operator:'管理者'},
 {time:'2026/11/15 09:10',id:'E009',name:'蔡承翰',amount:1,reason:'違規占用（暫定）',operator:'管理者'}
])
const pointAmount = ref('1')
const pointKeyword = ref('')
const appliedPointKeyword = ref('')
const pointDateFrom = ref('')
const pointDateTo = ref('')
const appliedPointFrom = ref('')
const appliedPointTo = ref('')
const pointRowsPage = ref(1)
const pointHistoryPage = ref(1)
const pointsTab = ref('employees')
const pagedPointRows = computed(() => filteredPointRows.value.slice((pointRowsPage.value-1)*pageSize,pointRowsPage.value*pageSize))
const pagedPointHistory = computed(() => filteredPointHistory.value.slice((pointHistoryPage.value-1)*pageSize,pointHistoryPage.value*pageSize))
const pointRowsPageCount = computed(() => Math.max(1,Math.ceil(filteredPointRows.value.length/pageSize)))
const pointHistoryPageCount = computed(() => Math.max(1,Math.ceil(filteredPointHistory.value.length/pageSize)))
function changePointRowsPage(page){pointRowsPage.value=Math.min(pointRowsPageCount.value,Math.max(1,page))}
function changePointHistoryPage(page){pointHistoryPage.value=Math.min(pointHistoryPageCount.value,Math.max(1,page))}
const filteredPointHistory = computed(() => pointHistory.value.filter(x => {
 const day=String(x.time||'').slice(0,10).replaceAll('/','-')
 const dateOk=(!appliedPointFrom.value || day>=appliedPointFrom.value) && (!appliedPointTo.value || day<=appliedPointTo.value)
 const keyword=appliedPointKeyword.value.trim().toLowerCase()
 return dateOk && (!keyword || `${x.id} ${x.name} ${x.reason}`.toLowerCase().includes(keyword))
}))
const pointPeriodEmployeeCount = computed(() => new Set(filteredPointHistory.value.map(x => x.id)).size)
const pointPeriodTotal = computed(() => filteredPointHistory.value.reduce((sum, x) => sum + Number(x.amount || 0), 0))
const pointManualCount = computed(() => filteredPointHistory.value.filter(x => x.operator !== '系統').length)
const filteredPointRows = computed(() => {
 const keyword=appliedPointKeyword.value.trim().toLowerCase()
 if(!keyword) return pointRows.value
 return pointRows.value.filter(x => `${x.id} ${x.name} ${x.reason}`.toLowerCase().includes(keyword))
})
function applyPointFilters(){appliedPointFrom.value=pointDateFrom.value;appliedPointTo.value=pointDateTo.value;appliedPointKeyword.value=pointKeyword.value;pointRowsPage.value=1;pointHistoryPage.value=1}
function clearPointFilters(){pointKeyword.value='';appliedPointKeyword.value='';pointDateFrom.value='';pointDateTo.value='';appliedPointFrom.value='';appliedPointTo.value='';pointRowsPage.value=1;pointHistoryPage.value=1}
function exportPointHistory(){
 const rows=[['扣點時間','員工編號','員工姓名','扣點數','扣點原因','操作人員'],...filteredPointHistory.value.map(x=>[x.time,x.id,x.name,x.amount,x.reason,x.operator])]
 const html='\ufeff<html><head><meta charset="UTF-8"></head><body><table>'+rows.map((r,i)=>'<tr>'+r.map(v=>`<${i===0?'th':'td'}>${String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')}</${i===0?'th':'td'}>`).join('')+'</tr>').join('')+'</table></body></html>'
 const url=URL.createObjectURL(new Blob([html],{type:'application/vnd.ms-excel;charset=utf-8;'}));const a=document.createElement('a');a.href=url;a.download='員工違規扣點紀錄.xls';a.click();URL.revokeObjectURL(url)
}
const pointReason = ref('逾時占用（暫定）')
function openPointModal(row){pointModal.value=row;pointAmount.value='1';pointReason.value='逾時占用（暫定）'}
function savePointDeduction(){
 const row=pointModal.value
 if(!row || !pointReason.value.trim()) return alert('請填寫扣點原因')
 const before=row.points
 row.points=Math.min(3,row.points+Number(pointAmount.value)); row.reason=pointReason.value
 pointHistory.value.unshift({time:new Date().toLocaleString('zh-TW',{hour12:false}),id:row.id,name:row.name,amount:row.points-before,reason:pointReason.value,operator:props.operator})
 pointModal.value=null
}
function saveStatuses(){ const changed=props.stations.filter(s=>s.status!==originalStatuses.value[s.id]); if(changed.some(s=>!String(changeReasons.value[s.id]||'').trim())) return alert('請為每一筆設備狀態變更填寫原因。'); const now=new Date().toLocaleString('zh-TW',{hour12:false}); changed.forEach(s=>{statusHistory.value.unshift({id:Date.now()+Math.random(),station:s.id,from:statusText(originalStatuses.value[s.id]),to:statusText(s.status),reason:changeReasons.value[s.id],operator:props.operator,time:now});originalStatuses.value[s.id]=s.status;changeReasons.value[s.id]=''}); alert(changed.length ? '設備狀態及異動紀錄已儲存（前端示意）' : '設備狀態沒有變更。') }
function statusText(v){return ({available:'可使用',charging:'使用中',maintenance:'維修中',fault:'故障中',offline:'離線'})[v]||v}
const peakHour = computed(()=>{const counts={}; filteredLogs.value.forEach(l=>{const t=String(l.start||''); const h=Number(t.slice(0,2)); if(Number.isFinite(h)&&t.includes(':')) counts[h]=(counts[h]||0)+1}); const sorted=Object.entries(counts).sort((a,b)=>b[1]-a[1]); return sorted.length?Number(sorted[0][0]):null})
const peakLabel = computed(()=>peakHour.value===null?'資料不足':`${String(peakHour.value).padStart(2,'0')}:00–${String((peakHour.value+1)%24).padStart(2,'0')}:00`)
const offPeakLabel = computed(()=>peakHour.value===null?'資料不足':`非尖峰時段（其餘時段）`)
async function addAnnouncement(e){
 const input = e.target
 const f = input.files?.[0]
 if (!f) return
 const allowedTypes = ['image/jpeg','image/png']
 if (!allowedTypes.includes(f.type)) { alert('圖片格式不符，僅接受 JPG、PNG。'); input.value=''; return }
 if (f.size > 3 * 1024 * 1024) { alert('圖片大小超過 3 MB，請壓縮後再匯入。'); input.value=''; return }
 if (announcements.value.some(x => x.file.toLowerCase() === f.name.toLowerCase())) {
  alert('已有相同檔名的公告圖片，請先確認是否重複，避免覆蓋。')
  input.value=''
  return
 }
 selectedFile.value = f.name
 const objectUrl = URL.createObjectURL(f)
 const image = new Image()
 image.onload = () => {
  const ratio = image.width / image.height
  if (image.width !== 1920 || image.height !== 1080) {
   alert(`圖片尺寸為 ${image.width} × ${image.height} px。建議使用 1920 × 1080 px（16:9），目前仍可匯入。`)
  } else if (Math.abs(ratio - 16/9) > 0.01) {
   alert('圖片比例建議使用 16:9，目前仍可匯入。')
  }
  URL.revokeObjectURL(objectUrl)
 }
 image.onerror = () => { URL.revokeObjectURL(objectUrl); selectedFile.value=''; alert('無法讀取圖片，請確認檔案是否損毀。') }
 image.src = objectUrl
}
function saveAnnouncement(){
 if(!newTitle.value.trim() || !selectedFile.value) return alert('請填寫公告標題並選擇圖片')
 announcements.value.push({id:Date.now(),title:newTitle.value.trim(),file:selectedFile.value,enabled:true,order:announcements.value.length+1})
 newTitle.value='';selectedFile.value=''
 const input = document.querySelector('.announcement-file-input')
 if (input) input.value = ''
 alert('公告已加入清單')
}
function move(item,dir){const i=announcements.value.indexOf(item),j=i+dir;if(j<0||j>=announcements.value.length)return;[announcements.value[i],announcements.value[j]]=[announcements.value[j],announcements.value[i]];announcements.value.forEach((x,k)=>x.order=k+1)}
function notice(message){ window.alert(message) }
function exportStatusHistory(){ const rows=[['異動時間','設備','原狀態','新狀態','變更原因','操作人員'],...filteredStatusHistory.value.map(x=>[x.time,x.station,x.from,x.to,x.reason,x.operator])]; const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'); const html='\ufeff<html><head><meta charset="UTF-8"></head><body><table>'+rows.map((r,i)=>'<tr>'+r.map(v=>`<${i===0?'th':'td'}>${esc(v)}</${i===0?'th':'td'}>`).join('')+'</tr>').join('')+'</table></body></html>'; const url=URL.createObjectURL(new Blob([html],{type:'application/vnd.ms-excel;charset=utf-8;'})); const a=document.createElement('a');a.href=url;a.download='設備狀態異動紀錄.xls';a.click();URL.revokeObjectURL(url) }
</script>
<template>
<section>
 <template v-if="page==='announcements'">
  <!-- <div class="concept-banner"><strong>公告圖片管理</strong><p>請先將 JPG、JPEG 或 PNG 圖片存入 USB，再選取圖片匯入本機。匯入完成後可移除 USB；公告圖片由本機儲存及輪播。</p></div> -->
  <div class="filter-panel announcement-upload-panel"><div class="filter-field search-field"><label>公告標題</label><input v-model="newTitle" placeholder="輸入公告標題" /></div><div class="filter-field"><label>選擇公告圖片（USB）</label><input class="announcement-file-input" type="file" accept=".jpg,.jpeg,.png,image/png,image/jpeg" @change="addAnnouncement" /></div><span class="table-summary">{{selectedFile || '尚未選擇圖片'}}</span><button class="btn btn-primary" @click="saveAnnouncement">＋ 匯入公告</button></div>
  <div class="announcement-spec-panel">
    <strong>公告圖片匯入規範</strong>
    <p>建議尺寸：1920 × 1080 px（16:9）　｜　支援格式：JPG、PNG　｜　單張大小上限：3 MB　｜　色彩模式：RGB</p>
    <p>檔名建議使用英文、數字、底線或連字號，例如 charging_notice.jpg。尺寸不符會提醒，但仍可匯入。</p>
  </div>
  <div class="filter-panel announcement-carousel-panel"><div><strong>首頁待機輪播</strong><p class="muted">員工尚未點擊畫面時自動播放啟用中的公告；點擊畫面後進入充電／管理選擇。</p></div><label class="setting-control">統一輪播時間 <select v-model="carouselSeconds"><option value="3">3 秒</option><option value="5">5 秒</option><option value="10">10 秒</option></select></label><span v-if="carouselDirty" class="settings-dirty">設定尚未儲存</span><span v-else class="settings-saved">目前設定已儲存</span><button class="btn btn-primary" :disabled="!carouselDirty" @click="saveCarouselSettings">儲存輪播設定</button></div>
  <div class="table-wrap"><table><thead><tr><th>順序</th><th>公告標題</th><th>圖片檔案</th><th>啟用狀態</th><th>排序</th><th>操作</th></tr></thead><tbody><tr v-for="a in announcements" :key="a.id"><td>{{a.order}}</td><td><strong>{{a.title}}</strong></td><td>{{a.file}}</td><td><label class="switch-control"><input type="checkbox" v-model="a.enabled"><span class="switch-slider"></span></label> {{a.enabled?'啟用':'停用'}}</td><td><button class="btn btn-small btn-outline" @click="move(a,-1)">↑</button> <button class="btn btn-small btn-outline" @click="move(a,1)">↓</button></td><td><button class="btn btn-small btn-outline announcement-delete" @click="deleteAnnouncement(a)" title="刪除公告">刪除</button></td></tr></tbody></table></div>
  <div class="note-box">目前為前端展示操作；正式版需將圖片複製至本機儲存路徑，並保存公告圖片檔案及排序。</div>
 </template>
 <template v-else-if="page==='reports'">
  <div class="export-toolbar"><button class="btn btn-primary" @click="notice('報表匯出示意：正式版將輸出 Excel 至 USB')">↓ 匯出統計報表</button></div>
  <div class="stats-cards report-summary-cards"><article><small>充電總次數</small><strong>{{filteredLogs.length}}</strong><span>次｜選定期間</span></article><article><small>累計使用時數</small><strong>{{totalUseHours}}</strong><span>小時</span></article><article><small>平均單次使用時間</small><strong class="summary-long">{{averageUseLabel}}</strong><span>每次充電平均</span></article><article><small>設備使用率</small><strong>{{historicalUtilization}}</strong><span>依設備數與期間時數估算</span></article></div>
  <div class="filter-panel report-filter-panel"><div class="filter-field"><label>起始日期</label><input type="date" v-model="dateFrom" /></div><div class="filter-field"><label>結束日期</label><input type="date" v-model="dateTo" /></div><button class="btn btn-outline" @click="applyReportFilters">查詢</button><button class="btn btn-light" @click="clearReportFilters">清除條件</button></div>
  <div class="management-tabs report-tabs"><button :class="{active:activeTab==='usage'}" @click="activeTab='usage'">使用趨勢</button><button :class="{active:activeTab==='device'}" @click="activeTab='device'">設備統計</button></div>
  <div class="report-panel" v-if="activeTab==='usage'"><h3>使用趨勢</h3><p>24 小時充電開始次數分布；調整日期並按查詢後，圖表與數字會同步更新。</p><div class="bar-chart"><div v-for="(v,i) in hourlyCounts" :key="i"><span :style="{height:Math.max(3,(v/maxHourly)*100)+'%'}"></span><small v-if="i%3===0">{{String(i).padStart(2,'0')}}:00</small></div></div><div v-if="!filteredLogs.length" class="empty-cell">此統計區間沒有紀錄</div></div>
  <div class="report-panel" v-else-if="activeTab==='device'"><h3>設備統計</h3><p>各設備於選定期間內的使用次數。</p><div class="device-bars device-bars-single"><div class="device-chart-rows"><div v-for="s in deviceCounts" :key="s.id"><label>{{s.id}}</label><span><i :style="{width:Math.min(100,(s.count/deviceAxisMax)*100)+'%'}"></i></span><b>{{s.count}} 次</b></div></div><div class="device-axis"><span v-for="tick in deviceAxisTicks" :key="tick">{{tick}}</span></div><p class="chart-caption">橫軸：使用次數（次）；刻度依目前資料統一顯示。</p></div><div v-if="!filteredLogs.length" class="empty-cell">此統計區間沒有紀錄</div></div>
  <div class="note-box">目前圖表依展示用紀錄計算，選擇統計區間並按查詢後會更新；實際資料以本機紀錄為準。設備使用率以累計使用時間除以設備數及查詢期間總可用時數估算，正式版仍需確認統計口徑。現有電流感測無法直接取得 kWh。</div>
 </template>
 <template v-else-if="page==='equipment'">
   <div class="export-toolbar"><button class="btn btn-primary" @click="exportStatusHistory">↓ 匯出設備異動紀錄</button></div>
   
  <div class="stats-cards status-five">
   <article><small>可使用</small><strong>{{stations.filter(s=>s.status==='available').length}}</strong><span>個設備</span></article>
   <article><small>使用中</small><strong>{{stations.filter(s=>s.status==='charging').length}}</strong><span>個設備</span></article>
   <article><small>故障／維修中</small><strong>{{stations.filter(s=>['fault','maintenance'].includes(s.status)).length}}</strong><span>個設備</span></article>
   <article class="tentative-card"><small>充電完成（暫定功能）</small><strong>示意</strong><span>電流停止達設定時間</span></article>
   <article class="tentative-card"><small>逾時占用（暫定功能）</small><strong>待確認</strong><span>需確認車輛仍在車位</span></article>
  </div>
   <div class="filter-panel history-filter">
    <div class="filter-field search-field"><label>搜尋設備／異動內容</label><input v-model="equipmentKeyword" placeholder="設備編號、名稱、狀態、原因或操作人員" /></div>
    <div class="filter-field"><label>異動開始日期</label><input type="date" v-model="statusDateFrom" /></div>
    <div class="filter-field"><label>異動結束日期</label><input type="date" v-model="statusDateTo" /></div>
    <button class="btn btn-outline" @click="applyStatusFilters">查詢</button>
    <button class="btn btn-light" @click="clearStatusFilters">清除條件</button>
   </div>
  <div class="management-tabs">
    <button :class="{active:equipmentTab==='list'}" @click="equipmentTab='list'">設備清單</button>
    <button :class="{active:equipmentTab==='history'}" @click="equipmentTab='history'">設備異動紀錄</button>
  </div>
  <div class="management-combined-section">
    <section v-if="equipmentTab==='list'" class="management-list-block">
   <div class="section-heading equipment-status-heading"><div><h3>設備清單</h3><p>顯示 {{filteredStations.length}} 台設備</p></div><button class="btn btn-primary" @click="saveStatuses">儲存設備狀態</button></div>
   <div class="station-grid"> <article v-for="s in pagedStations" :key="s.id" class="station-card management-station-card"><div class="station-top"><strong>{{s.id}}</strong><span class="status" :class="s.status==='maintenance'?'neutral':s.status">{{s.status==='available'?'可使用':s.status==='charging'?'使用中':s.status==='maintenance'?'維修中':s.status==='fault'?'故障中':'離線'}}</span></div><div class="filter-field"><label>管理者狀態設定</label><select v-model="s.status"><option value="available">可使用</option><option value="maintenance">維修中</option><option value="fault">故障中</option></select></div><div v-if="s.status==='charging'" class="current-user">目前使用者：<strong>{{activeUsers[s.id] || '員工示意資料'}}</strong></div><div v-if="s.status!==originalStatuses[s.id]" class="filter-field"><label>狀態變更原因（必填）</label><input v-model="changeReasons[s.id]" placeholder="例如：設備異常，暫停開放檢修" /></div></article></div>
   <div class="pagination-row"><span>共 {{filteredStations.length}} 台設備｜每頁 10 筆</span><div class="pagination-controls"><button class="btn btn-small btn-outline" :disabled="stationPage<=1" @click="changeStationPage(stationPage-1)">上一頁</button><span>第 {{stationPage}} / {{stationPageCount}} 頁</span><button class="btn btn-small btn-outline" :disabled="stationPage>=stationPageCount" @click="changeStationPage(stationPage+1)">下一頁</button></div></div>
  
    </section>
    <section v-else class="management-history-block">
  <h3>設備異動紀錄</h3>
   <div class="table-summary">設備異動紀錄：{{filteredStatusHistory.length}} 筆</div>
   <div class="table-wrap"><table><thead><tr><th>異動時間</th><th>設備</th><th>原狀態</th><th>新狀態</th><th>變更原因</th><th>操作人員</th></tr></thead><tbody><tr v-for="i in pagedStatusHistory" :key="i.id"><td>{{i.time}}</td><td>{{i.station}}</td><td>{{i.from}}</td><td>{{i.to}}</td><td>{{i.reason}}</td><td>{{i.operator}}</td></tr><tr v-if="!filteredStatusHistory.length"><td colspan="6" class="empty-cell">沒有符合條件的設備異動紀錄</td></tr></tbody></table></div>
   <div class="pagination-row"><span>共 {{filteredStatusHistory.length}} 筆紀錄｜每頁 10 筆</span><div class="pagination-controls"><button class="btn btn-small btn-outline" :disabled="statusHistoryPage<=1" @click="changeStatusHistoryPage(statusHistoryPage-1)">上一頁</button><span>第 {{statusHistoryPage}} / {{statusHistoryPageCount}} 頁</span><button class="btn btn-small btn-outline" :disabled="statusHistoryPage>=statusHistoryPageCount" @click="changeStatusHistoryPage(statusHistoryPage+1)">下一頁</button></div></div>
    </section>
  </div>
  <div class="note-box">設備總覽與狀態管理已整合於同一頁。電流訊號可判斷充電開始及停止，但充電停止不代表車輛已離開；維修中及故障中均由管理者手動設定，儲存時填寫原因並留下異動紀錄。</div>
 </template>
 <template v-else-if="page==='points'">
  <div class="export-toolbar"><button class="btn btn-primary" @click="exportPointHistory">↓ 匯出扣點紀錄 Excel</button></div>
  <div class="section-heading"><div>
    <!-- <h2>員工違規扣點（暫定功能）</h2>
    
    <p>查看員工目前累計扣點及每筆扣點紀錄。</p> -->
  </div></div>
  <div class="stats-cards point-summary-cards">
    <article><small>期間扣點員工</small><strong>{{pointPeriodEmployeeCount}}</strong><span>人</span></article>
    <article><small>期間扣點總數</small><strong>{{pointPeriodTotal}}</strong><span>點</span></article>
    <article><small>期間扣點筆數</small><strong>{{filteredPointHistory.length}}</strong><span>筆</span></article>
    <article><small>期間手動調整筆數</small><strong>{{pointManualCount}}</strong><span>筆</span></article>
  </div>
   <div class="filter-panel history-filter">
    <div class="filter-field search-field"><label>搜尋員工／扣點原因</label><input v-model="pointKeyword" placeholder="員工編號、姓名或扣點原因" /></div>
   <div class="filter-field"><label>扣點開始日期</label><input type="date" v-model="pointDateFrom" /></div>
   <div class="filter-field"><label>扣點結束日期</label><input type="date" v-model="pointDateTo" /></div>
   <button class="btn btn-outline" @click="applyPointFilters">查詢</button>
   <button class="btn btn-light" @click="clearPointFilters">清除條件</button>
  </div>
  <div class="management-tabs">
    <button :class="{active:pointsTab==='employees'}" @click="pointsTab='employees'">員工累計扣點</button>
    <button :class="{active:pointsTab==='history'}" @click="pointsTab='history'">違規扣點紀錄</button>
  </div>
  <div class="point-combined-section">
    <section v-if="pointsTab==='employees'" class="management-list-block">
   <h3>員工累計扣點</h3>
   <div class="table-wrap"><table><thead><tr><th>員工編號</th><th>員工姓名</th><th>累計扣點</th><th>卡片處置</th><th>最近扣點原因</th><th>操作</th></tr></thead><tbody>
    <tr v-for="row in pagedPointRows" :key="row.id"><td>{{row.id}}</td><td>{{row.name}}</td><td>{{row.points}} / 3 點</td><td>{{row.points>=3?'達門檻，待停用':'正常使用'}}</td><td>{{row.reason}}</td><td><button class="btn btn-small btn-outline" @click="openPointModal(row)">＋ 手動扣點</button></td></tr>
    <tr v-if="!filteredPointRows.length"><td colspan="6" class="empty-cell">沒有符合條件的員工</td></tr>
   </tbody></table></div>
    </section>
    <section v-else class="management-history-block">
   
   <h3>違規扣點紀錄</h3>
   <div class="table-summary">查詢結果：{{filteredPointHistory.length}} 筆</div>
   <div class="table-wrap"><table><thead><tr><th>異動時間</th><th>員工</th><th>異動點數</th><th>異動方式</th><th>原因</th><th>操作人員</th></tr></thead><tbody>
    <tr v-for="(item,index) in pagedPointHistory" :key="index"><td>{{item.time}}</td><td>{{item.name}}（{{item.id}}）</td><td>-{{item.amount}}</td><td>{{item.operator==='系統'?'自動扣點（暫定）':'管理者手動扣點'}}</td><td>{{item.reason}}</td><td>{{item.operator}}</td></tr>
    <tr v-if="!filteredPointHistory.length"><td colspan="6" class="empty-cell">沒有符合條件的扣點紀錄</td></tr>
   </tbody></table></div>
    </section>
  </div>
  <div v-if="pointModal" class="modal-backdrop" @click.self="pointModal=null"><div class="dialog"><div class="dialog-head"><h3>管理者手動扣點</h3><button class="icon-close" @click="pointModal=null">×</button></div><p>{{pointModal.name}}（{{pointModal.id}}）目前累計 {{pointModal.points}} / 3 點</p><label>本次扣點<select v-model="pointAmount"><option value="1">1 點</option><option value="2">2 點</option><option value="3">3 點</option></select></label><label>扣點原因<input v-model="pointReason" placeholder="請輸入違規原因" /></label><div class="dialog-actions"><button class="btn btn-light" @click="pointModal=null">取消</button><button class="btn btn-primary" @click="savePointDeduction">確認扣點</button></div></div></div>
 </template>
</section>
</template>
