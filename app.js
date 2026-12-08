const DB_NAME = "shop-cash-counter";
const DB_VERSION = 1;
const STORE = "days";
let db;
let activeDayKey = localDateKey(new Date());
let selectedHistoryKey = null;

const $ = id => document.getElementById(id);
const money = value => new Intl.NumberFormat("en-IN", {style:"currency",currency:"INR",maximumFractionDigits:2}).format(Number(value || 0));
const localDateKey = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
const dateFromKey = key => new Date(`${key}T12:00:00`);
const prettyDate = (key, options={day:"numeric",month:"short",year:"numeric",weekday:"short"}) => dateFromKey(key).toLocaleDateString("en-IN",options);
const safeText = value => String(value).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const totalOf = day => day.entries.reduce((sum,e)=>sum+Number(e.amount),0);

function openDatabase(){return new Promise((resolve,reject)=>{const r=indexedDB.open(DB_NAME,DB_VERSION);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(STORE))r.result.createObjectStore(STORE,{keyPath:"dateKey"});};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function store(mode="readonly"){return db.transaction(STORE,mode).objectStore(STORE);}
function getDay(key){return new Promise((resolve,reject)=>{const r=store().get(key);r.onsuccess=()=>resolve(r.result||{dateKey:key,entries:[]});r.onerror=()=>reject(r.error);});}
function getAllDays(){return new Promise((resolve,reject)=>{const r=store().getAll();r.onsuccess=()=>resolve((r.result||[]).sort((a,b)=>b.dateKey.localeCompare(a.dateKey)));r.onerror=()=>reject(r.error);});}
function putDay(day){return new Promise((resolve,reject)=>{const s=store("readwrite"),r=day.entries.length?s.put(day):s.delete(day.dateKey);r.onsuccess=resolve;r.onerror=()=>reject(r.error);});}
function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),1900);}
function parseAmount(value){const v=value.trim().replace(/,/g,"");if(!/^\d+(\.\d{1,2})?$/.test(v))return NaN;return Number(v);}

async function renderToday(){
  activeDayKey=localDateKey(new Date());
  const day=await getDay(activeDayKey);
  $("today-date").textContent=prettyDate(activeDayKey);
  $("total").textContent=money(totalOf(day));
  $("entry-count").textContent=`${day.entries.length} ${day.entries.length===1?"entry":"entries"}`;
  const rows=day.entries.map((entry,index)=>rowHTML(entry,index+1)).join("");
  // Always render one ready-to-use blank row at the bottom.
  $("entries").innerHTML=rows+blankRowHTML(day.entries.length+1);
  wireRows();
}
function rowHTML(entry,number){
  return `<div class="entry-row saved-row" data-id="${safeText(entry.id)}">
    <span class="entry-number">${number}.</span>
    <button class="cell-button amount-cell" type="button" data-edit="amount" aria-label="Edit amount">${money(entry.amount)}</button>
    <button class="cell-button note-cell" type="button" data-edit="note" aria-label="Edit note">${entry.note?safeText(entry.note):'<span class="placeholder">Add note</span>'}</button>
    <button class="delete-entry" type="button" aria-label="Delete entry" title="Delete">×</button>
  </div>`;
}
function blankRowHTML(number){
  return `<div class="entry-row blank-row" id="blank-row">
    <span class="entry-number">${number}.</span>
    <button class="cell-button blank-amount" type="button" data-new="amount"><span class="placeholder">Tap to enter</span></button>
    <button class="cell-button blank-note" type="button" data-new="note"><span class="placeholder">Optional note</span></button>
    <span class="blank-plus">＋</span>
  </div>`;
}
function wireRows(){
  document.querySelectorAll(".saved-row").forEach(row=>{
    row.querySelectorAll("[data-edit]").forEach(button=>button.addEventListener("click",()=>editExisting(row.dataset.id,button.dataset.edit)));
    row.querySelector(".delete-entry").addEventListener("click",()=>deleteEntry(row.dataset.id));
  });
  document.querySelectorAll("[data-new]").forEach(button=>button.addEventListener("click",()=>createEntry(button.dataset.new)));
}
async function createEntry(firstField){
  const row=$("blank-row");
  if(row.querySelector("input"))return;
  const amountCell=row.querySelector(".blank-amount");
  const noteCell=row.querySelector(".blank-note");
  amountCell.innerHTML='<input class="inline-input amount-inline" type="text" inputmode="decimal" placeholder="0.00" aria-label="Amount">';
  noteCell.innerHTML='<input class="inline-input note-inline" type="text" maxlength="48" placeholder="Note (optional)" aria-label="Note">';
  const amountInput=row.querySelector(".amount-inline"),noteInput=row.querySelector(".note-inline");
  const commit=async()=>{
    if(row.dataset.committing==="1")return;
    const amount=parseAmount(amountInput.value);
    if(!Number.isFinite(amount)||amount<=0){if(amountInput.value.trim())toast("Enter a valid amount");amountInput.focus();return;}
    row.dataset.committing="1";
    const day=await getDay(activeDayKey);
    day.entries.push({id:crypto.randomUUID?crypto.randomUUID():`${Date.now()}-${Math.random()}`,amount,note:noteInput.value.trim(),createdAt:new Date().toISOString()});
    await putDay(day);await renderToday();toast("Entry saved");
  };
  amountInput.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();noteInput.focus();}if(e.key==="Escape")renderToday();});
  noteInput.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();commit();}if(e.key==="Escape")renderToday();});
  amountInput.addEventListener("blur",()=>{setTimeout(()=>{if(document.activeElement!==noteInput&&document.activeElement!==amountInput&&amountInput.value.trim())commit();},120);});
  noteInput.addEventListener("blur",()=>{setTimeout(()=>{if(document.activeElement!==amountInput&&document.activeElement!==noteInput&&amountInput.value.trim())commit();},120);});
  (firstField==="note"?noteInput:amountInput).focus();
}
async function editExisting(id,field){
  const day=await getDay(activeDayKey),entry=day.entries.find(e=>e.id===id);if(!entry)return;
  const row=document.querySelector(`.saved-row[data-id="${CSS.escape(id)}"]`);
  const cell=row.querySelector(field==="amount"?".amount-cell":".note-cell");
  if(cell.querySelector("input"))return;
  const oldValue=field==="amount"?String(entry.amount):entry.note;
  const input=document.createElement("input");
  input.className="inline-input "+(field==="amount"?"amount-inline":"note-inline");
  input.value=oldValue;input.maxLength=field==="note"?48:20;
  input.inputMode=field==="amount"?"decimal":"text";
  input.setAttribute("aria-label",field==="amount"?"Edit amount":"Edit note");
  cell.replaceWith(input);input.focus();input.select();
  let done=false;
  const save=async()=>{
    if(done)return;done=true;
    const latest=await getDay(activeDayKey),target=latest.entries.find(e=>e.id===id);
    if(!target)return;
    if(field==="amount"){
      const parsed=parseAmount(input.value);
      if(!Number.isFinite(parsed)||parsed<=0){toast("Amount unchanged");await renderToday();return;}
      target.amount=parsed;
    }else target.note=input.value.trim();
    await putDay(latest);await renderToday();toast("Entry updated");
  };
  input.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();save();}if(e.key==="Escape"){done=true;renderToday();}});
  input.addEventListener("blur",save);
}
async function deleteEntry(id){const day=await getDay(activeDayKey);day.entries=day.entries.filter(e=>e.id!==id);await putDay(day);await renderToday();toast("Entry deleted");}
async function clearToday(){if(!confirm("Delete all of today's entries? Previous dates will remain in history."))return;await putDay({dateKey:activeDayKey,entries:[]});await renderToday();toast("Today's entries cleared");}
function clearInput(){renderToday();toast("Ready for a new entry");}

async function renderHistory(){
  const days=await getAllDays(),list=$("history-list");
  if(!days.length){list.innerHTML='<div class="no-history">No saved collections yet.<br>Your completed days will appear here.</div>';return;}
  list.innerHTML=days.map(day=>`<button class="history-item" type="button" data-day="${day.dateKey}"><span><span class="history-date">${prettyDate(day.dateKey)}</span><span class="history-meta">${day.entries.length} ${day.entries.length===1?"entry":"entries"}</span></span><span class="history-amount">${money(totalOf(day))}</span></button>`).join("");
  list.querySelectorAll("[data-day]").forEach(b=>b.addEventListener("click",()=>openDay(b.dataset.day)));
}
async function openDay(key){
  selectedHistoryKey=key;const day=await getDay(key);
  $("day-title").textContent=prettyDate(key);$("day-total").textContent=money(totalOf(day));$("day-count").textContent=`${day.entries.length} entries`;
  $("day-entries").innerHTML=day.entries.map((e,i)=>`<div class="day-line"><span>${i+1}.</span><strong>${money(e.amount)}</strong><span>${e.note?safeText(e.note):"—"}</span></div>`).join("");
  $("day-dialog").showModal();
}
async function printSelectedDay(){
  if(!selectedHistoryKey)return;const day=await getDay(selectedHistoryKey);
  const rows=day.entries.map((e,i)=>`<tr><td>${i+1}</td><td class="amount">${money(e.amount)}</td><td>${e.note?safeText(e.note):"—"}</td></tr>`).join("");
  const html=`<!doctype html><html><head><meta charset="utf-8"><title>Cash Collection ${day.dateKey}</title><style>body{font-family:Arial,sans-serif;color:#18231e;padding:32px}h1{font-size:23px;margin:0 0 5px}.date{color:#66736b;font-size:13px}.total{font-size:19px;font-weight:bold;margin:24px 0 18px}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:11px 8px;border-bottom:1px solid #ddd;font-size:12px}th{background:#f2f5f2;font-size:10px;letter-spacing:1px}.amount{font-weight:bold;white-space:nowrap}@media print{body{padding:0}}</style></head><body><h1>Shop Cash Collection</h1><div class="date">${prettyDate(day.dateKey,{day:"numeric",month:"long",year:"numeric",weekday:"long"})}</div><div class="total">Total collected: ${money(totalOf(day))}</div><table><thead><tr><th>NO.</th><th>AMOUNT</th><th>NOTE</th></tr></thead><tbody>${rows}</tbody></table><script>window.onload=()=>setTimeout(()=>window.print(),250)<\/script></body></html>`;
  const win=window.open("","_blank");if(!win){toast("Allow pop-ups to create PDF");return;}win.document.open();win.document.write(html);win.document.close();
}

$("history-button").addEventListener("click",async()=>{await renderHistory();$("history-dialog").showModal();});
$("close-history").addEventListener("click",()=>$("history-dialog").close());
$("close-day").addEventListener("click",()=>$("day-dialog").close());
$("pdf-button").addEventListener("click",printSelectedDay);
$("clear-input").addEventListener("click",clearInput);
$("reset-day").addEventListener("click",clearToday);

(async()=>{try{db=await openDatabase();await renderToday();if("serviceWorker"in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});}catch(e){console.error(e);toast("Could not open local storage");}})();
