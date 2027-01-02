/* BeeSmart Tahap 41 — direktori siswa wali kelas: normalisasi RPC + fallback RLS. */
(function(w){
 'use strict';
 const db=()=>{if(!w.BeeSmartDB)throw new Error('Client BeeSmart belum siap.');return w.BeeSmartDB.getClient();};
 const iso=v=>String(v||'').slice(0,10);
 const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const monthOf=d=>String(d||'').slice(0,7);
 const num=v=>{const n=Number(v);return Number.isFinite(n)?n:0;};
 async function rows(label,q){
   const r=await q;
   if(Array.isArray(r))return r;
   if(r&&r.error)throw new Error(label+': '+r.error.message);
   if(r&&Array.isArray(r.data))return r.data;
   return [];
 }
 const PAGE_SIZE=500;
 async function optional(label,q){try{return {data:await rows(label,q),error:null};}catch(e){return {data:[],error:label+' — '+e.message};}}
 async function rowsPaged(label,makeQuery){
   const out=[];
   for(let from=0;;from+=PAGE_SIZE){
     const r=await makeQuery().range(from,from+PAGE_SIZE-1);
     if(r.error)throw new Error(label+': '+r.error.message);
     const batch=r.data||[];
     out.push(...batch);
     if(batch.length<PAGE_SIZE)break;
     if(out.length>=50000)throw new Error(label+': jumlah riwayat melebihi batas aman 50.000 baris. Gunakan filter periode yang lebih sempit.');
   }
   return out;
 }
 async function optionalPaged(label,makeQuery){try{return {data:await rowsPaged(label,makeQuery),error:null};}catch(e){return {data:[],error:label+' — '+e.message};}}
 async function periodEntries(client, periodId, startDate, endDate, nisns){
   const out=[],size=1000;
   for(let from=0;;from+=size){
     const r=await client.from('habit_entries').select('*').eq('period_id',periodId)
       .gte('tanggal',startDate).lte('tanggal',endDate).in('nisn',nisns)
       .order('tanggal',{ascending:true}).order('id',{ascending:true}).range(from,from+size-1);
     if(r.error)throw new Error('Riwayat habit gagal dibaca: '+r.error.message);
     const batch=r.data||[];out.push(...batch);if(batch.length<size)break;
   }
   return out;
 }
 function buildClassTables(students, habits, entries, period, todayKey){
   const periodStart=iso(period.tanggal_mulai),end=iso(period.tanggal_selesai)||todayKey;
   const yesterday=new Date(todayKey+'T00:00:00Z');yesterday.setUTCDate(yesterday.getUTCDate()-1);
   const last=end<yesterday.toISOString().slice(0,10)?end:yesterday.toISOString().slice(0,10);
   // Seluruh penghitungan kelas dimulai dari tanggal_mulai periode aktif.
   // Hari tanpa entri tetap masuk rata-rata sebagai nilai 0.
   const start=periodStart;
   if(!start||start>last||!students.length||!habits.length)return {classAverages:{harian:[],mingguan:[],bulanan:[]},habitAverages:[]};
   const scoreFor=(h,answer,storedScore)=>{
     const labels=Array.isArray(h.pilihan_jawaban)?h.pilihan_jawaban:[];
     const scores=Array.isArray(h.skor_jawaban)?h.skor_jawaban:[];
     const i=labels.findIndex(x=>String(x).trim().toLowerCase()===String(answer||'').trim().toLowerCase());
     return i<0?num(storedScore):num(scores[i]);
   };
   const byStudentDate=new Map(), byHabitAnswer=new Map(), activeStudentDates=new Set();
   entries.forEach(e=>{
     const date=iso(e.tanggal),nisn=String(e.nisn||'').trim(),habit=habits.find(h=>String(h.id)===String(e.habit_id));
     if(!date||date<start||date>last||!nisn||!habit)return;
     const key=nisn+'|'+date;
     byStudentDate.set(key,(byStudentDate.get(key)||0)+scoreFor(habit,e.jawaban,e.skor));
     if(String(e.jawaban||'').trim())activeStudentDates.add(key);
     const answer=String(e.jawaban||'').trim();
     if(answer){const hk=String(habit.id)+'|'+answer;byHabitAnswer.set(hk,(byHabitAnswer.get(hk)||0)+1);}
   });
   const parse=d=>new Date(d+'T00:00:00Z');
   const key=d=>d.toISOString().slice(0,10);
   const daily=[];
   for(let d=parse(start);key(d)<=last;d.setUTCDate(d.getUTCDate()+1)){
     const date=key(d);let sum=0;
     students.forEach(st=>{sum+=(byStudentDate.get(String(st.nisn)+'|'+date)||0);});
     daily.push({date,score:sum/students.length});
   }
   const fmtDaily=d=>new Intl.DateTimeFormat('id-ID',{day:'2-digit',month:'short',timeZone:'UTC'}).format(parse(d));
   const dailyRows=daily.map(x=>({label:fmtDaily(x.date),jumlahSiswa:students.reduce((n,st)=>n+(activeStudentDates.has(String(st.nisn)+'|'+x.date)?1:0),0),rataSkor:Math.round(x.score*10)/10}));
   const groupRows=(kind)=>{
     const groups=new Map();
     daily.forEach(x=>{
       let d=parse(x.date),k,label;
       if(kind==='mingguan'){
         const dow=(d.getUTCDay()+6)%7;d.setUTCDate(d.getUTCDate()-dow);k=key(d);
         const endD=new Date(d);endD.setUTCDate(endD.getUTCDate()+6);
         label=fmtDaily(k)+'–'+fmtDaily(key(endD));
       }else{
         k=x.date.slice(0,7);label=new Intl.DateTimeFormat('id-ID',{month:'short',year:'numeric',timeZone:'UTC'}).format(parse(k+'-01'));
       }
       const g=groups.get(k)||{sum:0,n:0,label,participants:new Set()};g.sum+=x.score;g.n++;students.forEach(st=>{if(activeStudentDates.has(String(st.nisn)+'|'+x.date))g.participants.add(String(st.nisn));});groups.set(k,g);
     });
     return [...groups.values()].map(g=>({label:g.label,jumlahSiswa:g.participants.size,rataSkor:Math.round(g.sum/g.n*10)/10}));
   };
   const expectedHabitRows=students.length*daily.length;
   const habitAverages=habits.map(h=>{
     const total=entries.filter(e=>String(e.habit_id)===String(h.id)&&iso(e.tanggal)>=start&&iso(e.tanggal)<=last&&String(e.jawaban||'').trim()).length;
     const counts=(Array.isArray(h.pilihan_jawaban)?h.pilihan_jawaban:[]).map(label=>{
       const count=byHabitAnswer.get(String(h.id)+'|'+String(label).trim())||0;
       return {name:String(label),count,pct:expectedHabitRows?Math.round(count/expectedHabitRows*1000)/10:0};
     });
     const notFilled=Math.max(0,expectedHabitRows-total);
     counts.push({name:'Belum Mengisi',count:notFilled,pct:expectedHabitRows?Math.round(notFilled/expectedHabitRows*1000)/10:0});
     return {id:h.id,label:h.label,expectedRows:expectedHabitRows,filledRows:total,notFilledRows:notFilled,breakdown:counts};
   });
   return {classAverages:{harian:dailyRows,mingguan:groupRows('mingguan'),bulanan:groupRows('bulanan')},habitAverages};
 }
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
   const profileId=String(get(['id','profile_id','user_id'],'')).trim();
   return {id:profileId,profile_id:profileId,nisn,nama,role,status_siswa:status};
 }
 async function getDirectory(client){
   // Direktori Wali Kelas wajib berasal dari RPC yang membatasi hasil berdasarkan
   // penugasan kelas milik auth.uid(). Jangan gunakan fallback profil global.
   const auth=await w.BeeSmartDB.getCurrentSession();
   if(!auth||!auth.profile||!auth.profile.id) throw new Error('Identitas profil Wali Kelas tidak ditemukan. Silakan login kembali.');
   const role=String(auth.profile.role||'').toLowerCase().replace(/[\s_-]+/g,'');
   if(!role.includes('wali')) throw new Error('Akses direktori kelas hanya untuk akun Wali Kelas.');
   const diagnostics={profileId:auth.profile.id,role:auth.profile.role};
   let rpcRows=[];
   try {
     const rpc=await client.schema('public').rpc('beesmart_teacher_student_directory_v2');
     if(rpc.error) throw new Error(rpc.error.message);
     rpcRows=normalizeDirectory(rpc.data);
     diagnostics.rpcShape=Array.isArray(rpc.data)?'array':typeof rpc.data;
     diagnostics.rpcCount=rpcRows.length;
   } catch(e){
     throw new Error('Direktori kelas pribadi gagal dimuat: '+e.message+'. Pastikan migrasi pembatasan penugasan Wali Kelas sudah diterapkan di Supabase.');
   }
   // Semua profil siswa aktif tetap masuk populasi, termasuk akun uji tanpa NISN.
   // NISN hanya diperlukan untuk mengaitkan entri habit/sedekah/puasa; profil tanpa
   // NISN tetap tampil dan menjadi penyebut capaian dengan nilai nol bila tanpa data.
   const clean=rpcRows.map(normalizeStudent).filter(p=>p.nama&&(/siswa|student/i.test(p.role))&&!/nonaktif|inactive|deleted|keluar/i.test(String(p.status_siswa||'')));
   diagnostics.source='public.beesmart_teacher_student_directory (assigned classes only)';
   if(!clean.length){
     return {rows:[],source:diagnostics.source,diagnostic:diagnostics};
   }
   // Hindari siswa ganda bila satu Wali Kelas ditugaskan pada lebih dari satu kelas.
   const unique=[...new Map(clean.map((p,i)=>[p.nisn ? 'nisn:'+p.nisn : (p.id ? 'id:'+p.id : 'row:'+i),p])).values()];
   return {rows:unique,source:diagnostics.source,diagnostic:diagnostics};
 }
 async function getDirectoryForAdmin(client,classId){
   if(!classId) throw new Error('Pilih kelas terlebih dahulu sebelum membuka dashboard pemantauan.');
   const cls=await rows('Kelas tidak dapat diverifikasi',client.from('classes').select('id,code,name,is_active').eq('id',classId).eq('is_active',true).limit(1));
   if(!cls.length) throw new Error('Kelas tidak aktif atau tidak dapat diakses.');
   const memberships=await rows('Keanggotaan kelas gagal dibaca',client.from('profile_classes').select('profile_id').eq('class_id',classId).eq('is_active',true));
   const ids=[...new Set(memberships.map(x=>String(x.profile_id||'')).filter(Boolean))];
   if(!ids.length) return {rows:[],source:'beesmart.profile_classes (Admin class scope)',diagnostic:{classCode:cls[0].code,membershipCount:0}};
   const out=[];
   for(let i=0;i<ids.length;i+=500){
     const batch=await rows('Profil anggota kelas gagal dibaca',client.from('profiles').select('id,nisn,nama,role,status_siswa').in('id',ids.slice(i,i+500)));
     out.push(...batch);
   }
   const clean=out.map(normalizeStudent).filter(x=>x.nama&&/siswa|student/i.test(x.role)&&!/nonaktif|inactive|deleted|keluar/i.test(String(x.status_siswa||'')));
   const unique=[...new Map(clean.map((p,i)=>[p.id ? ('id:'+p.id) : (p.nisn ? ('nisn:'+p.nisn) : ('row:'+i)),p])).values()];
   return {rows:unique,source:'beesmart.profile_classes + profiles (Admin class scope)',diagnostic:{classCode:cls[0].code,membershipCount:ids.length}};
 }
 async function getDashboard(dateFilter,nisnFilter,classId,selectedPeriodId,presensiDateFilter,journalDateFilter,validationDateFilter){
  const auth=await w.BeeSmartDB.getCurrentSession();
  if(!auth||!auth.profile) throw new Error('Sesi login tidak ditemukan. Silakan login kembali.');
  const role=String(auth.profile.role||'').toLowerCase();
  const roleKey=role.replace(/[\s_-]+/g,'');
  const isAdmin=roleKey.includes('admin');
  const isWali=role.includes('wali');
  if(!isAdmin&&!isWali) throw new Error('Dashboard ini hanya untuk akun Admin atau Wali Kelas.');
  if(isAdmin&&!classId) throw new Error('Admin harus memilih kelas melalui menu Pantau sebagai Wali Kelas.');
  const c=db(),date=(isWali&&!isAdmin)?today():(iso(dateFilter)||today());
  const directoryPromise=isAdmin?getDirectoryForAdmin(c,classId):getDirectory(c);
  const [periods,directory]=await Promise.all([rows('Periode gagal dibaca',c.from('monitoring_periods').select('*').order('tanggal_mulai',{ascending:false})),directoryPromise]);
  const profiles=directory.rows,scopeNisns=new Set(profiles.map(p=>String(p.nisn||'').trim()).filter(Boolean)),activePeriods=periods.filter(x=>String(x.status||'').toLowerCase()==='aktif'||x.is_active===true);
  if(!isAdmin&&!profiles.length) throw new Error('Akun Wali Kelas ini belum memiliki penugasan kelas aktif atau kelas tersebut belum memiliki siswa aktif. Hubungi Admin untuk memeriksa menu Manajemen Guru.');
  const periodOptions=periods.map(p=>({
   id:String(p.period_id||p.id||''),name:String(p.nama_periode||p.name||'Periode'),
   status:String(p.status||''),start:iso(p.tanggal_mulai),end:iso(p.tanggal_selesai)
  })).filter(p=>p.id);
  // Wali Kelas tidak memilih periode: selalu gunakan periode AKTIF terbaru.
  // Pemilihan arsip/periode tertentu tetap khusus untuk konteks Admin.
  activePeriods.sort((a,b)=>iso(b.tanggal_mulai).localeCompare(iso(a.tanggal_mulai)));
  let period=activePeriods[0]||null;
  if(isAdmin&&selectedPeriodId){
   period=periods.find(x=>String(x.period_id||x.id)===String(selectedPeriodId))||null;
   if(!period)throw new Error('Periode yang dipilih tidak ditemukan atau tidak dapat diakses.');
  }
  if(!period)return {status:'success',period:null,periodOptions,totalSiswa:profiles.length,sudahMengisi:0,belumMengisi:0,siswaList:profiles.map(p=>({nisn:p.nisn,nama:p.nama,status:'Belum Mulai Dipantau',habitTerisi:0,totalHabit:0,skorTotal:0,streak:0,level:0,missedDaysOverall:0,statusLain:'0 hari belum mengisi • 0 hari sudah terisi lengkap',nominalSedekah:0})),directoryRows:profiles.length,directorySource:directory.source,directoryDiagnostic:directory.diagnostic,partial:true,notice:'Belum ada periode pemantauan aktif.',tables:{classAverages:{harian:[],mingguan:[],bulanan:[]},habitAverages:[]}};
  const pid=period.period_id||period.id;if(!pid)throw new Error('ID periode tidak ditemukan.');
  const periodStart=iso(period.tanggal_mulai),periodEnd=iso(period.tanggal_selesai)||today();
  const effectiveDate=date<periodStart?periodStart:(date>periodEnd?periodEnd:date);
  const effectiveMonth=monthOf(effectiveDate);
  const validDate=(value)=>{const d=iso(value)||today();return d>=periodStart&&d<=periodEnd&&d<=today()?d:'';};
  const effectivePresensiDate=validDate(presensiDateFilter);
  const effectiveJournalDate=validDate(journalDateFilter);
  const effectiveValidationDate=validDate(validationDateFilter);
  // Setiap sumber dibaca secara terisolasi. Sebelumnya satu kegagalan query
  // (misalnya RLS streak/kolom tabel) menggagalkan seluruh Promise.all sehingga
  // seluruh dashboard Wali Kelas kosong, termasuk data habit yang sebenarnya berhasil dibaca.
  const nisnScope=[...scopeNisns];
  const profileScope=[...new Set(profiles.map(p=>String(p.id||'')).filter(Boolean))];
  const noScope={data:[],error:null};
  const safeEntries=nisnScope.length
    ? optional('Habit gagal dibaca',periodEntries(c,pid,periodStart,periodEnd<today()?periodEnd:today(),nisnScope))
    : Promise.resolve(noScope);
  const safeHabits=optional('Konfigurasi habit gagal dibaca',rows('Konfigurasi habit gagal dibaca',c.from('habit_config').select('*')));
  const safeStreaks=nisnScope.length
    ? optional('Streak gagal dibaca',c.from('streak_status').select('*').eq('period_id',pid).in('nisn',nisnScope))
    : Promise.resolve(noScope);
  const globalStartRead=(async()=>{try{const r=await c.schema('public').rpc('beesmart_monitoring_first_entry_date');if(r.error)throw new Error(r.error.message);return {data:r.data,error:null};}catch(e){return {data:null,error:'Tanggal awal pemantauan gagal dibaca — '+e.message};}})();
  const genericPuasaRead=optional('Generic Puasa gagal dibaca',(async()=>{
    const listed=await c.schema('public').rpc('beesmart_puasa_list_monitorings',{p_class_id:isAdmin?classId:null});
    if(listed.error)throw new Error(listed.error.message);
    let monitorings=listed.data;
    if(typeof monitorings==='string'){try{monitorings=JSON.parse(monitorings)}catch(_){monitorings=[]}}
    if(!Array.isArray(monitorings))monitorings=monitorings&&Array.isArray(monitorings.rows)?monitorings.rows:[];
    const active=monitorings.filter(m=>m&&m.is_active!==false&&String(m.period_id||'')===String(pid));
    if(!active.length)return [];
    const recaps=await Promise.all(active.map(async m=>{
      const recap=await c.schema('public').rpc('beesmart_puasa_recap',{p_monitoring_id:m.id,p_month:null,p_year:null,p_status:null,p_name:null});
      if(recap.error)throw new Error(recap.error.message);
      const payload=recap.data&&typeof recap.data==='object'?recap.data:{};
      return (Array.isArray(payload.rows)?payload.rows:[]).map(row=>({...row,monitoring_name:m.name||m.monitoring_type||'Monitoring Puasa',monitoring_type:m.monitoring_type||''}));
    }));
    return recaps.flat();
  })());
  const [habitsRead,entriesRead,streaksRead,sedekah,validations,journals,presensi,puasa,puasaGeneric,badges,globalStartResult]=await Promise.all([
   safeHabits,safeEntries,safeStreaks,
   nisnScope.length?optionalPaged('Sedekah gagal dibaca',()=>c.from('sedekah_logs').select('*').eq('period_id',pid).in('nisn',nisnScope).order('tanggal',{ascending:true}).order('id',{ascending:true})):Promise.resolve(noScope),
   effectiveValidationDate&&nisnScope.length?optional('Validasi orang tua gagal dibaca',c.from('parent_validations').select('*').eq('period_id',pid).in('nisn',nisnScope).eq('tanggal',effectiveValidationDate)):Promise.resolve(noScope),
   effectiveJournalDate&&nisnScope.length?optional('Jurnal gagal dibaca',c.from('journals').select('*').eq('period_id',pid).in('nisn',nisnScope).eq('tanggal',effectiveJournalDate)):Promise.resolve(noScope),
   effectivePresensiDate&&nisnScope.length?optional('Presensi gagal dibaca',c.from('presensi_logs').select('*').eq('period_id',pid).in('nisn',nisnScope).eq('tanggal',effectivePresensiDate)):Promise.resolve(noScope),
   nisnScope.length?optionalPaged('Puasa lama gagal dibaca',()=>c.from('puasa_logs').select('*').eq('period_id',pid).in('nisn',nisnScope).gte('tanggal',periodStart).lte('tanggal',periodEnd<today()?periodEnd:today()).order('tanggal',{ascending:true}).order('id',{ascending:true})):Promise.resolve(noScope),
   genericPuasaRead,
   nisnScope.length?optional('Koleksi lencana gagal dibaca',c.from('streak_badges').select('id,nisn,period_id,level,level_name,streak_at_award').eq('period_id',pid).in('nisn',nisnScope).order('level',{ascending:true})):Promise.resolve(noScope),
   globalStartRead
  ]);
  const habits=habitsRead.data||[], entries=entriesRead.data||[], streaks=streaksRead.data||[];
  // Admin hanya menampilkan data anggota kelas yang sedang dipilih, walaupun Admin
  // secara sah memiliki kewenangan lintas kelas. RLS tetap menjadi batas keamanan server.
  const inSelectedClass=r=>scopeNisns.has(String(r&&r.nisn||'').trim());
  const classEntries=entries.filter(inSelectedClass);
  const classStreaks=streaks.filter(inSelectedClass);
  const classSedekah={...sedekah,data:sedekah.data.filter(inSelectedClass)};
  const classValidations={...validations,data:validations.data.filter(inSelectedClass)};
  const classJournals={...journals,data:journals.data.filter(inSelectedClass)};
  const classPresensi={...presensi,data:presensi.data.filter(inSelectedClass)};
  const classPuasa={...puasa,data:puasa.data.filter(inSelectedClass)};
  const classBadges={...badges,data:badges.data.filter(inSelectedClass)};
  const cfg=habits.filter(h=>h.is_active!==false&&String(h.is_active??'true').toLowerCase()!=='false');
  if(!cfg.length)console.error('[BeeSmart Wali] Tidak ada konfigurasi Habit yang terbaca.',{habitRows:habits.length,periodId:pid});
  if(!entries.length)console.warn('[BeeSmart Wali] Tidak ada baris Habit terbaca pada periode.',{periodId:pid,nisnScopeCount:nisnScope.length});
  const allProfiles=profiles.map(normalizeStudent).filter(p=>/siswa|student/i.test(p.role)&&p.nama&&!/nonaktif|inactive|deleted|keluar/i.test(String(p.status_siswa||''))).sort((a,b)=>a.nama.localeCompare(b.nama,'id'));
  if(!allProfiles.length)throw new Error('Direktori mengembalikan '+profiles.length+' baris, tetapi tidak ada profil siswa lengkap.');
  const selected=nisnFilter&&nisnFilter!=='all'?allProfiles.filter(p=>String(p.nisn)===String(nisnFilter)):allProfiles;
  const selectedNisns=new Set(selected.map(p=>String(p.nisn)));
  const selectedProfileIds=new Set(selected.map(p=>String(p.id||'')).filter(Boolean));
  const selectedGenericPuasa=(puasaGeneric.data||[]).filter(r=>selectedProfileIds.has(String(r.profile_id||'')));
  const selectedEntries=classEntries.filter(r=>selectedNisns.has(String(r.nisn||'').trim()));
  const selectedStreaks=classStreaks.filter(r=>selectedNisns.has(String(r.nisn||'').trim()));
  const selectedSedekah=classSedekah.data.filter(r=>selectedNisns.has(String(r.nisn||'').trim()));
  const selectedValidations=classValidations.data.filter(r=>selectedNisns.has(String(r.nisn||'').trim()));
  const selectedJournals=classJournals.data.filter(r=>selectedNisns.has(String(r.nisn||'').trim()));
  const selectedPresensi=classPresensi.data.filter(r=>selectedNisns.has(String(r.nisn||'').trim()));
  const selectedPuasa=classPuasa.data.filter(r=>selectedNisns.has(String(r.nisn||'').trim()));
  const selectedBadges=classBadges.data.filter(r=>selectedNisns.has(String(r.nisn||'').trim()));
  const entriesForDate=selectedEntries.filter(e=>iso(e.tanggal)===effectiveDate); const entryMap={};entriesForDate.forEach(e=>{const n=String(e.nisn||'');(entryMap[n]||(entryMap[n]={nisn:n,habits:{},score:0})).habits[String(e.habit_id||'')]=e.jawaban==null?'':String(e.jawaban);entryMap[n].score+=num(e.skor);});
  // Peta habit yang benar-benar terisi untuk setiap siswa dan tanggal.
  // Jawaban bernilai 0 tetap dihitung terisi karena pemeriksaan memakai string kosong,
  // bukan nilai skor.
  const filledHabitsByStudentDay=new Map();
  selectedEntries.forEach(e=>{
   const n=String(e.nisn||'').trim(),d=iso(e.tanggal),hid=String(e.habit_id||'');
   if(!n||!d||!hid||e.jawaban==null||String(e.jawaban).trim()==='')return;
   const key=n+'|'+d;
   if(!filledHabitsByStudentDay.has(key))filledHabitsByStudentDay.set(key,new Set());
   filledHabitsByStudentDay.get(key).add(hid);
  });
  const yesterdayDate=()=>{
   const dt=new Date(today()+'T00:00:00Z');
   dt.setUTCDate(dt.getUTCDate()-1);
   return dt.toISOString().slice(0,10);
  };
  // Dasar seluruh kewajiban kalender adalah tanggal_mulai periode, bukan pengisian pertama siswa.
  // Hari ini tidak dihitung sebagai hari tertunggak sebelum berganti hari pada pukul 00.00 WIB.
  const monitoringStartDate=globalStartResult.error?'':iso(globalStartResult.data||'');
  const lastCompletedDate=[periodEnd,yesterdayDate()].sort()[0];
  const requiredHabitIds=cfg.map(h=>String(h.id));
  const completionCountsForStudent=(nisn)=>{
   if(!monitoringStartDate||!requiredHabitIds.length||monitoringStartDate>lastCompletedDate)return {missed:0,complete:0,total:0};
   let missed=0,complete=0,total=0;
   const cursor=new Date(monitoringStartDate+'T00:00:00Z'),last=new Date(lastCompletedDate+'T00:00:00Z');
   while(cursor<=last){
    const day=cursor.toISOString().slice(0,10),filled=filledHabitsByStudentDay.get(String(nisn)+'|'+day)||new Set();
    total++;
    if(requiredHabitIds.every(id=>filled.has(id)))complete++;else missed++;
    cursor.setUTCDate(cursor.getUTCDate()+1);
   }
   return {missed,complete,total};
  };
  const hasCompletedAllPreviousDays=(nisn)=>{
   if(!monitoringStartDate||!requiredHabitIds.length)return false;
   if(monitoringStartDate>lastCompletedDate)return true;
   const cursor=new Date(monitoringStartDate+'T00:00:00Z'),last=new Date(lastCompletedDate+'T00:00:00Z');
   while(cursor<=last){
    const day=cursor.toISOString().slice(0,10),filled=filledHabitsByStudentDay.get(String(nisn)+'|'+day)||new Set();
    if(requiredHabitIds.some(id=>!filled.has(id)))return false;
    cursor.setUTCDate(cursor.getUTCDate()+1);
   }
   return true;
  };
  const streakMap={};selectedStreaks.forEach(s=>{streakMap[String(s.nisn)]=s;});
  const badgeMap={};selectedBadges.forEach(b=>{const n=String(b.nisn||'');(badgeMap[n]||(badgeMap[n]=[])).push(b);});
  // Kartu utama Wali Kelas mengikuti bulan transaksi Sedekah terakhir
  // yang benar-benar tercatat dalam periode aktif, bukan bulan kalender hari ini.
  const sumMap={},sedekahMonths={};
  selectedSedekah.forEach(r=>{
    const n=String(r.nisn),m=monthOf(r.tanggal);
    if(!m||m<periodStart.slice(0,7)||m>periodEnd.slice(0,7))return;
    if(!sedekahMonths[m])sedekahMonths[m]={rawMonth:m,label:m,total:0,map:{}};
    const g=sedekahMonths[m];g.total+=num(r.nominal);
    if(!g.map[n])g.map[n]={nisn:n,nama:r.nama||'',nominal:0};
    g.map[n].nominal+=num(r.nominal);
  });
  const latestSedekahMonth=Object.keys(sedekahMonths).sort().reverse()[0]||effectiveMonth;
  selectedSedekah.forEach(r=>{
    const n=String(r.nisn),m=monthOf(r.tanggal);
    if(m===latestSedekahMonth)sumMap[n]=(sumMap[n]||0)+num(r.nominal);
  });
  const sedekahBanyakBulan=Object.keys(sedekahMonths).sort().reverse().map(m=>({rawMonth:m,label:m,total:sedekahMonths[m].total,list:Object.values(sedekahMonths[m].map).sort((a,b)=>b.nominal-a.nominal)}));
  const validationMap={};selectedValidations.forEach(r=>{validationMap[String(r.nisn)]=r;});const presensiMap={};selectedPresensi.forEach(r=>{presensiMap[String(r.nisn)]=r;});
  // Riwayat puasa harus dibaca sepanjang periode, bukan hanya tanggal dashboard.
  // Rekap dibentuk per tanggal agar data historis tidak hilang dari tampilan Wali Kelas.
  const genericPuasaRows=selectedGenericPuasa.map(r=>{const student=selected.find(p=>String(p.id||'')===String(r.profile_id||''))||selected.find(p=>String(p.nisn||'')===String(r.nisn||''));return {profile_id:String(student?.id||r.profile_id||''),nisn:String(student?.nisn||''),nama:student?.nama||'',tanggal:iso(r.tanggal),jenis:r.monitoring_name||r.monitoring_type||'Monitoring Puasa',status:String(r.status||'Belum Mengisi'),answer:String(r.answer||''),replacement_date:r.replacement_date||null};});
  const normalizePuasaType=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]+/g,'');
  const legacyPuasaRows=selectedPuasa.filter(r=>{
    const student=selected.find(p=>String(p.nisn||'')===String(r.nisn||''));
    const oldType=normalizePuasaType(r.jenis_puasa||'');
    return !genericPuasaRows.some(g=>{
      const newType=normalizePuasaType(g.jenis);
      return String(g.profile_id||'')===String(student?.id||'')&&iso(g.tanggal)===iso(r.tanggal)&&oldType&&newType&&(oldType===newType||oldType.includes(newType)||newType.includes(oldType));
    });
  });
  const puasaRows=[...legacyPuasaRows.map(r=>{const student=selected.find(p=>String(p.nisn||'')===String(r.nisn||''));return {profile_id:String(student?.id||''),nisn:String(r.nisn||''),nama:r.nama||student?.nama||'',tanggal:iso(r.tanggal),jenis:r.jenis_puasa||'',status:r.status||''};}),...genericPuasaRows].sort((a,b)=>a.tanggal.localeCompare(b.tanggal));
  const puasaDates=[...new Set(puasaRows.map(r=>r.tanggal).filter(Boolean))].sort();
  const puasaByStudentDate=new Map();
  puasaRows.forEach(r=>{const identity=r.profile_id?'profile:'+r.profile_id:'nisn:'+String(r.nisn||'');puasaByStudentDate.set(identity+'|'+r.tanggal,String(r.status||''));});
  const rekapPuasaTable={columns:puasaDates,rows:selected.map(st=>{const identity=st.id?'profile:'+st.id:'nisn:'+String(st.nisn||'');return {profile_id:st.id||'',nisn:st.nisn,nama:st.nama,data:puasaDates.map(day=>puasaByStudentDate.get(identity+'|'+day)||'-')};})};
  const tanggunganPuasa=puasaRows.filter(r=>/tidak puasa/i.test(String(r.status||''))&&!/sudah diganti|diganti/i.test(String(r.status||''))).map(r=>({...r,jenis:r.jenis||'Puasa',tgl:r.tanggal}));
  // Kolom uraian habit disimpan pada habit_entries.alasan. Bentuk kembali kontrak
  // yang dipakai kartu capaian siswa tanpa bergantung pada adaptor Google Apps Script.
  const habitNarratives=selectedEntries.flatMap(e=>{
    const reason=String(e.alasan||e.uraian||'').trim();
    if(!reason)return [];
    const h=cfg.find(x=>String(x.id)===String(e.habit_id));
    if(!h||!(h.has_reason===true||String(h.has_reason).toLowerCase()==='true'||String(h.has_reason)==='1'))return [];
    return [{nisn:String(e.nisn||''),tanggal:iso(e.tanggal),habit:String(h.label||''),jawaban:String(e.jawaban||''),uraian:reason}];
  }).sort((a,b)=>b.tanggal.localeCompare(a.tanggal)).slice(0,500);
  const siswaList=selected.map(p=>{
   const n=p.nisn,entry=entryMap[n],answered=entry?cfg.filter(h=>String(entry.habits[String(h.id)]??'').trim()!=='').length:0,total=cfg.length,complete=total>0&&answered===total,st=streakMap[n]||{},v=validationMap[n]||null,pr=presensiMap[n]||null;
   const previousDaysComplete=hasCompletedAllPreviousDays(n),completion=completionCountsForStudent(n);
   let statusHariIni;
   if(complete)statusHariIni='Sudah Mengisi';
   else if(!monitoringStartDate)statusHariIni='Belum Mulai Dipantau';
   else if(date===today()&&today()>=periodStart&&today()<=periodEnd)statusHariIni='Menunggu Pengisian';
   else if(answered>0)statusHariIni='Belum Lengkap';
   else statusHariIni='Belum Mengisi';

   // Status pada menu Status Pengisian merangkum seluruh periode aktif,
   // bukan hanya tanggal hari ini. Ringkasan "Isi Hari Ini" tetap memakai statusHariIni.
   const hasAnyPeriodEntry=selectedEntries.some(e=>
     String(e.nisn||'').trim()===String(n||'').trim() &&
     iso(e.tanggal)>=monitoringStartDate && iso(e.tanggal)<=lastCompletedDate &&
     e.jawaban!=null && String(e.jawaban).trim()!==''
   );
   let status;
   if(completion.total>0&&completion.missed===0)status='Sudah Mengisi';
   else if(hasAnyPeriodEntry)status='Belum Lengkap';
   else if(!monitoringStartDate)status='Belum Mulai Dipantau';
   else status='Belum Mengisi';

   const statusLain=`${completion.missed} hari belum mengisi • ${completion.complete} hari sudah terisi lengkap`;
   return {nisn:n,nama:p.nama,status,statusHariIni,statusSiswa:p.status_siswa,habitTerisi:answered,totalHabit:total,skorTotal:entry?entry.score:0,streak:num(st.streak_count),level:num(st.level),missedDaysOverall:completion.missed,completeDaysOverall:completion.complete,monitoringStartDate,statusLain,streakBadges:badgeMap[n]||[],streakBadgeCount:(badgeMap[n]||[]).length,nominalSedekah:sumMap[n]||0,preStatus:pr?pr.status:'',preKet:pr?pr.keterangan||'':'',validasiStatus:v?v.status:'Belum ada validasi',validasiCatatan:v?v.catatan||'':'',habits:entry?entry.habits:{}};
  });
  const completeCount=siswaList.filter(s=>s.statusHariIni==='Sudah Mengisi').length;
  const belumMengisiCount=siswaList.filter(s=>s.statusHariIni==='Belum Lengkap'||s.statusHariIni==='Belum Mengisi').length;
  // Nama properti mengikuti kontrak yang dibaca index.html: res.jurnalList.
  // Sebelumnya variabel journalList dideklarasikan, tetapi jurnalList yang dikembalikan tidak ada.
  const jurnalList=selectedJournals.map(r=>({tgl:iso(r.tanggal),nisn:r.nisn,nama:r.nama||'',kebaikan:r.kebaikan||'',kesalahan:r.kesalahan||'',target:r.target||'',bantuan:r.parent_help||''}));
  const errors=[habitsRead,entriesRead,streaksRead,classSedekah,classValidations,classJournals,classPresensi,classPuasa,puasaGeneric,classBadges,globalStartResult].filter(x=>x.error).map(x=>x.error);
  const tables=buildClassTables(selected,cfg,selectedEntries,{...period,tanggal_mulai:monitoringStartDate||today()},today());
  const readDiagnostics={
    directoryStudents:profiles.length,selectedStudents:selected.length,nisnScopeCount:nisnScope.length,
    activeHabitConfigs:cfg.length,habitEntryRows:entries.length,selectedHabitEntryRows:selectedEntries.length,
    streakRows:streaks.length,periodId:String(pid),periodStart,periodEnd,monitoringStartDate,lastCompletedDate,
    classAverageDays:(tables.classAverages&&tables.classAverages.harian||[]).length,
    habitAverageCount:(tables.habitAverages||[]).length,
    expectedHabitRows:(tables.habitAverages&&tables.habitAverages[0]&&tables.habitAverages[0].expectedRows)||0
  };
  return {status:'success',directorySource:directory.source,directoryRows:profiles.length,directoryDiagnostic:directory.diagnostic,readDiagnostics,period,periodOptions,effectiveDate,totalSiswa:siswaList.length,sudahMengisi:completeCount,belumMengisi:belumMengisiCount,totalSedekah:siswaList.reduce((s,x)=>s+x.nominalSedekah,0),siswaList,validasiList:selectedValidations.map(r=>({tgl:iso(r.tanggal),nisn:r.nisn,nama:r.nama||'',status:r.status,pesan:r.catatan||'',keteranganWali:r.keterangan_wali||''})),jurnalList,journalList:jurnalList,habitNarratives,sedekahBanyakBulan,tanggunganPuasa,rekapPuasaTable,habitsConfig:cfg,currentMonthText:latestSedekahMonth,parentEngagement:{totalSiswa:selected.length,siswaDenganValidasi:new Set(selectedValidations.map(x=>x.nisn)).size,siswaBelumValidasi:Math.max(0,selected.length-new Set(selectedValidations.map(x=>x.nisn)).size),daftar:[]},tables,partial:errors.length>0,readWarnings:errors,readOnly:true};
 }
 w.BeeSmartTeacherRead=Object.freeze({getDashboard});
})(window);
