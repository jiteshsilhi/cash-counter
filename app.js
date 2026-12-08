
const DB_NAME = "shop-cash-counter";
const DB_VERSION = 1;
const STORE = "days";
let db;
let selectedHistoryKey = null;

const $ = id => document.getElementById(id);
const money = value => new Intl.NumberFormat("en-IN", {style:"currency",currency:"INR",maximumFractionDigits:2}).format(Number(value || 0));
const localDateKey = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
let activeDayKey = localDateKey(new Date());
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
    await putDay(day);
    await renderToday();
    toast("Entry saved");
  };

  amountInput.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();noteInput.focus();}if(e.key==="Escape")renderToday();});
  noteInput.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();commit();}if(e.key==="Escape")renderToday();});
  amountInput.addEventListener("blur",()=>{setTimeout(()=>{if(document.activeElement!==noteInput&&document.activeElement!==amountInput&&amountInput.value.trim())commit();},120);});
  noteInput.addEventListener("blur",()=>{setTimeout(()=>{if(document.activeElement!==amountInput&&document.activeElement!==noteInput&&amountInput.value.trim())commit();},120);});
  (firstField==="note"?noteInput:amountInput).focus();
}

async function editExisting(id,field){
  const day=await getDay(activeDayKey),entry=day.entries.find(e=>e.id===id);
  if(!entry)return;
  const row=document.querySelector(`.saved-row[data-id="${CSS.escape(id)}"]`);
  const cell=row.querySelector(field==="amount"?".amount-cell":".note-cell");
  if(cell.querySelector("input"))return;
  const oldValue=field==="amount"?String(entry.amount):entry.note;
  const input=document.createElement("input");
  input.className="inline-input "+(field==="amount"?"amount-inline":"note-inline");
  input.value=oldValue;
  input.maxLength=field==="note"?48:20;
  input.inputMode=field==="amount"?"decimal":"text";
  input.setAttribute("aria-label",field==="amount"?"Edit amount":"Edit note");
  cell.replaceWith(input);
  input.focus();
  input.select();
  let done=false;

  const save=async()=>{
    if(done)return;
    done=true;
    const latest=await getDay(activeDayKey),target=latest.entries.find(e=>e.id===id);
    if(!target)return;
    if(field==="amount"){
      const parsed=parseAmount(input.value);
      if(!Number.isFinite(parsed)||parsed<=0){toast("Amount unchanged");await renderToday();return;}
      target.amount=parsed;
    }else target.note=input.value.trim();
    await putDay(latest);
    await renderToday();
    toast("Entry updated");
  };

  input.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();save();}if(e.key==="Escape"){done=true;renderToday();}});
  input.addEventListener("blur",save);
}

async function deleteEntry(id){
  const day=await getDay(activeDayKey);
  day.entries=day.entries.filter(e=>e.id!==id);
  await putDay(day);
  await renderToday();
  toast("Entry deleted");
}

async function clearToday(){
  if(!confirm("Delete all of today's entries? Previous dates will remain in history."))return;
  await putDay({dateKey:activeDayKey,entries:[]});
  await renderToday();
  toast("Today's entries cleared");
}

function clearInput(){renderToday();toast("Ready for a new entry");}

async function renderHistory(){
  const days=await getAllDays(),list=$("history-list");
  if(!days.length){
    list.innerHTML='<div class="no-history">No saved collections yet.<br>Your completed days will appear here.</div>';
    return;
  }
  list.innerHTML=days.map(day=>`<button class="history-item" type="button" data-day="${day.dateKey}"><span><span class="history-date">${prettyDate(day.dateKey)}</span><span class="history-meta">${day.entries.length} ${day.entries.length===1?"entry":"entries"}</span></span><span class="history-amount">${money(totalOf(day))}</span></button>`).join("");
  list.querySelectorAll("[data-day]").forEach(b=>b.addEventListener("click",()=>openDay(b.dataset.day)));
}

async function openDay(key){
  selectedHistoryKey=key;
  const day=await getDay(key);
  $("day-title").textContent=prettyDate(key);
  $("day-total").textContent=money(totalOf(day));
  $("day-count").textContent=`${day.entries.length} entries`;
  $("day-entries").innerHTML=day.entries.map((e,i)=>`<div class="day-line"><span>${i+1}.</span><strong>${money(e.amount)}</strong><span>${e.note?safeText(e.note):"—"}</span></div>`).join("");
  $("day-dialog").showModal();
}

// Build a PDF locally without opening a pop-up or print window.
function pdfEscape(value){
  return String(value)
    .replace(/[^\x20-\x7E]/g,ch=>ch==="₹"?"Rs.":"?")
    .replace(/\\/g,"\\\\")
    .replace(/\(/g,"\\(")
    .replace(/\)/g,"\\)");
}

function buildCashPDF(day){
  const lines=[
    "SHOP CASH COLLECTION",
    prettyDate(day.dateKey,{day:"numeric",month:"long",year:"numeric",weekday:"long"}),
    "",
    `Total collected: ${money(totalOf(day)).replace("₹","Rs.")}`,
    "",
    "NO.       AMOUNT                  NOTE",
    "------------------------------------------------------------"
  ];

  day.entries.forEach((entry,index)=>{
    const amount=money(entry.amount).replace("₹","Rs.");
    const note=(entry.note||"-").replace(/\s+/g," ").slice(0,42);
    lines.push(`${index+1}.          ${amount}          ${note}`);
  });

  const pageLines=[];
  for(let i=0;i<lines.length;i+=45)pageLines.push(lines.slice(i,i+45));

  const objects=[];
  const add=value=>{objects.push(value);return objects.length;};
  const catalogId=add("");
  const pagesId=add("");
  const fontId=add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const pageIds=[];

  pageLines.forEach(pageLinesForPage=>{
    const content=[
      "BT",
      "/F1 11 Tf",
      "50 790 Td",
      "14 TL",
      ...pageLinesForPage.flatMap((line,index)=>[
        ...(index===0?[]:["T*"]),
        `(${pdfEscape(line)}) Tj`
      ]),
      "ET"
    ].join("\n");

    const streamId=add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    const pageId=add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${streamId} 0 R >>`);
    pageIds.push(pageId);
  });

  objects[catalogId-1]=`<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId-1]=`<< /Type /Pages /Kids [${pageIds.map(id=>`${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let pdf="%PDF-1.4\n";
  const offsets=[0];
  objects.forEach((object,index)=>{
    offsets.push(pdf.length);
    pdf+=`${index+1} 0 obj\n${object}\nendobj\n`;
  });

  const xrefOffset=pdf.length;
  pdf+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach(offset=>{
    pdf+=`${String(offset).padStart(10,"0")} 00000 n \n`;
  });
  pdf+=`trailer\n<< /Size ${objects.length+1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return new Blob([pdf],{type:"application/pdf"});
}

async function printSelectedDay(){
  if(!selectedHistoryKey)return;

  const day=await getDay(selectedHistoryKey);
  const blob=buildCashPDF(day);
  const file=new File([blob],`Cash-Collection-${day.dateKey}.pdf`,{type:"application/pdf"});

  // Use the native iPhone Share Sheet when supported.
  if(navigator.share && navigator.canShare && navigator.canShare({files:[file]})){
    try{
      await navigator.share({
        files:[file],
        title:`Cash Collection ${day.dateKey}`,
        text:`Daily cash collection report for ${prettyDate(day.dateKey)}`
      });
      return;
    }catch(error){
      if(error && error.name==="AbortError")return;
      console.warn("Native PDF sharing unavailable; using download fallback.",error);
    }
  }

  // Fallback for browsers that do not support sharing files.
  const url=URL.createObjectURL(blob);
  const link=document.createElement("a");
  link.href=url;
  link.download=file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  toast("PDF download started");
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}

$("history-button").addEventListener("click",async()=>{await renderHistory();$("history-dialog").showModal();});
$("close-history").addEventListener("click",()=>$("history-dialog").close());
$("close-day").addEventListener("click",()=>$("day-dialog").close());
$("pdf-button").addEventListener("click",printSelectedDay);
$("clear-input").addEventListener("click",clearInput);
$("reset-day").addEventListener("click",clearToday);

(async()=>{
  try{
    db=await openDatabase();
    await renderToday();
    if("serviceWorker"in navigator){
      navigator.serviceWorker.register("./sw.js").catch(()=>{});
    }
  }catch(e){
    console.error(e);
    toast("Could not open local storage");
  }
})();
