<script setup>
import { computed, ref, watch, onMounted } from 'vue'
import { downloadReportWorkbook, downloadTableWorkbook } from '../utils/reportWorkbook'
const props = defineProps({ page: String, stations: Array, logs: Array, operator: { type: String, default: '管理者' } })
const title = computed(() => ({announcements:'首頁公告管理', reports:'統計報表', equipment:'設備狀態管理與異常紀錄', points:'員工積點（暫定功能）'}[props.page] || '管理功能'))
const defaultAnnouncements = Array.from({length:5}, (_, i) => ({
 id:i+1, title:['充電設備使用公告','停車場安全提醒','設備維護通知','',''][i],
 file:['charging_notice.jpg','safety_reminder.png','maintenance.png','',''][i],
 enabled:i<2, order:i+1
}))
const announcements = ref([...defaultAnnouncements])
const editingAnnouncement = ref(null)
const announcementDraft = ref({ title:'', file:'', fileObjectUrl:'' })
const announcementFileInput = ref(null)
const statusHistory = ref([])
const systemStatuses = Object.fromEntries(props.stations.map(s => [s.id, s.status]))
const manualStatuses = ref(Object.fromEntries(props.stations.filter(s => ['maintenance','fault'].includes(s.status)).map(s => [s.id, s.status])))
const draftManualStatuses = ref(Object.fromEntries(props.stations.map(s => [s.id, ['maintenance','fault'].includes(s.status) ? s.status : ''])))
const changeReasons = ref({})
const releaseReasons = ref({})
const releasingStations = ref({})
const newTitle = ref('')
const selectedFile = ref('')
const todayLocal = new Date()
const localDateKey = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
const initialToday = localDateKey(todayLocal)
const initialMonth = String(todayLocal.getMonth()+1).padStart(2,'0')
const initialMonthStart = `${todayLocal.getFullYear()}-${initialMonth}-01`
const reportYear = ref(String(todayLocal.getFullYear()))
const reportMonth = ref(initialMonth)
const reportYears = computed(() => Array.from({length:5}, (_,i) => todayLocal.getFullYear()-2+i))
const dateFrom = ref(initialMonthStart)
const dateTo = ref(initialToday)
const appliedFrom = ref(initialMonthStart)
const appliedTo = ref(initialToday)
const reportMode = ref('month') // year | month | range
const reportLevel = ref(1) // 1: monthly/daily, 2: selected-day details
const selectedReportDate = ref('')
const filteredLogs = computed(() => props.logs.filter(l => {
 const date = String(l.date || '')
 if (reportMode.value === 'year') return date.startsWith(`${reportYear.value}-`)
 return (!appliedFrom.value || date >= appliedFrom.value) && (!appliedTo.value || date <= appliedTo.value)
}))
const monthlyCounts = computed(() => Array.from({length:12}, (_,i) => {
 const month = String(i+1).padStart(2,'0')
 return { month, label:`${i+1}月`, count:props.logs.filter(l => l.date?.startsWith(`${reportYear.value}-${month}-`) && l.start).length }
}))
const dailyCounts = computed(() => {
 if (reportMode.value === 'year') return monthlyCounts.value.map(x => ({date:x.label,count:x.count}))
 if (!appliedFrom.value || !appliedTo.value) return []
 const from = new Date(`${appliedFrom.value}T00:00:00`), to = new Date(`${appliedTo.value}T00:00:00`)
 if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) return []
 const result=[]
 for(let d=new Date(from); d<=to; d.setDate(d.getDate()+1)){
  const key=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
  result.push({date:key,count:props.logs.filter(l=>l.date===key && l.start).length})
 }
 return result
})
const selectedDayLogs = computed(() => props.logs.filter(l => l.date === selectedReportDate.value && l.start))
const summaryLogs = computed(() => reportLevel.value === 2 ? selectedDayLogs.value : filteredLogs.value)
const hourlyCounts = computed(() => Array.from({length:24},(_,h)=>selectedDayLogs.value.filter(l => Number(String(l.start||'').slice(0,2))===h).length))
const deviceCounts = computed(() => props.stations.map(st => ({ id:st.id, count:selectedDayLogs.value.filter(l=>l.station===st.id).length })))
const maxHourly = computed(() => Math.max(1,...hourlyCounts.value))
const dailyMax = computed(() => Math.max(5,Math.ceil(Math.max(0,...dailyCounts.value.map(x=>x.count))/5)*5))
const hourlyAxisMax = computed(() => Math.max(5,Math.ceil(Math.max(0,...hourlyCounts.value)/5)*5))
const deviceAxisMax = computed(() => Math.max(5,Math.ceil(Math.max(0,...deviceCounts.value.map(x=>x.count))/5)*5))
const activeUsers = {'A02':'陳小華','A05':'黃志偉','A07':'許庭瑜','F01-1':'王小明'}
function applyReportFilters(){
 selectedReportDate.value=''; reportLevel.value=1
 if(dateFrom.value || dateTo.value){
  const monthStart=`${reportYear.value}-${reportMonth.value || initialMonth}-01`
  const isWholeSelectedMonth=!!reportMonth.value && dateFrom.value===monthStart && dateTo.value===`${reportYear.value}-${reportMonth.value}-${String(new Date(Number(reportYear.value),Number(reportMonth.value),0).getDate()).padStart(2,'0')}`
  reportMode.value=isWholeSelectedMonth?'month':'range'
  appliedFrom.value=dateFrom.value; appliedTo.value=dateTo.value
 } else if(reportMonth.value){
  reportMode.value='month'
  const y=Number(reportYear.value),m=Number(reportMonth.value),last=new Date(y,m,0).getDate()
  appliedFrom.value=`${reportYear.value}-${reportMonth.value}-01`; appliedTo.value=`${reportYear.value}-${reportMonth.value}-${String(last).padStart(2,'0')}`
 } else {
  reportMode.value='year'; appliedFrom.value=`${reportYear.value}-01-01`; appliedTo.value=`${reportYear.value}-12-31`
 }
}
function resetReportToCurrentMonth(){
 const now=new Date(), year=String(now.getFullYear()), month=String(now.getMonth()+1).padStart(2,'0'), today=localDateKey(now)
 reportYear.value=year; reportMonth.value=month; dateFrom.value=`${year}-${month}-01`; dateTo.value=today
 appliedFrom.value=dateFrom.value; appliedTo.value=dateTo.value; reportMode.value='month'; reportLevel.value=1; selectedReportDate.value=''
}
function clearReportFilters(){ resetReportToCurrentMonth() }
function onReportYearChange(){
 dateFrom.value='';dateTo.value='';reportMonth.value=''
}
function onReportMonthChange(){
 if(reportMonth.value){
  const y=Number(reportYear.value),m=Number(reportMonth.value),last=new Date(y,m,0).getDate()
  dateFrom.value=`${reportYear.value}-${reportMonth.value}-01`; dateTo.value=`${reportYear.value}-${reportMonth.value}-${String(last).padStart(2,'0')}`
 } else { dateFrom.value=''; dateTo.value='' }
}
function openReportDay(value){
 if(reportMode.value==='year'){
  const monthMatch=String(value).match(/^(\d{1,2})月$/)
  if(!monthMatch) return
  const month=String(Number(monthMatch[1])).padStart(2,'0')
  const year=Number(reportYear.value), monthNumber=Number(month), last=new Date(year,monthNumber,0).getDate()
  reportMonth.value=month
  dateFrom.value=`${reportYear.value}-${month}-01`
  dateTo.value=`${reportYear.value}-${month}-${String(last).padStart(2,'0')}`
  appliedFrom.value=dateFrom.value
  appliedTo.value=dateTo.value
  reportMode.value='month'
  reportLevel.value=1
  selectedReportDate.value=''
  return
 }
 selectedReportDate.value=String(value)
 reportLevel.value=2
}
function backReportLevel(){ reportLevel.value=1; selectedReportDate.value='' }
function fmtDate(day){ return day ? day.replaceAll('-','/') : '' }
const totalUseMinutes = computed(() => summaryLogs.value.reduce((sum, log) => {
 const d=String(log.duration||''); const h=d.match(/(\d+)\s*小時/); const m=d.match(/(\d+)\s*分/)
 return sum + (h ? Number(h[1])*60 : 0) + (m ? Number(m[1]) : 0)
},0))
const averageUseMinutes = computed(() => summaryLogs.value.length ? Math.round(totalUseMinutes.value/summaryLogs.value.length) : 0)
const totalUseHours = computed(() => (totalUseMinutes.value/60).toFixed(1))
const averageUseLabel = computed(() => `${Math.floor(averageUseMinutes.value/60)} 小時 ${averageUseMinutes.value%60} 分`)
const reportDays = computed(() => {
 const a=new Date(appliedFrom.value+'T00:00:00'), b=new Date(appliedTo.value+'T00:00:00')
 return Math.max(1,Math.floor((b-a)/86400000)+1)
})
const historicalUtilization = computed(() => {
 const days = reportLevel.value === 2 ? 1 : reportDays.value
 const capacity=props.stations.length*days*24*60
 return capacity ? `${(totalUseMinutes.value/capacity*100).toFixed(2)}%` : '0.00%'
})
const activeTab = ref('usage')
const carouselSeconds = ref('3')
const carouselSavedSeconds = ref('3')
const carouselDirty = computed(() => carouselSeconds.value !== carouselSavedSeconds.value)
onMounted(() => {
 try {
  const savedAnnouncements = JSON.parse(localStorage.getItem('safc-announcements') || 'null')
  if (Array.isArray(savedAnnouncements)) announcements.value = Array.from({length:5}, (_,i) => ({...defaultAnnouncements[i], ...(savedAnnouncements.find(x=>x.order===i+1) || savedAnnouncements[i] || {}) , id:i+1, order:i+1}))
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
function openAnnouncementEditor(item){
 editingAnnouncement.value = item.id
 announcementDraft.value = { title:item.title || '', file:item.file || '', fileObjectUrl:'' }
}
function closeAnnouncementEditor(){
 if (announcementDraft.value.fileObjectUrl) URL.revokeObjectURL(announcementDraft.value.fileObjectUrl)
 editingAnnouncement.value = null
 announcementDraft.value = { title:'', file:'', fileObjectUrl:'' }
}
function handleAnnouncementFile(event){
 const file=event.target.files?.[0]
 if(!file) return
 if(!['image/jpeg','image/png'].includes(file.type)){ alert('圖片格式不符，僅接受 JPG、PNG。'); event.target.value=''; return }
 if(file.size>3*1024*1024){ alert('圖片大小超過 3 MB，請壓縮後再上傳。'); event.target.value=''; return }
 const url=URL.createObjectURL(file), img=new Image()
 img.onload=()=>{ if(img.width!==1920 || img.height!==1080) alert(`圖片尺寸為 ${img.width} × ${img.height} px。建議使用 1920 × 1080 px（16:9），目前仍可上傳。`); URL.revokeObjectURL(url) }
 img.onerror=()=>{ URL.revokeObjectURL(url); alert('無法讀取圖片，請確認檔案。') }
 img.src=url
 announcementDraft.value.file=file.name
 announcementDraft.value.fileObjectUrl=URL.createObjectURL(file)
}
function saveAnnouncementEdit(){
 const item=announcements.value.find(x=>x.id===editingAnnouncement.value)
 if(!item) return
 if(!announcementDraft.value.title.trim() || !announcementDraft.value.file) return alert('請填寫公告標題並選擇公告圖片。')
 item.title=announcementDraft.value.title.trim(); item.file=announcementDraft.value.file
 closeAnnouncementEditor()
 alert('公告已儲存。')
}
function clearAnnouncement(item){
 if(!window.confirm(`確定清除公告位置 ${item.order} 的標題及圖片嗎？`)) return
 item.title=''; item.file=''; item.enabled=false
}
async function exportReport(){
 const year=Number(reportYear.value)
 const from=reportLevel.value===2?selectedReportDate.value:appliedFrom.value
 const to=reportLevel.value===2?selectedReportDate.value:appliedTo.value
 const rangeLogs=props.logs.filter(l=>l.start && l.date>=from && l.date<=to)
 const yearLogs=props.logs.filter(l=>l.start && l.date?.startsWith(`${reportYear.value}-`))
 const dateRows=[]
 if(reportMode.value==='year' && reportLevel.value===1){
  const start=new Date(year,0,1),end=new Date(year,11,31)
  for(let d=new Date(start);d<=end;d.setDate(d.getDate()+1)){
   const key=localDateKey(d); dateRows.push({label:fmtDate(key),value:yearLogs.filter(l=>l.date===key).length})
  }
 } else {
  for(let d=new Date(`${from}T00:00:00`);d<=new Date(`${to}T00:00:00`);d.setDate(d.getDate()+1)){
   const key=localDateKey(d); dateRows.push({label:fmtDate(key),value:rangeLogs.filter(l=>l.date===key).length})
  }
 }
 const monthRows=Array.from({length:12},(_,i)=>{
  const m=String(i+1).padStart(2,'0')
  return {label:`${i+1}月`,value:yearLogs.filter(l=>l.date?.startsWith(`${reportYear.value}-${m}-`)).length}
 })
 const hourlySource=reportLevel.value===2?selectedDayLogs.value:rangeLogs
 const hourRows=Array.from({length:24},(_,h)=>({label:`${String(h).padStart(2,'0')}:00`,value:hourlySource.filter(l=>Number(String(l.start||'').slice(0,2))===h).length}))
 const deviceRows=props.stations.map(st=>({label:st.id,value:(reportLevel.value===2?selectedDayLogs.value:rangeLogs).filter(l=>l.station===st.id).length}))
 const sheets=[]
 if(reportLevel.value===2){
  sheets.push({name:'指定日期摘要',title:`指定日期統計｜${fmtDate(selectedReportDate.value)}`,subtitle:`統計日期：${fmtDate(selectedReportDate.value)}`,tables:[{title:'當日充電開始總次數',headers:['統計項目','數值'],rows:[['充電開始次數',selectedDayLogs.value.length]]}]})
  sheets.push({name:'24小時統計',title:'24 小時使用分布',subtitle:`統計日期：${fmtDate(selectedReportDate.value)}`,tables:[{title:'每小時充電開始次數',headers:['時段','充電開始次數'],rows:hourRows.map(x=>[x.label,x.value]),totalLabel:'合計',totalValue:selectedDayLogs.value.length,chart:{categories:hourRows.map(x=>x.label),values:hourRows.map(x=>x.value),title:'24 小時使用分布',barDir:'col'}}]})
  sheets.push({name:'設備統計',title:'各設備使用次數',subtitle:`統計日期：${fmtDate(selectedReportDate.value)}`,tables:[{title:'各設備充電開始次數',headers:['設備編號','充電開始次數'],rows:deviceRows.map(x=>[x.label,x.value]),totalLabel:'合計',totalValue:selectedDayLogs.value.length,chart:{categories:deviceRows.map(x=>x.label),values:deviceRows.map(x=>x.value),title:'各設備使用次數',barDir:'bar'}}]})
 } else if(reportMode.value==='year'){
  sheets.push({name:'年度統計',title:`${reportYear.value} 年度每月使用統計`,subtitle:`統計範圍：${reportYear.value} 年`,tables:[{title:'每月使用統計',headers:['月份','充電開始次數'],rows:monthRows.map(x=>[x.label,x.value]),totalLabel:'全年合計',totalValue:yearLogs.length,chart:{categories:monthRows.map(x=>x.label),values:monthRows.map(x=>x.value),title:'每月使用次數',barDir:'col'}}]})
  sheets.push({name:'每日統計',title:`${reportYear.value} 年每日使用統計`,subtitle:`統計範圍：${reportYear.value}/01/01～${reportYear.value}/12/31`,tables:[{title:'每日使用統計',headers:['日期','充電開始次數'],rows:dateRows.map(x=>[x.label,x.value]),totalLabel:'全年合計',totalValue:yearLogs.length,chart:{categories:dateRows.map(x=>x.label),values:dateRows.map(x=>x.value),title:'每日使用次數',barDir:'col'}}]})
  sheets.push({name:'時段設備彙總',title:`${reportYear.value} 年時段及設備彙總`,subtitle:`統計範圍：${reportYear.value} 年`,tables:[{title:'每小時使用次數',headers:['時段','充電開始次數'],rows:hourRows.map(x=>[x.label,x.value]),totalLabel:'全年合計',totalValue:yearLogs.length,chart:{categories:hourRows.map(x=>x.label),values:hourRows.map(x=>x.value),title:'全年各小時使用次數',barDir:'col'}},{title:'各設備使用次數',headers:['設備編號','充電開始次數'],rows:deviceRows.map(x=>[x.label,x.value]),totalLabel:'全年合計',totalValue:yearLogs.length,chart:{categories:deviceRows.map(x=>x.label),values:deviceRows.map(x=>x.value),title:'全年各設備使用次數',barDir:'bar'}}]})
 } else {
  const rangeLabel=`${fmtDate(from)}～${fmtDate(to)}`
  sheets.push({name:'每日統計',title:'日期區間每日使用統計',subtitle:`統計範圍：${rangeLabel}`,tables:[{title:'每日使用統計',headers:['日期','充電開始次數'],rows:dateRows.map(x=>[x.label,x.value]),totalLabel:'區間合計',totalValue:rangeLogs.length,chart:{categories:dateRows.map(x=>x.label),values:dateRows.map(x=>x.value),title:'每日使用次數',barDir:'col'}}]})
  sheets.push({name:'每小時統計',title:'日期區間每小時使用統計',subtitle:`統計範圍：${rangeLabel}`,tables:[{title:'每小時使用次數',headers:['時段','充電開始次數'],rows:hourRows.map(x=>[x.label,x.value]),totalLabel:'區間合計',totalValue:rangeLogs.length,chart:{categories:hourRows.map(x=>x.label),values:hourRows.map(x=>x.value),title:'各小時使用次數',barDir:'col'}}]})
  sheets.push({name:'設備統計',title:'日期區間各設備使用統計',subtitle:`統計範圍：${rangeLabel}`,tables:[{title:'各設備使用次數',headers:['設備編號','充電開始次數'],rows:deviceRows.map(x=>[x.label,x.value]),totalLabel:'區間合計',totalValue:rangeLogs.length,chart:{categories:deviceRows.map(x=>x.label),values:deviceRows.map(x=>x.value),title:'各設備使用次數',barDir:'bar'}}]})
 }
 const fileName=`充電統計報表_${reportLevel.value===2?selectedReportDate.value:reportYear.value}.xlsx`
 try { await downloadReportWorkbook(sheets,fileName,`匯出時間：${new Date().toLocaleString('zh-TW',{hour12:false})}`) }
 catch(error){ console.error(error); alert('Excel 報表產生失敗，請稍後再試。') }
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
 downloadTableWorkbook(rows,'員工違規扣點紀錄.xlsx','違規扣點紀錄')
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
function saveManualStatus(station){
 if(manualStatuses.value[station.id]) return alert('請先解除目前人工狀態，才能重新設定。')
 if(!['available','offline'].includes(station.status)) return alert('目前設備狀態不可進行人工設定。')
 const next=draftManualStatuses.value[station.id]
 const reason=String(changeReasons.value[station.id]||'').trim()
 if(!['maintenance','fault'].includes(next)) return
 if(!reason) return alert('請填寫狀態設定原因。')
 const previous=station.status
 station.status=next
 manualStatuses.value[station.id]=next
 statusHistory.value.unshift({id:Date.now()+Math.random(),station:station.id,from:statusText(previous),to:statusText(next),reason,operator:props.operator,time:new Date().toLocaleString('zh-TW',{hour12:false})})
 changeReasons.value[station.id]=''
 alert('設備狀態已儲存。')
}
function beginRelease(station){ if(!manualStatuses.value[station.id]) return; releasingStations.value[station.id]=true; releaseReasons.value[station.id]='' }
function cancelRelease(station){ releasingStations.value[station.id]=false; releaseReasons.value[station.id]='' }
function confirmRelease(station){
 const reason=String(releaseReasons.value[station.id]||'').trim()
 if(!reason) return alert('請填寫解除原因。')
 const previous=station.status, manualStatus=manualStatuses.value[station.id], restored=systemStatuses[station.id] || 'available'
 const releaseLabel=manualStatus==='fault'?'解除故障（恢復系統判定）':'解除維修（恢復系統判定）'
 station.status=restored
 delete manualStatuses.value[station.id]
 draftManualStatuses.value[station.id]=''
 statusHistory.value.unshift({id:Date.now()+Math.random(),station:station.id,from:statusText(previous),to:releaseLabel,reason,operator:props.operator,time:new Date().toLocaleString('zh-TW',{hour12:false})})
 releasingStations.value[station.id]=false; releaseReasons.value[station.id]=''
 alert('人工狀態已解除，設備恢復系統狀態判斷。')
}
function statusText(v){return ({available:'可使用',charging:'使用中',maintenance:'維修',fault:'故障',offline:'離線'})[v]||v}
const peakHour = computed(()=>{const counts={}; filteredLogs.value.forEach(l=>{const t=String(l.start||''); const h=Number(t.slice(0,2)); if(Number.isFinite(h)&&t.includes(':')) counts[h]=(counts[h]||0)+1}); const sorted=Object.entries(counts).sort((a,b)=>b[1]-a[1]); return sorted.length?Number(sorted[0][0]):null})
const peakLabel = computed(()=>peakHour.value===null?'資料不足':`${String(peakHour.value).padStart(2,'0')}:00–${String((peakHour.value+1)%24).padStart(2,'0')}:00`)
const offPeakLabel = computed(()=>peakHour.value===null?'資料不足':`非尖峰時段（其餘時段）`)
function move(item,dir){const i=announcements.value.indexOf(item),j=i+dir;if(j<0||j>=announcements.value.length)return;[announcements.value[i],announcements.value[j]]=[announcements.value[j],announcements.value[i]];announcements.value.forEach((x,k)=>x.order=k+1)}
function notice(message){ window.alert(message) }
function exportStatusHistory(){ const rows=[['異動時間','設備','原狀態','新狀態','變更原因','操作人員'],...filteredStatusHistory.value.map(x=>[x.time,x.station,x.from,x.to,x.reason,x.operator])]; const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'); const html='\ufeff<html><head><meta charset="UTF-8"></head><body><table>'+rows.map((r,i)=>'<tr>'+r.map(v=>`<${i===0?'th':'td'}>${esc(v)}</${i===0?'th':'td'}>`).join('')+'</tr>').join('')+'</table></body></html>'; const url=URL.createObjectURL(new Blob([html],{type:'application/vnd.ms-excel;charset=utf-8;'})); const a=document.createElement('a');a.href=url;a.download='設備狀態異動紀錄.xls';a.click();URL.revokeObjectURL(url) }
</script>
<template>
<section>
 <template v-if="page==='announcements'">
  <div class="filter-panel announcement-carousel-panel"><div><strong>首頁待機輪播</strong><p class="muted">員工尚未點擊畫面時自動播放啟用中的公告；點擊畫面後進入充電／管理選擇。</p></div><label class="setting-control">統一輪播時間 <select v-model="carouselSeconds"><option value="3">3 秒</option><option value="5">5 秒</option><option value="10">10 秒</option></select></label><span v-if="carouselDirty" class="settings-dirty">設定尚未儲存</span><span v-else class="settings-saved">目前設定已儲存</span><button class="btn btn-primary" :disabled="!carouselDirty" @click="saveCarouselSettings">儲存輪播設定</button></div>
  <div class="table-wrap"><table><thead><tr><th>順序</th><th>公告標題</th><th>圖片檔案</th><th>啟用狀態</th><th>排序</th><th>操作</th></tr></thead><tbody><tr v-for="a in announcements" :key="a.id"><td>{{a.order}}</td><td><strong>{{a.title || '尚未設定'}}</strong></td><td>{{a.file || '—'}}</td><td><label class="switch-control"><input type="checkbox" v-model="a.enabled" :disabled="!a.title || !a.file"><span class="switch-slider"></span></label> {{a.enabled?'啟用':'停用'}}</td><td><button class="btn btn-small btn-outline" :disabled="a.order===1" @click="move(a,-1)">↑</button> <button class="btn btn-small btn-outline" :disabled="a.order===5" @click="move(a,1)">↓</button></td><td class="announcement-actions"><button class="btn btn-small btn-outline" @click="openAnnouncementEditor(a)">編輯</button><button class="btn btn-small btn-outline announcement-delete" :disabled="!a.title && !a.file" @click="clearAnnouncement(a)">清除</button></td></tr></tbody></table></div>
  <div class="note-box">固定 5 個公告位置，不提供新增第 6 筆。啟用／停用及排序於清單直接操作；標題與圖片透過編輯視窗修改。</div>
  <div class="announcement-spec-panel">
    <strong>公告圖片匯入規範</strong>
    <p>系統固定提供 5 個公告位置。建議尺寸：1920 × 1080 px（16:9）　｜　支援格式：JPG、PNG　｜　單張大小上限：3 MB　｜　色彩模式：RGB</p>
    <p>尺寸不符會提醒，但仍可上傳；格式或大小不符時拒絕上傳。</p>
  </div>
  <div v-if="editingAnnouncement!==null" class="modal-backdrop" @click.self="closeAnnouncementEditor"><div class="modal-card announcement-edit-modal"><div class="modal-header"><h3>編輯公告 {{announcements.find(x=>x.id===editingAnnouncement)?.order}}</h3><button class="icon-button" @click="closeAnnouncementEditor">✕</button></div><div class="form-grid"><label>公告標題<input v-model="announcementDraft.title" placeholder="請輸入公告標題" /></label><label>公告圖片<input ref="announcementFileInput" type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" @change="handleAnnouncementFile" /></label></div><p class="muted">目前／待上傳圖片：{{announcementDraft.file || '尚未選擇圖片'}}</p><div class="modal-actions"><button class="btn btn-light" @click="closeAnnouncementEditor">取消</button><button class="btn btn-primary" @click="saveAnnouncementEdit">儲存公告</button></div></div></div>
 </template>
 <template v-else-if="page==='reports'">
  <div class="export-toolbar"><button class="btn btn-primary" @click="exportReport">↓ 匯出統計報表（Excel）</button></div>
  <div class="stats-cards report-summary-cards"><article><small>充電總次數</small><strong>{{summaryLogs.length}}</strong><span>次｜{{reportLevel===2?'指定日期':'選定期間'}}</span></article><article><small>累計使用時數</small><strong>{{totalUseHours}}</strong><span>小時</span></article><article><small>平均單次使用時間</small><strong class="summary-long">{{averageUseLabel}}</strong><span>每次充電平均</span></article><article><small>設備使用率</small><strong>{{historicalUtilization}}</strong><span>依設備數與期間時數估算</span></article></div>
  <div class="filter-panel report-filter-panel"><div class="filter-field"><label>年度</label><select v-model="reportYear" @change="onReportYearChange"><option v-for="y in reportYears" :key="y" :value="String(y)">{{y}} 年</option></select></div><div class="filter-field"><label>月份（可留空查全年）</label><select v-model="reportMonth" @change="onReportMonthChange"><option value="">全年</option><option v-for="m in 12" :key="m" :value="String(m).padStart(2,'0')">{{m}} 月</option></select></div><div class="filter-field"><label>起始日期</label><input type="date" v-model="dateFrom" /></div><div class="filter-field"><label>結束日期</label><input type="date" v-model="dateTo" /></div><button class="btn btn-outline" @click="applyReportFilters">查詢</button><button class="btn btn-light" @click="clearReportFilters">清除條件</button></div>
  <div v-if="reportLevel===1" class="report-panel"><h3>{{reportMode==='year'?'每月使用次數':'每日使用次數'}}</h3><p v-if="reportMode==='year'">{{reportYear}} 年各月份充電開始次數；點選月份可查看該月每日明細。</p><p v-else>{{fmtDate(appliedFrom)}}～{{fmtDate(appliedTo)}} 每日充電開始次數；點選長條可查看該日明細。</p><div class="daily-chart-wrap"><div class="chart-y-axis"><span v-for="tick in 6" :key="tick">{{Math.round(dailyMax*(6-tick)/5)}}</span></div><div class="daily-bar-chart"><button v-for="d in dailyCounts" :key="d.date" class="daily-bar-item" @click="openReportDay(d.date)" :title="`${d.date}：${d.count} 次`"><span class="daily-bar-value">{{d.count}}</span><i :style="{height:Math.max(2,d.count/dailyMax*100)+'%'}"></i><small>{{reportMode==='year'?d.date:d.date.slice(5).replace('-','/')}}</small></button></div></div><div v-if="!dailyCounts.length" class="empty-cell">目前沒有符合條件的統計資料</div></div>
  <template v-else>
   <div class="report-level-heading"><button class="btn btn-outline" @click="backReportLevel">← 返回上一層</button><strong>統計日期：{{fmtDate(selectedReportDate)}}</strong></div>
   <div class="report-panel"><h3>24 小時使用分布</h3><p>依充電開始時間統計各小時的使用次數。</p><div class="daily-chart-wrap hourly-chart-wrap"><div class="chart-y-axis"><span v-for="tick in 6" :key="tick">{{Math.round(hourlyAxisMax*(6-tick)/5)}}</span></div><div class="bar-chart"> <div v-for="(v,i) in hourlyCounts" :key="i"><b>{{v}}</b><span :style="{height:Math.max(2,(v/hourlyAxisMax)*100)+'%'}"></span><small>{{String(i).padStart(2,'0')}}:00</small></div></div></div><div v-if="!selectedDayLogs.length" class="empty-cell">此日期沒有充電開始紀錄</div></div>
   <div class="report-panel"><h3>各設備使用次數</h3><p>統計 {{fmtDate(selectedReportDate)}} 各設備的充電開始次數。</p><div class="device-chart-with-axis device-bars-single"><div class="device-chart-rows"><div v-for="s in deviceCounts" :key="s.id"><label>{{s.id}}</label><span><i :style="{width:Math.min(100,(s.count/deviceAxisMax)*100)+'%'}"></i></span><b>{{s.count}} 次</b></div></div></div></div>
  </template>
  <div class="note-box">統計以充電開始時間計算；QR Code 發放不計入充電次數。年度查詢顯示每月統計；月份或日期區間查詢顯示每日統計。點選日期後，同頁顯示 24 小時分布及各設備使用次數。匯出為 XLSX 活頁簿，依查詢層級分頁，包含數字資料、合計及原生圖表。展示數據以目前前端紀錄為準，正式環境需串接實際紀錄資料。</div>
 </template>
 <template v-else-if="page==='equipment'">
   <div class="export-toolbar"><button class="btn btn-primary" @click="exportStatusHistory">↓ 匯出設備異動紀錄</button></div>
   
  <div class="stats-cards status-six">
   <article><small>可使用</small><strong>{{stations.filter(s=>s.status==='available').length}}</strong><span>個設備</span></article>
   <article><small>使用中</small><strong>{{stations.filter(s=>s.status==='charging').length}}</strong><span>個設備</span></article>
   <article><small>故障／維修</small><strong>{{stations.filter(s=>['fault','maintenance'].includes(s.status)).length}}</strong><span>個設備</span></article>
   <article><small>離線</small><strong>{{stations.filter(s=>s.status==='offline').length}}</strong><span>個設備</span></article>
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
   <div class="section-heading equipment-status-heading"><div><h3>設備清單</h3><p>顯示 {{filteredStations.length}} 台設備</p></div></div>
   <div class="station-grid">
    <article v-for="s in pagedStations" :key="s.id" class="station-card management-station-card" :class="`station-state-${s.status}`">
     <div class="station-top"><strong>{{s.id}}</strong><span class="status" :class="s.status==='maintenance'?'neutral':s.status">{{statusText(s.status)}}</span></div>
     <div v-if="s.status==='charging'" class="manual-status-message">設備使用中，請先停止操作。</div>
     <template v-else-if="manualStatuses[s.id]">
      <div class="manual-status-heading"><strong>管理者人工設定</strong><span>目前：{{statusText(manualStatuses[s.id])}}</span></div>
      <div class="manual-status-message">此設備已設定{{statusText(manualStatuses[s.id])}}，如需變更請先解除。</div>
      <div v-if="releasingStations[s.id]" class="manual-reason-field"><label>解除原因（必填）</label><input v-model="releaseReasons[s.id]" placeholder="請輸入解除原因" /><div class="manual-release-actions"><button class="btn btn-light" @click="cancelRelease(s)">取消</button><button class="btn btn-primary" @click="confirmRelease(s)">確認解除</button></div></div>
      <button v-else class="btn btn-outline manual-release-btn" @click="beginRelease(s)">解除</button>
     </template>
     <template v-else-if="s.status==='available' || s.status==='offline'">
      <div class="manual-status-heading"><strong>管理者人工設定</strong><span>目前：系統判斷</span></div>
      <label class="manual-status-label">人工狀態</label>
      <div class="manual-status-controls">
       <select v-model="draftManualStatuses[s.id]"><option value="" disabled>請選擇狀態</option><option value="maintenance">維修</option><option value="fault">故障</option></select>
       <button class="btn btn-primary manual-save-btn" :disabled="!draftManualStatuses[s.id] || !String(changeReasons[s.id]||'').trim()" @click="saveManualStatus(s)">儲存</button>
      </div>
      <div v-if="draftManualStatuses[s.id]" class="manual-reason-field"><label>設定原因（必填）</label><input v-model="changeReasons[s.id]" placeholder="請輸入設定原因" /></div>
     </template>
     <div v-else class="manual-status-message">此設備目前無法進行人工設定。</div>
    </article>
   </div>
   <div class="pagination-row"><span>共 {{filteredStations.length}} 台設備｜每頁 10 筆</span><div class="pagination-controls"><button class="btn btn-small btn-outline" :disabled="stationPage<=1" @click="changeStationPage(stationPage-1)">上一頁</button><span>第 {{stationPage}} / {{stationPageCount}} 頁</span><button class="btn btn-small btn-outline" :disabled="stationPage>=stationPageCount" @click="changeStationPage(stationPage+1)">下一頁</button></div></div>
  
    </section>
    <section v-else class="management-history-block">
  <h3>設備異動紀錄</h3>
   <div class="table-summary">設備異動紀錄：{{filteredStatusHistory.length}} 筆</div>
   <div class="table-wrap"><table><thead><tr><th>異動時間</th><th>設備</th><th>原狀態</th><th>新狀態</th><th>變更原因</th><th>操作人員</th></tr></thead><tbody><tr v-for="i in pagedStatusHistory" :key="i.id"><td>{{i.time}}</td><td>{{i.station}}</td><td>{{i.from}}</td><td>{{i.to}}</td><td>{{i.reason}}</td><td>{{i.operator}}</td></tr><tr v-if="!filteredStatusHistory.length"><td colspan="6" class="empty-cell">沒有符合條件的設備異動紀錄</td></tr></tbody></table></div>
   <div class="pagination-row"><span>共 {{filteredStatusHistory.length}} 筆紀錄｜每頁 10 筆</span><div class="pagination-controls"><button class="btn btn-small btn-outline" :disabled="statusHistoryPage<=1" @click="changeStatusHistoryPage(statusHistoryPage-1)">上一頁</button><span>第 {{statusHistoryPage}} / {{statusHistoryPageCount}} 頁</span><button class="btn btn-small btn-outline" :disabled="statusHistoryPage>=statusHistoryPageCount" @click="changeStatusHistoryPage(statusHistoryPage+1)">下一頁</button></div></div>
    </section>
  </div>
  <div class="note-box">使用中設備須先停止操作，待系統判定可使用後，管理者才能設定維修或故障。離線設備亦可設定；設定與解除皆須填寫原因並留下異動紀錄。</div>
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
