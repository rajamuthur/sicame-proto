import { JSDOM } from 'jsdom';
import fs from 'fs';
const html = fs.readFileSync('./prototype_A_per_batch.html','utf8');
const errors=[];
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true});
const {window}=dom; const doc=window.document;
window.alert=m=>errors.push('ALERT:'+m); window.onerror=e=>errors.push('onerror:'+e);
await new Promise(r=>setTimeout(r,300));
const log=[],check=(n,c,x='')=>log.push(`${c?'PASS':'FAIL'}  ${n}${x?'  ['+x+']':''}`);

check('navToggle button exists', !!doc.getElementById('navToggle'));
const appEl=doc.querySelector('.app');
check('app not collapsed initially', !appEl.classList.contains('nav-collapsed'));
doc.getElementById('navToggle').click();
check('toggle collapses sidebar', appEl.classList.contains('nav-collapsed'));
doc.getElementById('navToggle').click();
check('toggle expands sidebar', !appEl.classList.contains('nav-collapsed'));

window.navigate('items');
check('table wrapped in .table-wrap', !!doc.querySelector('#content .card .table-wrap > table.md-table'));
check('items still 4 rows', doc.querySelectorAll('#content .md-table tbody tr').length===4);

// CSS sanity: th has vertical-align middle + symmetric padding
const css=html;
check('th vertical-align middle in css', /thead th \{[^}]*vertical-align: middle/.test(css));
check('body overflow-x hidden in css', /overflow-x: hidden/.test(css));
check('nav-collapsed width rule present', /\.app\.nav-collapsed \.sidebar \{ width: 66px/.test(css));

// quick workflow smoke (1 batch path for 19849)
window.navigate('dashboard');
const sel=doc.getElementById('woSelect'); sel.value='19849'; sel.dispatchEvent(new window.Event('change'));
doc.getElementById('startJobBtn').click();
const scr=()=>doc.getElementById('resetDemoBtn')?'done':doc.getElementById('continueAfterPalletBtn')?'pallet':doc.getElementById('quickFillBtn')?'scan':doc.getElementById('printLabelsBtn')?'labels':doc.getElementById('simulateOkBtn')?'ok':doc.getElementById('receiptInput')?'receipt':'setup';
check('workflow starts at receipt', scr()==='receipt', scr());
let g=0,r=242519001;
while(scr()!=='done'&&g<20){g++;const s=scr();
 if(s==='receipt'){const ri=doc.getElementById('receiptInput');ri.value=String(r++);ri.dispatchEvent(new window.Event('input'));doc.getElementById('confirmReceiptBtn').click();doc.getElementById('simulateOkBtn').click();doc.getElementById('printLabelsBtn').click();doc.getElementById('quickFillBtn').click();}
 else if(s==='pallet'){doc.getElementById('continueAfterPalletBtn').click();}
 else throw new Error('stuck '+s);}
check('workflow still completes', scr()==='done','g='+g);

console.log(log.join('\n'));
console.log('\nERRORS: '+(errors.length?errors.join(' | '):'none'));
console.log('SUMMARY: '+log.filter(l=>l.startsWith('PASS')).length+' pass / '+log.filter(l=>l.startsWith('FAIL')).length+' fail');
