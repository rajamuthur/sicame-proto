import { JSDOM } from 'jsdom';
import fs from 'fs';

function run(file, opts) {
  const html = fs.readFileSync(file,'utf8');
  const errors=[];
  const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true});
  const {window}=dom; const doc=window.document;
  window.alert=m=>errors.push('ALERT:'+m); window.onerror=e=>errors.push('onerror:'+e);
  return new Promise(res=>setTimeout(()=>res({window,doc,errors}),300));
}
const log=[]; const check=(n,c,x='')=>log.push(`${c?'PASS':'FAIL'}  ${n}${x?'  ['+x+']':''}`);

function scr(doc){
  if(doc.getElementById('resetDemoBtn')) return 'wo_complete';
  if(doc.getElementById('continueAfterPalletBtn')) return 'pallet_label';
  if(doc.getElementById('quickFillBtn')) return 'scan';
  if(doc.getElementById('printLabelsBtn')) return 'labels';
  if(doc.getElementById('receiptInput')) return 'awaiting_receipt';
  if(doc.getElementById('simulateOkBtn')) return 'awaiting_ok';
  if(doc.getElementById('woSelect')) return 'setup';
  return '?';
}
function batchOK(doc,window){ // from awaiting_ok: OK -> labels -> print -> scan -> quickfill
  doc.getElementById('simulateOkBtn').click();
  if(scr(doc)!=='labels') throw new Error('not labels after OK: '+scr(doc));
  doc.getElementById('printLabelsBtn').click();
  if(scr(doc)!=='scan') throw new Error('not scan after print: '+scr(doc));
  doc.getElementById('quickFillBtn').click();
}

// ══════════════ PROTOTYPE B (per-pallet) ══════════════
{
  const {window,doc,errors}=await run('./prototype_B_per_pallet.html');
  log.push('── PROTOTYPE B ──');
  check('B lands dashboard', doc.querySelector('.nav-item.active')?.dataset.view==='dashboard');
  check('B PER PALLET chip active', doc.querySelector('.rb-model.on')?.textContent.trim()==='Per Pallet', doc.querySelector('.rb-model.on')?.textContent.trim());
  check('B proto pill per-pallet', /PER-PALLET/.test(doc.querySelector('.proto-pill').textContent));
  // master data still intact
  window.navigate('items'); check('B items 4 rows', doc.querySelectorAll('#content .md-table tbody tr').length===4);
  window.navigate('workorders'); check('B workorders 2 rows', doc.querySelectorAll('#content .md-table tbody tr').length===2);
  // run WO 19848
  window.navigate('dashboard');
  const sel=doc.getElementById('woSelect'); sel.value='19848'; sel.dispatchEvent(new window.Event('change'));
  doc.getElementById('startJobBtn').click();
  check('B starts at awaiting_receipt', scr(doc)==='awaiting_receipt', scr(doc));
  let receiptScreens=0, guard=0;
  while(scr(doc)!=='wo_complete' && guard<80){
    guard++; const s=scr(doc);
    if(s==='awaiting_receipt'){ receiptScreens++; const ri=doc.getElementById('receiptInput'); ri.value='24251828'+receiptScreens; ri.dispatchEvent(new window.Event('input')); doc.getElementById('confirmReceiptBtn').click(); }
    else if(s==='awaiting_ok'){ batchOK(doc,window); }
    else if(s==='pallet_label'){ doc.getElementById('continueAfterPalletBtn').click(); }
    else throw new Error('B stuck '+s);
  }
  check('B 19848 completes', scr(doc)==='wo_complete', 'guard='+guard);
  check('B only ONE receipt entered for 8 batches', receiptScreens===1, receiptScreens+' receipt screens');
  check('B complete shows 1 SAP receipt', /<div class="csv">1<\/div><div class="csk">SAP receipts/.test(doc.getElementById('content').innerHTML));
  check('B complete WO 19848', /Work Order 19848 complete/.test(doc.getElementById('content').textContent));
  check('B no JS errors', errors.length===0, errors.join('|'));
}

// ══════════════ PROTOTYPE C (operator) ══════════════
{
  const {window,doc,errors}=await run('./prototype_C_operator_determined.html');
  log.push('── PROTOTYPE C ──');
  check('C lands dashboard', doc.querySelector('.nav-item.active')?.dataset.view==='dashboard');
  check('C OPERATOR chip active', doc.querySelector('.rb-model.on')?.textContent.trim()==='Operator', doc.querySelector('.rb-model.on')?.textContent.trim());
  check('C proto pill operator', /OPERATOR/.test(doc.querySelector('.proto-pill').textContent));
  window.navigate('moulds'); check('C moulds 3 rows', doc.querySelectorAll('#content .md-table tbody tr').length===3);
  // run WO 19848 keeping ONE receipt (no switch)
  window.navigate('dashboard');
  let sel=doc.getElementById('woSelect'); sel.value='19848'; sel.dispatchEvent(new window.Event('change'));
  doc.getElementById('startJobBtn').click();
  check('C starts at awaiting_receipt', scr(doc)==='awaiting_receipt', scr(doc));
  // set initial receipt
  let ri=doc.getElementById('receiptInput'); ri.value='242518281'; ri.dispatchEvent(new window.Event('input')); doc.getElementById('confirmReceiptBtn').click();
  check('C -> awaiting_ok after set receipt', scr(doc)==='awaiting_ok', scr(doc));
  check('C switch button present on OK', !!doc.getElementById('switchReceiptBtn'));
  let guard=0;
  while(scr(doc)!=='wo_complete' && guard<80){
    guard++; const s=scr(doc);
    if(s==='awaiting_ok'){ batchOK(doc,window); }
    else if(s==='pallet_label'){ doc.getElementById('continueAfterPalletBtn').click(); }
    else if(s==='awaiting_receipt'){ ri=doc.getElementById('receiptInput'); ri.value='999999'; ri.dispatchEvent(new window.Event('input')); doc.getElementById('confirmReceiptBtn').click(); }
    else throw new Error('C stuck '+s);
  }
  check('C 19848 completes (no switch)', scr(doc)==='wo_complete', 'guard='+guard);
  check('C complete shows 1 SAP receipt', /<div class="csv">1<\/div><div class="csk">SAP receipts/.test(doc.getElementById('content').innerHTML));

  // re-run with a SWITCH after batch 1
  doc.getElementById('resetDemoBtn').click();
  sel=doc.getElementById('woSelect'); sel.value='19848'; sel.dispatchEvent(new window.Event('change'));
  doc.getElementById('startJobBtn').click();
  ri=doc.getElementById('receiptInput'); ri.value='242518281'; ri.dispatchEvent(new window.Event('input')); doc.getElementById('confirmReceiptBtn').click();
  // batch 1
  batchOK(doc,window);
  // now at awaiting_ok for batch 2 -> switch receipt
  check('C at OK before switch', scr(doc)==='awaiting_ok', scr(doc));
  doc.getElementById('switchReceiptBtn').click();
  check('C switch -> awaiting_receipt', scr(doc)==='awaiting_receipt', scr(doc));
  check('C cancel button shown when switching', !!doc.getElementById('cancelSwitchBtn'));
  ri=doc.getElementById('receiptInput'); ri.value='242519999'; ri.dispatchEvent(new window.Event('input')); doc.getElementById('confirmReceiptBtn').click();
  check('C back to awaiting_ok after switch', scr(doc)==='awaiting_ok', scr(doc));
  // finish remaining batches
  guard=0;
  while(scr(doc)!=='wo_complete' && guard<80){
    guard++; const s=scr(doc);
    if(s==='awaiting_ok') batchOK(doc,window);
    else if(s==='pallet_label') doc.getElementById('continueAfterPalletBtn').click();
    else throw new Error('C stuck2 '+s);
  }
  check('C completes after switch', scr(doc)==='wo_complete');
  check('C shows 2 SAP receipts after switch', /<div class="csv">2<\/div><div class="csk">SAP receipts/.test(doc.getElementById('content').innerHTML));
  check('C no JS errors', errors.length===0, errors.join('|'));
}

console.log(log.join('\n'));
const fails=log.filter(l=>l.startsWith('FAIL'));
console.log('\nSUMMARY: '+log.filter(l=>l.startsWith('PASS')).length+' pass / '+fails.length+' fail');
