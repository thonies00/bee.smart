/* BeeSmart Tahap 41 — direktori siswa wali kelas: normalisasi RPC + fallback RLS. */
(function(w){
 'use strict';
 const db=()=>{if(!w.BeeSmartDB)throw new Error('Client BeeSmart belum siap.');return w.BeeSmartDB.getClient();};
 const iso=v=>String(v||'').slice(0,10);
 const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const monthOf=d=>String(d||'').slice(0,7);
 const num=v=>{const n=Number(v);return Number.isFinite(n)?n:0;};
 async function rows(label,q){const r=await q;if(r.error)throw new Error(label+': '+r.error.message);return r.data||[];}
 async function pagedRows(label,buildQuery){
  const out=[]; let from=0;
  for(;;){
   const r=await buildQuery().range(from,from+999);
   if(r.error)throw new Error(label+': '+r.error.message);
   const page=r.data||[]; out.push(...page);
   if(page.length<1000)break;
   from+=1000;
  }
  return out;
 }
 const dateKey=d=>String(d||'').slice(0,10);
 const dateRange=(start,end)=>{
  const out=[]; const a=new Date(start+'T12:00:00Z'), b=new Date(end+'T12:00:00Z');
  if(!Number.isFinite(a.getTime())||!Number.isFinite(b.getTime())||a>b)return out;
  for(let x=new Date(a);x<=b;x.setUTCDate(x.getUTCDate()+1))out.push(x.toISOString().slice(0,10));
  return out;
 };
 const labelDate=(d,kind)=>{
  const dt=new Date(d+'T12:00:00Z');
  const opts=kind==='month'?{month:'short',year:'numeric',timeZone:'UTC'}:{day:'2-digit',month:'short',timeZone:'UTC'};
  return new Intl.DateTimeFormat('id-ID',opts).format(dt);
 };
 async function optional(label,q){try{return {data:await rows(label,q),error:null};}catch(e){return {data:[],error:label+' — '+e.message};}}
 function normalizeDirectory(data, depth){
   depth=depth||0;
   if(depth>4||data==null) return [];
   if(Array.isArray(data)) return data;
   if(typeof data==='string'){try{return normalizeDirectory(JSON.parse(data),depth+1);}catch(_){return [];}}
   if(typeof data!=='object') return [];
   const keys=['rows','students','siswa','daftar','directory','student_directory','records','data','result','payload'];
   for(const key of keys){if(data[key]!==undefined){const found=normalizeDirectory(data[key],depth+1);if(found.length||Array.isArray(data[key]))return found;}}
   return [];
 }
 function normalizeStudent(p){
   const get=(keys,fallback)=>{for(const k of keys){if(p&&p[k]!==undefined&&p[k]!==null&&String(p[k]).trim()!=='')return p[k];}return fallback;};
   const nisn=String(get(['nisn','NISN','student_nisn','nomor_induk'],'')).trim();
   const nama=String(get(['nama','name','nama_siswa','nama_lengkap','full_name','student_name'],'')).trim();
   const role=String(get(['role','user_role','jenis_akun','account_type'],'siswa')).trim();
   let status=String(get(['status_siswa','status','student_status','active_status'],'')).trim();
   if(!status&&typeof(p&&p.is_active)==='boolean')status=p.is_active?'aktif':'nonaktif';
   if(!status)status='unknown';
   return {nisn,nama,role,status_siswa:status};
 }
 async function getDirectory(client){
   const diagnostics={}; let rpcRows=[];
   const auth=await client.auth.getUser();
   if(auth.error) diagnostics.authError=auth.error.message;
   diagnostics.authUserId=auth.data&&auth.data.user?auth.data.user.id:null;
   try {
     const rpc=await client.schema('public').rpc('beesmart_teacher_student_directory');
     if(rpc.error) diagnostics.rpcError=rpc.error.message;
     else { rpcRows=normalizeDirectory(rpc.data); diagnostics.rpcShape=Array.isArray(rpc.data)?'array':typeof rpc.data; diagnostics.rpcCount=rpcRows.length; }
   } catch(e){diagnostics.rpcError=e.message;}
   const clean=rpcRows.map(normalizeStudent).filter(p=>p.nisn&&p.nama&&(/siswa|student/i.test(p.role)));
   diagnostics.inactiveIncluded=true;
   if(clean.length){diagnostics.source='rpc';return {rows:clean,source:'public.beesmart_teacher_student_directory',diagnostic:diagnostics};}
   // Query langsung pada schema beesmart; RLS tetap aktif dan menjadi batas akses.
   try {
     const direct=[];
     for(let from=0;;from+=1000){
       const page=await rows('SELECT profiles ditolak',client.schema('beesmart').from('profiles').select('nisn,nama,role,status_siswa').ilike('role','%siswa%').order('nama',{ascending:true}).order('nisn',{ascending:true}).range(from,from+999));
       direct.push(...page); if(page.length<1000) break;
     }
     diagnostics.directCount=direct.length;
      const filtered=direct.map(normalizeStudent).filter(p=>p.nisn&&p.nama&&(/siswa|student/i.test(p.role)));
      diagnostics.inactiveIncluded=true;
     if(filtered.length){diagnostics.source='direct-rls';return {rows:filtered,source:'beesmart.profiles (RLS)',diagnostic:diagnostics};}
   } catch(e){diagnostics.directError=e.message;}
   throw new Error('Direktori wali kelas kosong. Diagnostik: '+JSON.stringify(diagnostics)+'. Periksa hasil RPC dan kebijakan SELECT RLS; jangan menonaktifkan RLS.');
 }
 async function getDashboard(dateFilter,nisnFilter){
  const auth=await w.BeeSmartDB.getCurrentSession();
  if(!auth||!auth.profile||!String(auth.profile.role||'').toLowerCase().includes('wali'))throw new Error('Dashboard ini hanya untuk akun wali kelas.');
  const c=db(),date=iso(dateFilter)||today(),month=monthOf(date);
  const [periods,directory]=await Promise.all([rows('Periode gagal dibaca',c.from('monitoring_periods').select('*').order('tanggal_mulai',{ascending:false})),getDirectory(c)]);
  const profiles=directory.rows,activePeriods=periods.filter(x=>String(x.status||'').toLowerCase()==='aktif'||x.is_active===true);
  if(activePeriods.length>1)throw new Error('Terdapat lebih dari satu periode aktif. Dashboard dihentikan agar data tidak tercampur.');
  const period=activePeriods[0]||null;
  if(!period)return {status:'success',period:null,totalSiswa:profiles.length,sudahMengisi:0,belumMengisi:profiles.length,siswaList:profiles.map(p=>({nisn:p.nisn,nama:p.nama,status:'Menunggu Pengisian',habitTerisi:0,totalHabit:0,skorTotal:0,streak:0,level:0,nominalSedekah:0})),directoryRows:profiles.length,directorySource:directory.source,directoryDiagnostic:directory.diagnostic,partial:true,notice:'Belum ada periode pemantauan aktif.',tables:{classAverages:{harian:[],mingguan:[],bulanan:[]},habitAverages:[]}};
  const pid=period.period_id||period.id;if(!pid)throw new Error('ID periode aktif tidak ditemukan.');
  const [habits,entriesAll,streaks,sedekah,validations,journals,presensi,puasa,badges]=await Promise.all([
   rows('Konfigurasi habit gagal dibaca',c.from('habit_config').select('*')),
   pagedRows('Riwayat habit gagal dibaca',()=>c.from('habit_entries').select('*').eq('period_id',pid).gte('tanggal',dateKey(period.tanggal_mulai)||date).lte('tanggal',date).order('tanggal',{ascending:true}).order('nisn',{ascending:true})),
   rows('Streak gagal dibaca',c.from('streak_status').select('*').eq('period_id',pid)),
   optional('Sedekah gagal dibaca',c.from('sedekah_logs').select('*').eq('period_id',pid)),
   optional('Validasi orang tua gagal dibaca',c.from('parent_validations').select('*').eq('period_id',pid).gte('tanggal',month+'-01').lte('tanggal',date)),
   optional('Jurnal gagal dibaca',c.from('journals').select('*').eq('period_id',pid).gte('tanggal',month+'-01').lte('tanggal',date)),
   optional('Presensi gagal dibaca',c.from('presensi_logs').select('*').eq('period_id',pid).eq('tanggal',date)),
   optional('Puasa gagal dibaca',c.from('puasa_logs').select('*').eq('period_id',pid).eq('tanggal',date)),
   optional('Koleksi lencana gagal dibaca',c.from('streak_badges').select('id,nisn,period_id,level,level_name,streak_at_award,awarded_at').eq('period_id',pid).order('level',{ascending:true}))
  ]);
  const entries=entriesAll.filter(e=>dateKey(e.tanggal)===date);
  const cfg=habits.filter(h=>h.is_active!==false&&String(h.is_active??'true').toLowerCase()!=='false');
  const allProfiles=profiles.map(normalizeStudent).filter(p=>/siswa|student/i.test(p.role)&&p.nisn&&p.nama).sort((a,b)=>a.nama.localeCompare(b.nama,'id'));
  if(!allProfiles.length)throw new Error('Direktori mengembalikan '+profiles.length+' baris, tetapi tidak ada profil siswa lengkap.');
  const selected=nisnFilter&&nisnFilter!=='all'?allProfiles.filter(p=>String(p.nisn)===String(nisnFilter)):allProfiles;
  const entryMap={};entries.forEach(e=>{const n=String(e.nisn||'');(entryMap[n]||(entryMap[n]={nisn:n,habits:{},score:0})).habits[String(e.habit_id||'')]=e.jawaban==null?'':String(e.jawaban);entryMap[n].score+=num(e.skor);});
  const streakMap={};streaks.forEach(s=>{streakMap[String(s.nisn)]=s;});
  const badgeMap={};badges.data.forEach(b=>{const n=String(b.nisn||'');(badgeMap[n]||(badgeMap[n]=[])).push(b);});
  const sumMap={},sedekahMonths={};sedekah.data.forEach(r=>{const n=String(r.nisn),m=monthOf(r.tanggal);if(m===month)sumMap[n]=(sumMap[n]||0)+num(r.nominal);if(!sedekahMonths[m])sedekahMonths[m]={rawMonth:m,label:m,total:0,map:{}};const g=sedekahMonths[m];g.total+=num(r.nominal);if(!g.map[n])g.map[n]={nama:r.nama||'',nominal:0};g.map[n].nominal+=num(r.nominal);});
  const sedekahBanyakBulan=Object.keys(sedekahMonths).sort().reverse().map(m=>({rawMonth:m,label:m,total:sedekahMonths[m].total,list:Object.values(sedekahMonths[m].map).sort((a,b)=>b.nominal-a.nominal)}));
  const validationMap={};validations.data.forEach(r=>{validationMap[String(r.nisn)]=r;});const presensiMap={};presensi.data.forEach(r=>{presensiMap[String(r.nisn)]=r;});
  const puasaRows=puasa.data.map(r=>({nisn:r.nisn,nama:r.nama||'',tanggal:iso(r.tanggal),jenis:r.jenis_puasa||'',status:r.status||''}));
  const siswaList=selected.map(p=>{const n=p.nisn,entry=entryMap[n],answered=entry?cfg.filter(h=>String(entry.habits[String(h.id)]||'').trim()!=='').length:0,total=cfg.length,complete=total>0&&answered===total,st=streakMap[n]||{},v=validationMap[n]||null,pr=presensiMap[n]||null;return {nisn:n,nama:p.nama,status:complete?'Sudah Mengisi':(date>=today()?'Menunggu Pengisian':'Belum Mengisi'),statusSiswa:p.status_siswa,habitTerisi:answered,totalHabit:total,skorTotal:entry?entry.score:0,streak:num(st.streak_count),level:num(st.level),streakBadges:badgeMap[n]||[],streakBadgeCount:(badgeMap[n]||[]).length,nominalSedekah:sumMap[n]||0,preStatus:pr?pr.status:'',preKet:pr?pr.keterangan||'':'',validasiStatus:v?v.status:'Belum ada validasi',validasiCatatan:v?v.catatan||'':'',habits:entry?entry.habits:{}};});
  const completeCount=siswaList.filter(s=>s.status==='Sudah Mengisi').length;
  // Nama properti mengikuti kontrak yang dibaca index.html: res.jurnalList.
  // Sebelumnya variabel journalList dideklarasikan, tetapi jurnalList yang dikembalikan tidak ada.
  const jurnalList=journals.data.map(r=>({tgl:iso(r.tanggal),nisn:r.nisn,nama:r.nama||'',kebaikan:r.kebaikan||'',kesalahan:r.kesalahan||'',target:r.target||'',bantuan:r.parent_help||''}));
  // Hitung tabel rata-rata dari seluruh entri periode sampai tanggal filter.
  // Hari tanpa entri tetap masuk sebagai 0 agar denominator kalender konsisten.
  const maxScoreByHabit=new Map();
  const optionScores=new Map();
  cfg.forEach(h=>{
   let opts=h.pilihan_jawaban, scores=h.skor_jawaban;
   if(typeof opts==='string'){try{opts=JSON.parse(opts);}catch(_){opts=[];}}
   if(typeof scores==='string'){try{scores=JSON.parse(scores);}catch(_){scores=[];}}
   if(!Array.isArray(opts))opts=[]; if(!Array.isArray(scores))scores=[];
   const numericScores=scores.map(num);
   maxScoreByHabit.set(String(h.id),numericScores.length?Math.max(...numericScores):0);
   optionScores.set(String(h.id),{opts,scores:numericScores});
  });
  const scoreForEntry=(e)=>{
   if(e.skor!==undefined&&e.skor!==null&&String(e.skor).trim()!=='')return num(e.skor);
   const cfgScore=optionScores.get(String(e.habit_id))||{opts:[],scores:[]};
   const idx=cfgScore.opts.findIndex(x=>String(x).trim().toLowerCase()===String(e.jawaban||'').trim().toLowerCase());
   return idx>=0?num(cfgScore.scores[idx]):0;
  };
  const startDate=dateKey(period.tanggal_mulai)||date;
  const rangeStart=new Date(date+'T12:00:00Z'); rangeStart.setUTCDate(rangeStart.getUTCDate()-179);
  const sixMonthStart=rangeStart.toISOString().slice(0,10);
  const effectiveStart=startDate>sixMonthStart?startDate:sixMonthStart;
  const calendar=dateRange(effectiveStart,date);
  const selectedNisnSet=new Set(selected.map(st=>String(st.nisn)));
  const analysisEntries=entriesAll.filter(e=>selectedNisnSet.has(String(e.nisn||'').trim()));
  const studentDateScores=new Map();
  analysisEntries.forEach(e=>{
   const d=dateKey(e.tanggal), n=String(e.nisn||'').trim(), h=String(e.habit_id||'');
   if(!d||!n||!calendar.includes(d))return;
   const key=d+'|'+n;
   if(!studentDateScores.has(key))studentDateScores.set(key,{tanggal:d,nisn:n,score:0,habits:{}});
   const row=studentDateScores.get(key);
   // Satu habit dihitung satu kali per siswa per tanggal.
   if(!Object.prototype.hasOwnProperty.call(row.habits,h)){
    row.habits[h]=true; row.score+=scoreForEntry(e);
   }
  });
  const dailyRows=[];
  calendar.forEach(d=>{
   let total=0;
   selected.forEach(st=>{const row=studentDateScores.get(d+'|'+st.nisn);total+=row?row.score:0;});
   dailyRows.push({date:d,score:selected.length?total/selected.length:0,participants:selected.length});
  });
  const classAverages={harian:dailyRows.slice(-30).map(x=>({label:labelDate(x.date),rataSkor:Number(x.score.toFixed(2)),jumlahSiswa:x.participants})),mingguan:[],bulanan:[]};
  const weekGroups=new Map(),monthGroups=new Map();
  dailyRows.forEach(x=>{
   const dt=new Date(x.date+'T12:00:00Z');
   const weekStart=new Date(dt); const dow=(weekStart.getUTCDay()+6)%7; weekStart.setUTCDate(weekStart.getUTCDate()-dow);
   const wk=weekStart.toISOString().slice(0,10), mo=x.date.slice(0,7);
   if(!weekGroups.has(wk))weekGroups.set(wk,[]);weekGroups.get(wk).push(x.score);
   if(!monthGroups.has(mo))monthGroups.set(mo,[]);monthGroups.get(mo).push(x.score);
  });
  const weekCutoff=new Date(date+'T12:00:00Z');weekCutoff.setUTCDate(weekCutoff.getUTCDate()-83);
  const weekCutoffKey=weekCutoff.toISOString().slice(0,10);
  classAverages.mingguan=[...weekGroups.entries()].filter(([k])=>k>=weekCutoffKey).map(([k,v])=>({label:labelDate(k),rataSkor:Number((v.reduce((a,b)=>a+b,0)/v.length).toFixed(2)),jumlahSiswa:selected.length}));
  classAverages.bulanan=[...monthGroups.entries()].map(([k,v])=>({label:labelDate(k+'-01','month'),rataSkor:Number((v.reduce((a,b)=>a+b,0)/v.length).toFixed(2)),jumlahSiswa:selected.length}));
  const habitAverages=cfg.map(h=>{
   const counts=new Map();let total=0;
   analysisEntries.forEach(e=>{if(String(e.habit_id)!==String(h.id)||!String(e.jawaban||'').trim())return;const answer=String(e.jawaban).trim();counts.set(answer,(counts.get(answer)||0)+1);total++;});
   return {label:String(h.label||h.id),breakdown:[...counts.entries()].sort((a,b)=>a[0].localeCompare(b[0],'id')).map(([name,count])=>({name,count,pct:total?Number((count/total*100).toFixed(1)):0}))};
  });
  const tables={classAverages,habitAverages};
  const errors=[sedekah,validations,journals,presensi,puasa,badges].filter(x=>x.error).map(x=>x.error);
  return {status:'success',directorySource:directory.source,directoryRows:profiles.length,directoryDiagnostic:directory.diagnostic,period,totalSiswa:siswaList.length,sudahMengisi:completeCount,belumMengisi:siswaList.length-completeCount,totalSedekah:siswaList.reduce((s,x)=>s+x.nominalSedekah,0),siswaList,validasiList:validations.data.map(r=>({tgl:iso(r.tanggal),nisn:r.nisn,nama:r.nama||'',status:r.status,pesan:r.catatan||'',keteranganWali:r.keterangan_wali||''})),jurnalList,journalList:jurnalList,habitNarratives:[],sedekahBanyakBulan,tanggunganPuasa:puasaRows.filter(r=>String(r.status).toLowerCase().includes('tidak')),rekapPuasaTable:{columns:[],rows:[]},habitsConfig:cfg,currentMonthText:month,parentEngagement:{totalSiswa:allProfiles.length,siswaDenganValidasi:new Set(validations.data.map(x=>x.nisn)).size,siswaBelumValidasi:Math.max(0,allProfiles.length-new Set(validations.data.map(x=>x.nisn)).size),daftar:[]},tables,partial:errors.length>0,readWarnings:errors,readOnly:true};
 }
 w.BeeSmartTeacherRead=Object.freeze({getDashboard});
})(window);
