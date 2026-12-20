/** Geri al yığını bellek sınırı.  Çalıştırma: node tests/geriAl.test.js */
import { appState, pushUndoSnapshot } from '../src/state/appState.js';
let pass=0, fail=0;
const ok=(d,c,x='')=>{ if(c){pass++;console.log(`  \x1b[32m✓\x1b[0m ${d}`);} else {fail++;console.log(`  \x1b[31m✗ ${d}\x1b[0m ${x}`);} };

console.log('\n▶ Küçük sayfalar (eski davranış korunur)');
appState.undoStack = [];
for(let i=0;i<60;i++) pushUndoSnapshot('x'.repeat(1000)+i);
ok('adım sayısı 40 ile sınırlı', appState.undoStack.length === 40, String(appState.undoStack.length));
ok('en yeni adım duruyor', appState.undoStack.at(-1).endsWith('59'));

console.log('\n▶ Büyük sayfalar (boyuta göre kırpma)');
appState.undoStack = [];
for(let i=0;i<40;i++) pushUndoSnapshot('y'.repeat(1_000_000)+'#'+i);   // her biri ~1M karakter
const toplam = appState.undoStack.reduce((a,s)=>a+s.length,0);
ok('toplam boyut sınırın altında', toplam <= 6_000_100, String(toplam));
ok('birkaç adım hâlâ geri alınabilir (≥3)', appState.undoStack.length >= 3, String(appState.undoStack.length));
ok('en yeni adım korunur', appState.undoStack.at(-1).endsWith('#39'));

console.log('\n▶ Tek dev adım yine de saklanır');
appState.undoStack = [];
for(let i=0;i<3;i++) pushUndoSnapshot('z'.repeat(9_000_000));
ok('en az 3 adım korunur', appState.undoStack.length === 3, String(appState.undoStack.length));

console.log(`\n${'═'.repeat(50)}\n  Toplam: ${pass+fail} test | ${pass} geçti | ${fail} başarısız\n`);
process.exit(fail?1:0);
