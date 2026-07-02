import { JSDOM } from 'jsdom';
import fs from 'fs';
const html = fs.readFileSync('./prototype_A_per_batch.html','utf8');
const errors = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true });
const { window } = dom; const doc = window.document;
window.alert = (m) => { window.__alert = m; errors.push('ALERT: '+m); };
window.onerror = (e) => errors.push('onerror: '+e);
await new Promise(r => setTimeout(r, 300));
const log=[]; const check=(n,c,x='')=>log.push(`${c?'PASS':'FAIL'}  ${n}${x?'  ['+x+']':''}`);
const txt=()=>doc.getElementById('content').textContent;
function screen(){ // infer workflow screen from DOM
  if(doc.getElementById('resetDemoBtn')) return 'wo_complete';
  if(doc.getElementById('continueAfterPalletBtn')) return 'pallet_label';
  if(doc.getElementById('quickFillBtn')) return 'scan';
  if(doc.getElementById('printLabelsBtn')) return 'labels';
  if(doc.getElementById('simulateOkBtn')) return 'awaiting_ok';
  if(doc.getElementById('receiptInput')) return 'awaiting_receipt';
  if(doc.getElementById('woSelect')) return 'setup';
  return '?';
}

// Landing
const an=doc.querySelector('.nav-item.active');
check('lands on dashboard', an?.dataset.view==='dashboard', an?.dataset.view);
check('receipt banner present', !!doc.querySelector('.receipt-banner'));
check('PER BATCH chip active', doc.querySelector('.rb-model.on')?.textContent.trim()==='Per Batch');
check('setup screen default', screen()==='setup', screen());
check('WO select 2 open WOs (+placeholder)', doc.querySelectorAll('#woSelect option').length===3);
const counts={}; doc.querySelectorAll('.nav-count').forEach(e=>counts[e.dataset.count]=e.textContent);
check('nav counts', counts.items==='4'&&counts.manufacturers==='2'&&counts.uom==='3'&&counts.moulds==='3'&&counts.workorders==='2', JSON.stringify(counts));

// Master data row counts
for(const [v,n] of Object.entries({items:4,manufacturers:2,uom:3,moulds:3,workorders:2})){
  window.navigate(v);
  check(`md ${v} = ${n} rows`, doc.querySelectorAll('#content .md-table tbody tr').length===n, doc.querySelectorAll('#content .md-table tbody tr').length+'');
}
// breadcrumb/title update
window.navigate('moulds');
check('title updates', doc.getElementById('pageTitle').textContent==='Moulds & Cavities', doc.getElementById('pageTitle').textContent);

// Add item via form
window.navigate('items');
window.openForm('items',-1);
check('add modal opens', !!doc.getElementById('modalOverlay'));
const mb=doc.getElementById('modalBody');
mb.querySelector('[data-key=code]').value='NEWX';
mb.querySelector('[data-key=desc]').value='Test item';
mb.querySelector('[data-key=partNo]').value='99999999';
window.saveForm('items',-1);
check('modal closed after save', !doc.getElementById('modalOverlay'));
check('items now 5 rows', doc.querySelectorAll('#content .md-table tbody tr').length===5);
check('new NEWX row shown', /NEWX/.test(txt()) && /99999999/.test(txt()));
check('items nav count = 5', doc.querySelector('.nav-count[data-count=items]').textContent==='5');

// Edit + cancel test
window.navigate('manufacturers');
window.openForm('manufacturers',0);
doc.getElementById('modalBody').querySelector('[data-key=location]').value='Chennai EDITED';
window.saveForm('manufacturers',0);
check('edit persisted in table', /Chennai EDITED/.test(txt()));
window.openForm('manufacturers',0);
window.closeForm();
check('cancel/close removes modal', !doc.getElementById('modalOverlay'));

// Workflow WO 19848 -> 8 batches, 1 full pallet
window.navigate('dashboard');
const sel=doc.getElementById('woSelect'); sel.value='19848'; sel.dispatchEvent(new window.Event('change'));
check('start btn enabled', !doc.getElementById('startJobBtn').disabled);
check('preview shows part', /10001582/.test(txt()));
doc.getElementById('startJobBtn').click();
check('-> awaiting_receipt', screen()==='awaiting_receipt', screen());
let guard=0, receipt=242518281, palletCount=0, batchCount=0;
function doReceipt(num){
  const ri=doc.getElementById('receiptInput'); ri.value=String(num); ri.dispatchEvent(new window.Event('input'));
  if(doc.getElementById('confirmReceiptBtn').disabled) throw new Error('confirm disabled');
  doc.getElementById('confirmReceiptBtn').click();
  if(screen()!=='awaiting_ok') throw new Error('not awaiting_ok after confirm: '+screen());
  doc.getElementById('simulateOkBtn').click();
  if(screen()!=='labels') throw new Error('not labels after OK: '+screen());
  doc.getElementById('printLabelsBtn').click();
  if(screen()!=='scan') throw new Error('not scan after print: '+screen());
  batchCount++;
  doc.getElementById('quickFillBtn').click();
}
while(screen()!=='wo_complete' && guard<60){
  guard++;
  const s=screen();
  if(s==='awaiting_receipt') doReceipt(receipt++);
  else if(s==='pallet_label'){ palletCount++; doc.getElementById('continueAfterPalletBtn').click(); }
  else throw new Error('stuck at '+s);
}
check('19848 reaches wo_complete', screen()==='wo_complete', 'guard='+guard);
check('8 batches processed', batchCount===8, batchCount+'');
check('1 pallet generated', palletCount===1, palletCount+'');
check('complete shows WO 19848', /Work Order 19848 complete/.test(txt()));
check('complete shows 8,000 parts', /8,000/.test(txt()));
check('complete shows 8 SAP receipts', /\b8\b[\s\S]*SAP receipts|SAP receipts/.test(txt()));

// reset + run 19849 (partial pallet 8 boxes)
doc.getElementById('resetDemoBtn').click();
check('reset -> setup', screen()==='setup');
const s2=doc.getElementById('woSelect'); s2.value='19849'; s2.dispatchEvent(new window.Event('change'));
doc.getElementById('startJobBtn').click();
guard=0; receipt=242519001; batchCount=0; palletCount=0;
while(screen()!=='wo_complete' && guard<30){
  guard++; const s=screen();
  if(s==='awaiting_receipt') doReceipt(receipt++);
  else if(s==='pallet_label'){ palletCount++; doc.getElementById('continueAfterPalletBtn').click(); }
  else throw new Error('stuck '+s);
}
check('19849 completes', screen()==='wo_complete');
check('19849 = 2 batches', batchCount===2, batchCount+'');
check('19849 shows 2,000 parts', /2,000/.test(txt()));

console.log(log.join('\n'));
const fails=log.filter(l=>l.startsWith('FAIL'));
console.log('\nERRORS: '+(errors.length?errors.join(' | '):'none'));
console.log('SUMMARY: '+log.filter(l=>l.startsWith('PASS')).length+' pass / '+fails.length+' fail');
