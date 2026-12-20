// Geri al/ileri al yığınları her nesne eklendiğinde o anki TÜM sayfanın
// JSON serileştirmesini tutuyor (delta değil) ve hiç sınırı yoktu — uzun bir
// çözüm oturumunda (çok sayfa, çok vuruş) sınırsız büyüyüp Safari'de "Önemli
// ölçüde bellek kullandığı için yeniden yüklendi" çökmesine yol açıyordu.
// Derinlik zaten pratikte birkaç adımın ötesine geçmiyor; 40 ile sınırlamak
// kullanıcı deneyimini etkilemeden belleği sabit tutar.
const MAX_UNDO_STACK = 40;
// Adım sayısı tek başına yetmiyor: yoğun çizilmiş bir sayfanın JSON'u birkaç MB
// olabilir ve 40 kopyası yüzlerce MB tutar (iPad/iPhone Safari bu yüzden sayfayı
// kapatıp yeniden yükleyebiliyor). JS dizgeleri UTF-16 (karakter başına 2 bayt)
// olduğundan 6 milyon karakter ≈ 12 MB. En az 3 adım her zaman korunur.
const MAX_UNDO_CHARS = 6_000_000;
const MIN_UNDO_STEPS = 3;
export function pushUndoSnapshot(json){
  const st = appState.undoStack;
  st.push(json);
  if(st.length > MAX_UNDO_STACK) st.shift();
  let toplam = 0;
  for(let i = 0; i < st.length; i++) toplam += (st[i] ? st[i].length : 0);
  while(st.length > MIN_UNDO_STEPS && toplam > MAX_UNDO_CHARS){
    toplam -= (st[0] ? st[0].length : 0);
    st.shift();
  }
}

export const appState = {
  user: null,
  theme: 'light',
  aktifDers: null,
  aktifFasikul: null,
  aktifKonu: null,
  aktifAltKonu: null,
  currentPage: 1,
  totalPages: 20,
  pdfTotalPages: 20,
  displayTotalPages: 20,
  visiblePages: [],
  zoom: 100,
  drawTool: 'pen',
  drawColor: '#dc2626',
  brushSize: 3,
  eraserSize: 22,
  testRunning: false,
  timerSec: 0,
  timerInterval: null,
  timerDurationMins: 20,
  timerCountdown: true,
  lastAnswerTime: null,
  timer2minLast: 0,
  altKonuStats: {},
  sorularState: {},
  watchSorularState: {},
  videoWatched: {},
  liveSession: false,
  autoPublishLive: false,   // öğrenci: konumunu öğretmenin izlemesi için sürekli otomatik yayınlar
  watchMode: false,         // öğretmen: bir öğrenciyi canlı izliyor (yalnız dinler, yayın yapmaz)
  _watchStudentUid: null,
  reviewMode: null,         // öğretmen/admin: geçmişe dönük salt-okunur öğrenci fasikül incelemesi ({studentUid, studentName, saved*})
  sharedBoard: false,       // ortak tahta: aynı sayfadaki herkesin kalemi birleşir
  activeQuestionIdx: 0,
  soruListMode: 'tek',
  readingMode: false,
  cevapModalSoruNo: null,
  pdfDocFasikulId: null,
  hatalilar: [
    {ders:'mat',dersAd:'Matematik',konu:'Analitik Düzlem',soruNo:6,tarih:'3 gün önce',yanlisSayisi:2},
    {ders:'fiz',dersAd:'Fizik',konu:'Newton Yasaları',soruNo:2,tarih:'5 gün önce',yanlisSayisi:1},
    {ders:'mat',dersAd:'Matematik',konu:'Analitik Düzlem',soruNo:13,tarih:'1 hafta önce',yanlisSayisi:3}
  ],
  pdfDoc: null,
  drawings: {},
  drawingDims: {},
  drawingLocalEditAt: {},
  drawingRemoteUpdatedAt: {},
  pendingRemoteDrawings: {},
  undoStack: [],
  redoStack: [],
  fabricCanvas: null,
  preferences: {
    sound: true,
    autoNext: true,
    goal: 100,
    timerAlert: true
  },
  cloudIstatistik: null,
  cloudFasikulIstatistik: null,
  cloudSolutionsLoaded: false,
  cloudProfileLoading: false,
  cloudProfileLoaded: false,
  cloudProfileLoadError: false,
  requireCloudManifest: false,
  avatarEmojis: ['🎓','🧑‍🎓','👨‍🎓','👩‍🎓','🦁','🐯','🦊','🦅','🚀','⚡','🔥','🎯','💡','🌟','🏆','🎮','🤖','👾','🧠','🌈'],
  avatarIdx: 0,
  eduDirHandle: null,
  eduDirPermission: 'prompt'
};
