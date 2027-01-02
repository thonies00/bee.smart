/* BeeSmart Tahap 29 — dashboard siswa: data habit + aktivitas pendukung.
 * Read-only; semua tabel dibatasi pada NISN dan periode aktif dari sesi Auth.
 * Tidak membuat angka default untuk data yang belum tersedia.
 */
(function(w){
 'use strict';
 const db=()=>{if(!w.BeeSmartDB)throw new Error('Client BeeSmart belum siap.');return w.BeeSmartDB.getClient();};
 const iso=v=>String(v||'').slice(0,10);
 const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const monthOf=d=>String(d||'').slice(0,7);
 const PAGE_SIZE=500;
 async function query(label,q){const r=await q;if(r.error)throw new Error(label+': '+r.error.message);return r.data||[];}
 async function queryPaged(label,makeQuery){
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
 async function optional(label,q){try{return {data:await query(label,q),error:null};}catch(e){return {data:[],error:e.message};}}
 async function optionalPaged(label,makeQuery){try{return {data:await queryPaged(label,makeQuery),error:null};}catch(e){return {data:[],error:e.message};}}
 const num=v=>{const n=Number(v);return Number.isFinite(n)?n:0;};
 async function getDashboard(parentMode,requestedNisn){
   const auth=await w.BeeSmartDB.getCurrentSession();
   const role=String(auth&&auth.profile&&auth.profile.role||'').toLowerCase();
   const isStudent=role==='siswa';
   const isParent=!!(parentMode&&auth&&auth.profile&&auth.profile.isParent);
   let nisn=String(isStudent?auth&&auth.profile&&auth.profile.nisn:requestedNisn||auth&&auth.profile&&auth.profile.nisn||'').trim();
   if(!auth||!auth.profile||(!isStudent&&!isParent)||!nisn)throw new Error('Dashboard ini hanya untuk akun siswa atau orang tua yang terhubung ke siswa.');
   if(isParent){
     const access=await db().schema('public').rpc('parent_can_access_student',{p_nisn:nisn});
     if(access.error)throw access.error;
     if(access.data!==true)throw new Error('Akun keluarga tidak memiliki akses ke siswa yang dipilih.');
   }
   const c=db(),t=today(),month=monthOf(t);
   const periods=await query('Periode pemantauan gagal dibaca',c.from('monitoring_periods').select('*').order('tanggal_mulai',{ascending:false}));
   const period=(periods||[]).find(x=>String(x.status||'').toLowerCase()==='aktif'||x.is_active===true)||null;
   if(!period)return {status:'success',profile:{...auth.profile,nisn},period:null,habits:[],history:[],streak:null,partial:true,notice:'Belum ada periode pemantauan aktif.'};
   // period_id adalah kunci relasi pada skema migrasi BeeSmart.
   const periodId=period.period_id||period.id;
   if(!periodId)throw new Error('ID periode aktif tidak ditemukan.');
   // Evaluasi streak saat login khusus akun siswa. Fungsi ini idempoten
   // karena hanya memproses tanggal setelah last_evaluated_date.
   // Mode orang tua tetap read-only dan tidak memicu evaluasi atas nama siswa.
   if(isStudent){
     const evaluated=await c.schema('public').rpc('beesmart_evaluate_streak_on_login');
     if(evaluated.error)throw new Error('Evaluasi streak saat login gagal: '+evaluated.error.message);
   }
   const [habits,entries,streak,sedekah,journals,presensi,puasa,validations,genericPuasa,globalStartRead]=await Promise.all([
     query('Konfigurasi habit gagal dibaca',c.from('habit_config').select('*')),
     queryPaged('Riwayat habit gagal dibaca',()=>c.from('habit_entries').select('*').eq('nisn',nisn).eq('period_id',periodId).order('tanggal',{ascending:false}).order('id',{ascending:true})),
     query('Status streak gagal dibaca',c.from('streak_status').select('*').eq('nisn',nisn).eq('period_id',periodId).maybeSingle()),
     optionalPaged('Data sedekah gagal dibaca',()=>c.from('sedekah_logs').select('*').eq('nisn',nisn).eq('period_id',periodId).order('tanggal',{ascending:false}).order('id',{ascending:true})),
     optionalPaged('Data jurnal gagal dibaca',()=>c.from('journals').select('*').eq('nisn',nisn).eq('period_id',periodId).order('tanggal',{ascending:false}).order('id',{ascending:true})),
     optionalPaged('Data presensi gagal dibaca',()=>c.from('presensi_logs').select('*').eq('nisn',nisn).eq('period_id',periodId).order('tanggal',{ascending:false}).order('id',{ascending:true})),
     optionalPaged('Data puasa lama gagal dibaca',()=>c.from('puasa_logs').select('*').eq('nisn',nisn).eq('period_id',periodId).order('tanggal',{ascending:false}).order('id',{ascending:true})),
     optionalPaged('Validasi orang tua gagal dibaca',()=>c.from('parent_validations').select('*').eq('nisn',nisn).eq('period_id',periodId).order('tanggal',{ascending:false}).order('id',{ascending:true})),
     optional('Generic Puasa gagal dibaca',c.schema('public').rpc('beesmart_puasa_student_report',{p_nisn:isParent?nisn:null})),
     optional('Tanggal awal pemantauan gagal dibaca',c.schema('public').rpc('beesmart_monitoring_first_entry_date'))
   ]);
   const badgeResult=await optionalPaged('Koleksi lencana gagal dibaca',()=>c.from('streak_badges').select('id,nisn,period_id,level,level_name,streak_at_award,awarded_at').eq('nisn',nisn).order('level',{ascending:true}).order('id',{ascending:true}));
   const activeHabits=habits.filter(h=>h.is_active!==false&&String(h.is_active??'true').toLowerCase()!=='false');
   const cfg=activeHabits.map(h=>({id:String(h.id??h.habit_id??''),label:String(h.label??h.nama_habit??h.habit_name??h.id??''),options:Array.isArray(h.pilihan_jawaban)?h.pilihan_jawaban:[],scores:Array.isArray(h.skor_jawaban)?h.skor_jawaban:[],has_reason:['true','1','ya'].includes(String(h.has_reason||'').toLowerCase()),trigger_condition:h.trigger_condition||''})).filter(h=>h.id);
   const byDate={};
   entries.forEach(e=>{const d=iso(e.tanggal);if(!d)return;const row=byDate[d]||(byDate[d]={tanggal:d,habits:{},reasons:{},totalSkor:0,rawScore:0});row.habits[e.habit_id]=e.jawaban==null?'':String(e.jawaban);if(e.alasan)row.reasons[e.habit_id]=String(e.alasan);row.totalSkor+=num(e.skor);row.rawScore+=num(e.skor);});
   const history=Object.values(byDate).sort((a,b)=>b.tanggal.localeCompare(a.tanggal));
   history.forEach(row=>{const max=cfg.reduce((s,h)=>s+Math.max(0,...(Array.isArray(h.scores)?h.scores.map(num):[])),0);row.totalSkor=max?Math.round(row.rawScore/max*100):row.rawScore;});
   const todayRow=byDate[t]||null,completeToday=!!todayRow&&cfg.length>0&&cfg.every(h=>String(todayRow.habits[h.id]||'').trim()!=='');
   // Tanggungan dimulai saat siswa pertama kali di sekolah mengirim Habit pada periode ini.
   // Hari ini tidak dihitung sebagai hari tertunggak sebelum berganti hari pada pukul 00.00 WIB.
   const monitoringStart=globalStartRead.error?'':iso(globalStartRead.data||'');
   const missedDates=[];
   if(monitoringStart && cfg.length){
     const startMs=Date.parse(monitoringStart+'T00:00:00Z');
     const yesterdayMs=Date.parse(t+'T00:00:00Z')-86400000;
     const periodEnd=iso(period.tanggal_selesai||period.end_date||'');
     const endMs=Math.min(yesterdayMs,periodEnd?Date.parse(periodEnd+'T00:00:00Z'):yesterdayMs);
     if(Number.isFinite(startMs)&&startMs<=endMs){
       for(let ms=startMs;ms<=endMs;ms+=86400000){
         const d=new Date(ms).toISOString().slice(0,10);
         const row=byDate[d];
         const isComplete=!!row&&cfg.every(h=>String(row.habits[h.id]||'').trim()!=='');
         if(!isComplete)missedDates.push(d);
       }
     }
   }
   const sedekahRows=sedekah.data, sedekahMap={};
   sedekahRows.forEach(r=>{const m=monthOf(r.tanggal);sedekahMap[m]=(sedekahMap[m]||0)+num(r.nominal);});
   const sedekahMonthLabel=new Intl.DateTimeFormat('id-ID',{month:'long',year:'numeric',timeZone:'Asia/Jakarta'}).format(new Date(t+'T12:00:00+07:00'));
   const jurnalBulanIni=journals.data.filter(r=>monthOf(r.tanggal)===month).map(r=>({tgl:iso(r.tanggal),kebaikan:r.kebaikan||'',kesalahan:r.kesalahan||'',target:r.target||'',bantuan:r.parent_help||'',parentResponse:r.parent_response||''}));
   const riwayatPresensi=presensi.data.filter(r=>monthOf(r.tanggal)===month).map(r=>({tgl:iso(r.tanggal),status:r.status||'',ket:r.keterangan||'-'})).sort((a,b)=>b.tgl.localeCompare(a.tgl));
   const presensiBulanIni={Hadir:riwayatPresensi.filter(x=>x.status==='Hadir').length,Sakit:riwayatPresensi.filter(x=>x.status==='Sakit').length,Izin:riwayatPresensi.filter(x=>x.status==='Izin').length,Alpha:riwayatPresensi.filter(x=>x.status==='Alpha').length};
   const genericReport=genericPuasa.data&&typeof genericPuasa.data==='object'?genericPuasa.data:null;
   const genericMonitorings=Array.isArray(genericReport?.monitorings)?genericReport.monitorings:[];
   const genericAnswers=Array.isArray(genericReport?.answers)?genericReport.answers:[];
   const monitoringNames=new Map(genericMonitorings.map(m=>[String(m.id),String(m.name||m.monitoring_type||'Monitoring Puasa')]));
   const genericPuasaRows=genericAnswers.map(r=>({tgl:iso(r.tanggal),jenis:monitoringNames.get(String(r.monitoring_id))||'Monitoring Puasa',status:r.status||'Belum Mengisi',answer:r.answer||'',replacement_date:r.replacement_date||null,source:'generic'}));
   const normalizePuasaType=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]+/g,'');
   const legacyPuasaRows=puasa.data.map(r=>({tgl:iso(r.tanggal),jenis:r.jenis_puasa||'',status:r.status||'',source:'legacy'})).filter(oldRow=>!genericPuasaRows.some(newRow=>{
     const oldType=normalizePuasaType(oldRow.jenis),newType=normalizePuasaType(newRow.jenis);
     return oldRow.tgl===newRow.tgl&&oldType&&newType&&(oldType===newType||oldType.includes(newType)||newType.includes(oldType));
   }));
   const puasaRows=[...legacyPuasaRows,...genericPuasaRows].sort((a,b)=>b.tgl.localeCompare(a.tgl));
   const validasiMap={};validations.data.forEach(r=>{validasiMap[iso(r.tanggal)]={status:r.status||'',catatan:r.catatan||'',keteranganWali:r.keterangan_wali||''};});
   const todayPresensi=riwayatPresensi.find(x=>x.tgl===t);
   const monthHistory=history.filter(x=>monthOf(x.tanggal)===month);
   const avg=monthHistory.length?Math.round(monthHistory.reduce((s,x)=>s+x.totalSkor,0)/new Date(t+'T12:00:00+07:00').getDate()):0;
   const errors=[sedekah,journals,presensi,puasa,validations,genericPuasa,globalStartRead,badgeResult].filter(x=>x.error).map(x=>x.error);
   return {status:'success',profile:{...auth.profile,nisn},period,monitoringStartDate:monitoringStart||null,streakCount:num(streak&&streak.streak_count),streak:streak||null,notifLevel:streak&&streak.notif||'',isDimmed:false,missedDates,todayScore:todayRow?todayRow.totalSkor:0,rataSkorBulanIni:avg,history,habitsConfig:cfg,sedekahBulanIni:sedekahMap[month]||0,sedekahMonthLabel,riwayatSedekah:Object.keys(sedekahMap).sort().reverse().map(k=>({bulan:new Intl.DateTimeFormat('id-ID',{month:'long',year:'numeric'}).format(new Date(k+'-01T12:00:00+07:00')),nominal:sedekahMap[k]})),pesanOrtu:Object.keys(validasiMap).sort().reverse().map(k=>({tgl:k,pesan:validasiMap[k].catatan})).filter(x=>x.pesan),validasiOrtu:validasiMap,jurnalBulanIni:jurnalBulanIni.reverse(),presensiBulanIni,statusHariIni:todayPresensi?todayPresensi.status:'',riwayatPresensi,tanggunganPuasa:puasaRows.filter(x=>String(x.status).toLowerCase().includes('tidak')).map(x=>({tgl:x.tgl,jenis:x.jenis})),riwayatPuasa:puasaRows.reverse(),today:t,completeToday,partial:errors.length>0,readWarnings:errors,analyticsAvailable:true,streakBadges:badgeResult.data||[],streakBadgeCount:(badgeResult.data||[]).length};
 }
 async function getDashboardForParent(nisn){return getDashboard(true,nisn);}
 w.BeeSmartStudentRead=Object.freeze({getDashboard,getDashboardForParent});
})(window);
