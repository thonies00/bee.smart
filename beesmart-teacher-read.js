/* BeeSmart Tahap 30 — dashboard wali kelas read-only.
 * Mengambil data langsung dari schema beesmart; tidak menulis/mengubah data.
 */
(function(w){
 'use strict';
 const db=()=>{if(!w.BeeSmartDB)throw new Error('Client BeeSmart belum siap.');return w.BeeSmartDB.getClient();};
 const iso=v=>String(v||'').slice(0,10);
 const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const monthOf=d=>String(d||'').slice(0,7);
 const num=v=>{const n=Number(v);return Number.isFinite(n)?n:0;};
 async function rows(label,q){const r=await q;if(r.error)throw new Error(label+': '+r.error.message);return r.data||[];}
 async function optional(label,q){try{return {data:await rows(label,q),error:null};}catch(e){return {data:[],error:label+' — '+e.message};}}
 async function getDashboard(dateFilter,nisnFilter){
  const auth=await w.BeeSmartDB.getCurrentSession();
  if(!auth||!auth.profile||!String(auth.profile.role||'').toLowerCase().includes('wali'))throw new Error('Dashboard ini hanya untuk akun wali kelas.');
  const c=db(),date=iso(dateFilter)||today(),month=monthOf(date);
  const periods=await rows('Periode gagal dibaca',c.from('monitoring_periods').select('*').order('tanggal_mulai',{ascending:false}));
  const period=periods.find(x=>String(x.status||'').toLowerCase()==='aktif'||x.is_active===true);
  if(!period)return {status:'success',period:null,totalSiswa:0,sudahMengisi:0,belumMengisi:0,siswaList:[],partial:true,notice:'Belum ada periode pemantauan aktif.'};
  const pid=period.period_id||period.id;if(!pid)throw new Error('ID periode aktif tidak ditemukan.');
  const [profiles,habits,entries,streaks,sedekah,validations,journals,presensi,puasa,directoryDiagnostic]=await Promise.all([
   rows('Direktori siswa RPC gagal. Periksa relasi profiles.auth_user_id untuk akun wali kelas',c.schema('public').rpc('beesmart_teacher_student_directory')),
   rows('Konfigurasi habit gagal dibaca',c.from('habit_config').select('*')),
   rows('Riwayat habit gagal dibaca',c.from('habit_entries').select('*').eq('period_id',pid).eq('tanggal',date)),
   rows('Streak gagal dibaca',c.from('streak_status').select('*').eq('period_id',pid)),
   optional('Sedekah gagal dibaca',c.from('sedekah_logs').select('*').eq('period_id',pid)),
   optional('Validasi orang tua gagal dibaca',c.from('parent_validations').select('*').eq('period_id',pid).gte('tanggal',month+'-01').lte('tanggal',date)),
   optional('Jurnal gagal dibaca',c.from('journals').select('*').eq('period_id',pid).gte('tanggal',month+'-01').lte('tanggal',date)),
   optional('Presensi gagal dibaca',c.from('presensi_logs').select('*').eq('period_id',pid).eq('tanggal',date)),
   optional('Puasa gagal dibaca',c.from('puasa_logs').select('*').eq('period_id',pid).eq('tanggal',date)),
   optional('Diagnostik direktori tidak tersedia',c.schema('public').rpc('beesmart_teacher_directory_diagnostic'))
  ]);
  const cfg=habits.filter(h=>h.is_active!==false&&String(h.is_active??'true').toLowerCase()!=='false');
  const activeProfiles=profiles.filter(p=>String(p.role||'siswa').toLowerCase().includes('siswa') && (!p.status_siswa || ['aktif','active'].includes(String(p.status_siswa).trim().toLowerCase())) && String(p.nisn||'').trim() && String(p.nama||'').trim());
  if (!profiles.length) throw new Error('Direktori siswa kosong. RPC dapat dipanggil, tetapi tidak menemukan profil aktif. Periksa bahwa auth.uid() akun wali kelas cocok dengan profiles.auth_user_id dan role wali kelas benar. Jangan ubah RLS.');
  if (!activeProfiles.length) throw new Error('RPC mengembalikan '+profiles.length+' baris, tetapi tidak ada profil siswa yang lolos filter. Periksa role berisi siswa, status_siswa aktif, NISN, dan nama.');
  const selected=nisnFilter&&nisnFilter!=='all'?activeProfiles.filter(p=>String(p.nisn)===String(nisnFilter)):activeProfiles;
  const entryMap={};entries.forEach(e=>{const n=String(e.nisn||'');(entryMap[n]||(entryMap[n]={nisn:n,habits:{},score:0})).habits[String(e.habit_id||'')]=e.jawaban==null?'':String(e.jawaban);entryMap[n].score+=num(e.skor);});
  const streakMap={};streaks.forEach(s=>streakMap[String(s.nisn)]=s);
  const sumMap={},sedekahMonths={};sedekah.data.forEach(r=>{const n=String(r.nisn),m=monthOf(r.tanggal);if(m===month)sumMap[n]=(sumMap[n]||0)+num(r.nominal);if(!sedekahMonths[m])sedekahMonths[m]={rawMonth:m,label:m,total:0,map:{}};const g=sedekahMonths[m];g.total+=num(r.nominal);if(!g.map[n])g.map[n]={nama:r.nama||'',nominal:0};g.map[n].nominal+=num(r.nominal);});
  const sedekahBanyakBulan=Object.keys(sedekahMonths).sort().reverse().map(m=>({rawMonth:m,label:m,total:sedekahMonths[m].total,list:Object.values(sedekahMonths[m].map).sort((a,b)=>b.nominal-a.nominal)}));
  const validationMap={};validations.data.forEach(r=>validationMap[String(r.nisn)]=r);
  const presensiMap={};presensi.data.forEach(r=>presensiMap[String(r.nisn)]=r);
  const puasaRows=puasa.data.map(r=>({nisn:r.nisn,nama:r.nama||'',tanggal:iso(r.tanggal),jenis:r.jenis_puasa||'',status:r.status||''}));
  const siswaList=selected.map(p=>{const n=String(p.nisn||''),entry=entryMap[n],answered=entry?cfg.filter(h=>String(entry.habits[String(h.id)]||'').trim()!=='').length:0,total=cfg.length,complete=total>0&&answered===total;const st=streakMap[n]||{};const v=validationMap[n]||null;const pr=presensiMap[n]||null;return {nisn:n,nama:p.nama||'',status:complete?'Sudah Mengisi':(date>=today()?'Menunggu Pengisian':'Belum Mengisi'),habitTerisi:answered,totalHabit:total,skorTotal:entry?entry.score:0,streak:num(st.streak_count),level:num(st.level),nominalSedekah:sumMap[n]||0,preStatus:pr?pr.status:'',preKet:pr?pr.keterangan||'':'',validasiStatus:v?v.status:'Belum ada validasi',validasiCatatan:v?v.catatan||'':'',habits:entry?entry.habits:{}};});
  const completeCount=siswaList.filter(s=>s.status==='Sudah Mengisi').length;
  const journalList=journals.data.map(r=>({tgl:iso(r.tanggal),nisn:r.nisn,nama:r.nama||'',kebaikan:r.kebaikan||'',kesalahan:r.kesalahan||'',target:r.target||'',bantuan:r.parent_help||''}));
  const errors=[sedekah,validations,journals,presensi,puasa].filter(x=>x.error).map(x=>x.error);
  const directoryDiag=directoryDiagnostic.data && directoryDiagnostic.data[0] ? directoryDiagnostic.data[0] : (directoryDiagnostic.data||null);
  return {status:'success',directorySource:'beesmart_teacher_student_directory',directoryRows:profiles.length,directoryDiagnostic:directoryDiag,period,totalSiswa:siswaList.length,sudahMengisi:completeCount,belumMengisi:siswaList.length-completeCount,totalSedekah:siswaList.reduce((s,x)=>s+x.nominalSedekah,0),siswaList,validasiList:validations.data.map(r=>({tgl:iso(r.tanggal),nisn:r.nisn,nama:r.nama||'',status:r.status,pesan:r.catatan||'',keteranganWali:r.keterangan_wali||''})),jurnalList,habitNarratives:[],sedekahBanyakBulan,tanggunganPuasa:puasaRows.filter(r=>String(r.status).toLowerCase().includes('tidak')),rekapPuasaTable:{columns:[],rows:[]},habitsConfig:cfg,currentMonthText:month,parentEngagement:{totalSiswa:activeProfiles.length,siswaDenganValidasi:new Set(validations.data.map(x=>x.nisn)).size,siswaBelumValidasi:Math.max(0,activeProfiles.length-new Set(validations.data.map(x=>x.nisn)).size),daftar:[]},partial:errors.length>0,readWarnings:errors,readOnly:true};
 }
 w.BeeSmartTeacherRead=Object.freeze({getDashboard});
})(window);
