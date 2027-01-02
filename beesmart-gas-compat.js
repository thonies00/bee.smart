/* BeeSmart Tahap 26/27 compatibility adapter. Original UI call signatures stay intact. */
(function (w) {
  'use strict';
  const migrated = new Set(['getAppSettings','getHabitConfig','saveHabitGenderOptions','setHabitActive','updateHabitLabel','createHabitConfig','getAdminHabitConfig','getMonitoringPeriods','getStreakMascotAssets','saveSiswaHabitLog','getSiswaDashboardData','getGuruDashboardData','getPublicDashboardFull','saveBatchSedekah','saveThemeSettings','saveLogoUrl','uploadAppLogo','savePwaIcons','saveSiswaJournal','saveParentJournalResponse','saveTeacherNote','saveBatchPresensi','saveBatchPuasa','updatePuasaStatus','saveParentValidation','clearStreakNotif','getAdvancedChartData','createMonitoringPeriod','endMonitoringPeriod','getPeriodReportData','registerPeriodReportExport','registerPeriodReportBackup','resetMonitoringPeriodHistory','exportMonitoringBackupExcel','generateSedekahRekapExcel','generateSedekahRekapPDF','getWaliStudentList','generateWaliPresensiReportExcel','generateWaliPresensiReportPDF','generateWaliStudentListExcel','generateWaliStudentListPDF','generateLaporanKelasExcel','generateLaporanKelasPDF','generateRaporSiswaPDF','generateRaporSemuaSiswaPDF','generateSchoolWideReportPDF','generateSchoolWideReportExcel','getSiswaDashboardScoreSummary','getOrangTuaDashboardData','getSiswaAnalyticsTables','resetAllMonitoringData','loginUser','getAdminStudentDirectory','getAdminClassOptions','adminTambahSiswa','adminEditSiswa','adminPindahKelasSiswa','adminNonaktifkanSiswa','adminAktifkanKembaliSiswa','adminImporSiswaMassal']);
  const fail = m => { const e = new Error(m); e.name = 'BeeSmartMigrationError'; return e; };
  const sb = () => { if (!w.BeeSmartDB || !w.BeeSmartDB.getClient) throw fail('Modul Supabase belum siap.'); return w.BeeSmartDB.getClient(); };
  const val = (o, keys, fallback) => { for (const k of keys) if (o && o[k] !== undefined && o[k] !== null) return o[k]; return fallback; };
  const profile = () => {
    if (w.BeeSmartDB && typeof w.BeeSmartDB.getLegacyProfile === 'function') return w.BeeSmartDB.getLegacyProfile();
    try { return JSON.parse(localStorage.getItem('ehs_user_session') || 'null'); } catch (_) { return null; }
  };
  async function callBackend(method, args) {
    const db = sb();
    const current = async () => { const a = await w.BeeSmartDB.getCurrentSession(); if (!a || !a.profile) throw fail('Sesi login tidak ditemukan. Silakan login kembali.'); return a; };
    const activePeriod = async () => { const q=await db.from('monitoring_periods').select('period_id,tanggal_mulai,tanggal_selesai,status').eq('status','AKTIF').order('tanggal_mulai',{ascending:false}).limit(1); if(q.error) throw q.error; const p=(q.data||[])[0]; if(!p) throw fail('Tidak ada periode pemantauan aktif.'); return p; };
    const roleKey = p => String(p && p.role || '').toLowerCase().replace(/[\s_-]+/g,'');
    const roleIs = (p, part) => roleKey(p).includes(String(part||'').toLowerCase().replace(/[\s_-]+/g,''));
    const requireAdmin = async (action='mengelola pengaturan sekolah') => { const a=await current(); if(!roleIs(a.profile,'admin')) throw fail('Akses ditolak. Hanya Admin yang dapat '+action+'.'); return a; };
    const validDate = x => /^\d{4}-\d{2}-\d{2}$/.test(String(x||'').slice(0,10));
    const inPeriod = (d,p) => validDate(d) && String(d).slice(0,10)>=p.tanggal_mulai && (!p.tanggal_selesai || String(d).slice(0,10)<=p.tanggal_selesai);
    const requireTeacher = async () => { const a=await current(); if(!roleIs(a.profile,'wali')&&!roleIs(a.profile,'admin')&&!roleIs(a.profile,'guru')) throw fail('Hanya wali kelas yang dapat membuat laporan.'); return a; };
    const assertStudentNisns = async (values) => {
      const wanted=[...new Set((values||[]).map(v=>String(v||'').trim()).filter(Boolean))];
      if(!wanted.length) throw fail('Tidak ada NISN siswa yang valid.');
      if(wanted.length>500) throw fail('Jumlah siswa dalam satu penyimpanan melebihi batas 500.');
      const q=await db.from('profiles').select('nisn,role').in('nisn',wanted);
      if(q.error) throw q.error;
      const found=new Set((q.data||[]).filter(r=>roleIs({role:r.role},'siswa')).map(r=>String(r.nisn||'').trim()));
      const missing=wanted.filter(n=>!found.has(n));
      if(missing.length) throw fail('Penyimpanan dibatalkan. Ada '+missing.length+' NISN yang tidak cocok dengan profil siswa di database. Periksa daftar siswa terlebih dahulu.');
      return wanted;
    };
    const allRows = async (table, order='id') => { const out=[],size=1000; for(let from=0;;from+=size){let q=db.from(table).select('*'); if(order)q=q.order(order,{ascending:true}); if(order!=='id')q=q.order('id',{ascending:true}); q=q.range(from,from+size-1); const r=await q; if(r.error)throw r.error; const batch=r.data||[];out.push(...batch);if(batch.length<size)break;} return out; };
    const scopedRows = async (table, nisnScope, order='id') => {
      if(nisnScope===null) return allRows(table,order);
      const wanted=[...new Set((nisnScope||[]).map(x=>String(x||'').trim()).filter(Boolean))];
      if(!wanted.length) return [];
      const out=[],size=1000;
      for(let from=0;;from+=size){let q=db.from(table).select('*').in('nisn',wanted);if(order)q=q.order(order,{ascending:true});if(order!=='id')q=q.order('id',{ascending:true});q=q.range(from,from+size-1);const r=await q;if(r.error)throw r.error;const batch=r.data||[];out.push(...batch);if(batch.length<size)break;}
      return out;
    };
    const teacherNisnScope = async (account) => {
      const role=roleKey(account&&account.profile);
      if(role.includes('admin')) return null;
      if(!role.includes('wali')) throw fail('Laporan hanya tersedia untuk Admin atau Wali Kelas.');
      const q=await db.schema('public').rpc('beesmart_teacher_student_directory_v2');
      if(q.error) throw fail('Cakupan kelas Wali Kelas gagal diverifikasi: '+q.error.message+'. Pastikan RPC direktori kelas v2 tersedia.');
      let rows=q.data;
      if(typeof rows==='string'){try{rows=JSON.parse(rows);}catch(_){rows=[];}}
      if(rows&& !Array.isArray(rows)){rows=rows.rows||rows.students||rows.data||[];}
      const list=Array.isArray(rows)?rows:[];
      const ns=[...new Set(list.map(x=>String(x&&x.nisn||'').trim()).filter(Boolean))];
      const profileRows=[...new Map(list.filter(x=>x&&(x.profile_id||x.id)).map(x=>{const id=String(x.profile_id||x.id).trim();return [id,{id,profile_id:id,nisn:String(x.nisn||'').trim(),nama:String(x.nama||''),role:String(x.role||'Siswa'),status_siswa:String(x.status_siswa||'Aktif')}];})).values()];
      if(!profileRows.length) throw fail('Belum ada profil siswa aktif pada kelas yang ditugaskan kepada akun Wali Kelas ini. Hubungi Admin.');
      ns.profileIds=profileRows.map(x=>x.id);
      ns.profileRows=profileRows;
      return ns;
    };
    const activePeriodRows = async () => { const q=await db.from('monitoring_periods').select('*').eq('status','AKTIF').order('tanggal_mulai',{ascending:false}).limit(1);if(q.error)throw q.error;const p=(q.data||[])[0];if(!p)throw fail('Tidak ada periode pemantauan aktif.');return p; };
    const xlsxBase64 = (sheets, filename) => { if(!w.XLSX)throw fail('Pustaka Excel belum dimuat. Muat ulang halaman dan periksa koneksi internet.');const wb=w.XLSX.utils.book_new();Object.keys(sheets).forEach(name=>{const rows=sheets[name]||[];const ws=w.XLSX.utils.aoa_to_sheet(rows.length?rows:[['Tidak ada data']]);w.XLSX.utils.book_append_sheet(wb,ws,String(name).slice(0,31));});return {status:'success',data:w.XLSX.write(wb,{bookType:'xlsx',type:'base64'}),filename,mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}; };
    const loadJsPdf = async () => { if(w.jspdf&&w.jspdf.jsPDF)return w.jspdf.jsPDF; await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js';s.onload=resolve;s.onerror=()=>reject(fail('Pustaka PDF gagal dimuat. Periksa koneksi internet.'));document.head.appendChild(s);});if(!w.jspdf||!w.jspdf.jsPDF)throw fail('Pustaka PDF tidak tersedia.');return w.jspdf.jsPDF; };
    const pdfBase64 = async (title, subtitle, headers, rows, filename, orientation='landscape') => { const JsPDF=await loadJsPdf();const doc=new JsPDF({orientation,unit:'mm',format:'a4'});const pageW=doc.internal.pageSize.getWidth(),pageH=doc.internal.pageSize.getHeight();let y=16;doc.setFont('helvetica','bold');doc.setFontSize(14);doc.text(title,pageW/2,y,{align:'center'});y+=7;doc.setFont('helvetica','normal');doc.setFontSize(9);doc.text(subtitle,pageW/2,y,{align:'center'});y+=10;const margin=10,usable=pageW-2*margin,colW=usable/Math.max(1,headers.length);const drawRow=(cells,isHead)=>{let x=margin;const h=8; if(y+h>pageH-12){doc.addPage();y=14;}cells.forEach((v,i)=>{if(isHead){doc.setFillColor(20,125,62);doc.setTextColor(255,255,255);doc.rect(x,y,colW,h,'F');}else{doc.setTextColor(30,41,59);doc.setDrawColor(203,213,225);doc.rect(x,y,colW,h);}doc.setFont('helvetica',isHead?'bold':'normal');doc.setFontSize(headers.length>7?6:8);const txt=String(v==null?'':v);doc.text(doc.splitTextToSize(txt,Math.max(5,colW-2))[0]||'',x+1,y+5);x+=colW;});y+=h;};drawRow(headers,true);(rows||[]).forEach(r=>{if(r&&r[0]==='__PAGE__'){doc.addPage();y=14;return;}drawRow(r,false);});const b=doc.output('datauristring').split(',')[1];return {status:'success',data:b,filename,mimeType:'application/pdf'}; };
    const monthKey = new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'}).slice(0,7);
    const getGenericPuasaRows = async (period, nisnScope) => {
      const listed=await db.schema('public').rpc('beesmart_puasa_list_monitorings',{p_class_id:null});
      if(listed.error)throw fail('Daftar monitoring puasa gagal dibaca: '+listed.error.message);
      let monitorings=listed.data;
      if(typeof monitorings==='string'){try{monitorings=JSON.parse(monitorings)}catch(_){monitorings=[]}}
      if(!Array.isArray(monitorings))monitorings=monitorings&&Array.isArray(monitorings.rows)?monitorings.rows:[];
      const active=monitorings.filter(m=>m&&m.is_active!==false&&String(m.period_id||'')===String(period.period_id));
      if(!active.length)return [];
      const wanted=nisnScope===null?null:new Set((nisnScope||[]).map(x=>String(x||'').trim()).filter(Boolean));
      const wantedProfiles=nisnScope===null?null:new Set((nisnScope&&nisnScope.profileIds)||[]);
      const results=await Promise.all(active.map(async m=>{
        const recap=await db.schema('public').rpc('beesmart_puasa_recap',{p_monitoring_id:m.id,p_month:null,p_year:null,p_status:null,p_name:null});
        if(recap.error)throw fail('Rekap monitoring puasa gagal dibaca: '+recap.error.message);
        const rows=recap.data&&Array.isArray(recap.data.rows)?recap.data.rows:[];
        return rows.filter(r=>!wanted||(wanted.has(String(r.nisn||'').trim())||wantedProfiles.has(String(r.profile_id||'')))).map(r=>({...r,monitoring_id:m.id,monitoring_name:m.name||m.monitoring_type||'Monitoring Puasa'}));
      }));
      return results.flat();
    };
    const getReportData = async (period, nisnScope=null) => {
      const profileRowsPromise=nisnScope===null?allRows('profiles','nama'):(async()=>{
        if(Array.isArray(nisnScope.profileRows))return nisnScope.profileRows;
        return scopedRows('profiles',nisnScope,'nama');
      })();
      const [profiles,habits,entries,sedekah,puasa,presensi,streaks,journals,validations,puasaAnswers,globalStartResult]=await Promise.all([
        profileRowsPromise,allRows('habit_config','created_at'),scopedRows('habit_entries',nisnScope,'tanggal'),scopedRows('sedekah_logs',nisnScope,'tanggal'),scopedRows('puasa_logs',nisnScope,'tanggal'),scopedRows('presensi_logs',nisnScope,'tanggal'),scopedRows('streak_status',nisnScope,'last_update'),scopedRows('journals',nisnScope,'tanggal'),scopedRows('parent_validations',nisnScope,'tanggal'),getGenericPuasaRows(period,nisnScope),db.schema('public').rpc('beesmart_monitoring_first_entry_date')
      ]);
      if(globalStartResult.error)throw fail('Tanggal awal pemantauan gagal dibaca: '+globalStartResult.error.message);
      const reportStartDate=String(globalStartResult.data||today()).slice(0,10);
      const reportPeriod={...period,tanggal_mulai:reportStartDate};
      const students=profiles.filter(x=>roleIs({role:x.role},'siswa')&&['aktif','active','1','true'].includes(String(x.status_siswa||'aktif').trim().toLowerCase())).map(x=>({profileId:String(x.id||''),nisn:String(x.nisn||'').trim(),_reportKey:String(x.nisn||'').trim()||('__profile__'+String(x.id||'')),nama:String(x.nama||'Tanpa Nama'),status:String(x.status_siswa||'')})).sort((a,b)=>a.nama.localeCompare(b.nama,'id'));
      const periodFilter=(rows)=>rows.filter(r=>r.period_id?String(r.period_id)===String(period.period_id):inPeriod(r.tanggal||r.last_update,period));
      const hs=habits.filter(h=>h.is_active!==false);const es=periodFilter(entries),ss=periodFilter(sedekah),ps=periodFilter(puasa),prs=periodFilter(presensi),sts=periodFilter(streaks),js=periodFilter(journals),vs=periodFilter(validations),genericPuasa=periodFilter(puasaAnswers);
      const byNisn=new Map(students.map(s=>[s._reportKey||s.nisn,{...s,habitScores:{},habitCounts:{},sedekah:0,puasa:0,presensi:{Hadir:0,Sakit:0,Izin:0,Alpha:0},streak:0,entries:[]} ]));
      const score=(h,answer)=>{const opts=Array.isArray(h.pilihan_jawaban)?h.pilihan_jawaban:[];const vals=Array.isArray(h.skor_jawaban)?h.skor_jawaban:[];const i=opts.findIndex(x=>String(x).trim().toLowerCase()===String(answer||'').trim().toLowerCase());return i<0?0:Number(vals[i])||0;};
      es.forEach(r=>{const s=byNisn.get(String(r.nisn||'').trim());if(!s)return;const h=hs.find(x=>String(x.id)===String(r.habit_id));if(!h)return;s.habitScores[h.id]=(s.habitScores[h.id]||0)+score(h,r.jawaban);s.habitCounts[h.id]=(s.habitCounts[h.id]||0)+1;s.entries.push(r);});
      ss.forEach(r=>{const s=byNisn.get(String(r.nisn||'').trim());if(s)s.sedekah+=Number(r.nominal)||0;});
      const normalizePuasaType=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]+/g,'');
      const genericPuasaRows=genericPuasa.flatMap(r=>{
        const student=students.find(x=>x.profileId===String(r.profile_id||''));if(!student)return [];
        return [{profile_id:student.profileId,nisn:student.nisn,nama:student.nama,tanggal:String(r.tanggal||'').slice(0,10),status:r.status,jenis_puasa:r.monitoring_name||r.monitoring_type||'Monitoring Puasa',replacement_date:r.replacement_date||null,source:'generic'}];
      });
      const isDuplicatePuasa=(student,row)=>genericPuasaRows.some(g=>{
        const oldType=normalizePuasaType(row.jenis_puasa||''),newType=normalizePuasaType(g.jenis_puasa||'');
        return String(g.profile_id||'')===String(student.profileId||'')&&String(g.tanggal||'').slice(0,10)===String(row.tanggal||'').slice(0,10)&&oldType&&newType&&(oldType===newType||oldType.includes(newType)||newType.includes(oldType));
      });
      const legacyPuasaRows=ps.flatMap(r=>{
        const student=students.find(x=>x.nisn===String(r.nisn||'').trim());if(!student||isDuplicatePuasa(student,r))return [];
        return [{...r,profile_id:student.profileId,nama:r.nama||student.nama,source:'legacy'}];
      });
      genericPuasaRows.forEach(r=>{const student=students.find(x=>x.profileId===String(r.profile_id||''));const target=student&&byNisn.get(student._reportKey||student.nisn);if(target&&['puasa','sudah diganti'].includes(String(r.status||'').trim().toLowerCase()))target.puasa++;});
      legacyPuasaRows.forEach(r=>{const student=students.find(x=>x.profileId===String(r.profile_id||''));const target=student&&byNisn.get(student._reportKey||student.nisn);if(target&&/(puasa|ganti)/i.test(String(r.status||''))&&!/tidak/i.test(String(r.status||'')))target.puasa++;});
      prs.forEach(r=>{const s=byNisn.get(String(r.nisn||'').trim());if(s){const k=String(r.status||'').toLowerCase();if(k.includes('hadir'))s.presensi.Hadir++;else if(k.includes('sakit'))s.presensi.Sakit++;else if(k.includes('izin'))s.presensi.Izin++;else if(k.includes('alpha'))s.presensi.Alpha++;}});
      sts.forEach(r=>{const s=byNisn.get(String(r.nisn||'').trim());if(s)s.streak=Number(r.streak_count)||0;});
      const m=monthKey;const monthlyEntries=es.filter(r=>String(r.tanggal||'').slice(0,7)===m);const monthlySedekah=ss.filter(r=>String(r.tanggal||'').slice(0,7)===m);const monthlyPresensi=prs.filter(r=>String(r.tanggal||'').slice(0,7)===m);
      const allPuasaRows=[...legacyPuasaRows,...genericPuasaRows];
      const monthlyPuasaRows=allPuasaRows.filter(r=>String(r.tanggal||'').slice(0,7)===m);
      return {students,habits:hs,period:reportPeriod,monitoringStartDate:globalStartResult.data||null,byNisn,entries:monthlyEntries,sedekah:monthlySedekah,puasa:monthlyPuasaRows,presensi:monthlyPresensi,periodEntries:es,periodSedekah:ss,periodPuasa:allPuasaRows,periodPresensi:prs,periodStreaks:sts,journals:js,validations:vs};
    };
    if (method === 'getSiswaDashboardScoreSummary') {
      if (!w.BeeSmartStudentRead) throw fail('Modul dashboard siswa belum dimuat.');
      const d=await w.BeeSmartStudentRead.getDashboard();
      return {status:'success',todayScore:Number(d.todayScore)||0,rataSkorBulanIni:Number(d.rataSkorBulanIni)||0,habitsConfig:d.habitsConfig||[]};
    }
    if (method === 'loginUser') {
      if (!w.BeeSmartAuth || typeof w.BeeSmartAuth.login!=='function') throw fail('Modul autentikasi Supabase belum siap.');
      return await w.BeeSmartAuth.login(args[0],args[1]);
    }
    if (method === 'getSiswaDashboardData') {
      if (!w.BeeSmartStudentRead) throw fail('Modul dashboard siswa belum dimuat.');
      return await w.BeeSmartStudentRead.getDashboard();
    }
    if (method === 'getGuruDashboardData') {
      if (!w.BeeSmartTeacherRead) throw fail('Modul dashboard wali kelas belum dimuat.');
      return await w.BeeSmartTeacherRead.getDashboard(args[0], args[1], args[3], args[4], args[5], args[6], args[7]);
    }
    if (method === 'getPublicDashboardFull') {
      if (!w.BeeSmartPublicRead) throw fail('Modul dashboard publik belum dimuat.');
      return await w.BeeSmartPublicRead.getDashboard();
    }
    if (method === 'getOrangTuaDashboardData') {
      const a=await current(),p=a.profile,nisn=String(args[0]||'').trim();
      if(!roleIs(p,'orang tua')&&!roleIs(p,'ortu')) throw fail('Fitur ini hanya untuk akun orang tua.');
      if(!p.isParent || !nisn) throw fail('Akun orang tua tidak terhubung dengan siswa yang diminta.');
      let allowed=nisn===String(p.nisn||'').trim();
      if(!allowed){const access=await db.schema('public').rpc('parent_can_access_student',{p_nisn:nisn});if(access.error)throw access.error;allowed=access.data===true;}
      if(!allowed)throw fail('Akun keluarga tidak memiliki akses ke siswa yang diminta.');
      if(!w.BeeSmartStudentRead || typeof w.BeeSmartStudentRead.getDashboardForParent!=='function') throw fail('Modul pembacaan data anak belum siap.');
      const d=await w.BeeSmartStudentRead.getDashboardForParent(nisn);
      const period=d.period; if(!period) return {status:'success',logs:[],habitNarratives:[],calendarRows:[],calendarSummary:{},trackingStartDate:'',notes:[],habitsConfig:[],todayHabits:null,targetDateFill:String(args[2]||new Date().toISOString().slice(0,10)),validationByDate:{},unvalidatedDates:[],missedDates:[],streak:d.streak,partial:true};
      const periodId=String(period.period_id||period.id||'');
      const [notes,validations]=await Promise.all([
        allRows('teacher_notes','tanggal').then(rows=>rows.filter(r=>String(r.nisn||'').trim()===nisn&&String(r.period_id||'')===periodId)),
        allRows('parent_validations','tanggal').then(rows=>rows.filter(r=>String(r.nisn||'').trim()===nisn&&String(r.period_id||'')===periodId))
      ]);
      const validationByDate={};validations.forEach(r=>{const day=String(r.tanggal||'').slice(0,10);if(day)validationByDate[day]={status:String(r.status||'Sesuai'),catatan:String(r.catatan||''),keteranganWali:String(r.keterangan_wali||'')};});
      const historyByDate={};(d.history||[]).forEach(r=>{historyByDate[String(r.tanggal||'').slice(0,10)]=r;});
      const todayKey=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
      const targetDate=String(args[2]||todayKey).slice(0,10),start=String(d.monitoringStartDate||'').slice(0,10);
      const cursor=new Date(todayKey+'T12:00:00+07:00'),calendarRows=[];
      for(let offset=29;offset>=0;offset--){const x=new Date(cursor);x.setDate(x.getDate()-offset);const dateKey=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(x);const log=historyByDate[dateKey]||null;const completeCount=log?(d.habitsConfig||[]).filter(h=>String((log.habits||{})[h.id]||'').trim()!=='').length:0;const before=!start||dateKey<start;const isComplete=!!(d.habitsConfig||[]).length&&completeCount>=(d.habitsConfig||[]).length;const habitStatus=before?'Belum dalam pemantauan':(dateKey===todayKey&&!isComplete?'Menunggu Pengisian':(!log?'Belum mengisi':(isComplete?'Sudah lengkap':'Belum lengkap')));const validation=validationByDate[dateKey]||null;calendarRows.push({tanggal:dateKey,habits:log?log.habits:{},totalSkor:log?Number(log.totalSkor||0):0,habitStatus,validationStatus:validation?(validation.status==='Tidak Sesuai'?'Perlu konfirmasi':'Sudah divalidasi'):(log?'Menunggu validasi':'—'),hasLog:!!log,beforeMonitoring:before});}
      const summary={lengkap:0,belumLengkap:0,belumMengisi:0,belumDipantau:0,menunggu:0,perluKonfirmasi:0};calendarRows.forEach(r=>{if(r.habitStatus==='Sudah lengkap')summary.lengkap++;else if(r.habitStatus==='Belum lengkap')summary.belumLengkap++;else if(r.habitStatus==='Belum dalam pemantauan')summary.belumDipantau++;else if(r.habitStatus!=='Menunggu Pengisian')summary.belumMengisi++;if(r.validationStatus==='Menunggu validasi')summary.menunggu++;if(r.validationStatus==='Perlu konfirmasi')summary.perluKonfirmasi++;});
      const habitNarratives=(d.history||[]).flatMap(h=>(d.habitsConfig||[]).filter(cfg=>cfg.has_reason&&h.reasons&&String(h.reasons[cfg.id]||'').trim()).map(cfg=>({tanggal:h.tanggal,habit:cfg.label,jawaban:(h.habits||{})[cfg.id]||'',uraian:String(h.reasons[cfg.id]).trim()}))).sort((x,y)=>y.tanggal.localeCompare(x.tanggal)).slice(0,100);
      return {...d,logs:(d.history||[]).slice(0,30),habitNarratives,calendarRows,calendarSummary:summary,trackingStartDate:start,notes:notes.map(r=>({waktu:String(r.tanggal||'').slice(0,10),catatan:r.catatan||''})).sort((x,y)=>y.waktu.localeCompare(x.waktu)),targetDateFill:targetDate,todayHabits:historyByDate[targetDate]?historyByDate[targetDate].habits:null,validationByDate,unvalidatedDates:(d.history||[]).filter(h=>!validationByDate[h.tanggal]).map(h=>h.tanggal)};
    }
    if (method === 'resetMonitoringPeriodHistory') {
      await requireAdmin('mereset riwayat periode');
      const x=args[0]||{}, archiveChoice=String(x.archiveChoice||'delete');
      if(!['keep','delete'].includes(archiveChoice)) throw fail('Pilihan arsip tidak dikenal.');
      const r=await db.schema('public').rpc('beesmart_reset_period_history_test',{p_archive_choice:archiveChoice});
      if(r.error) throw r.error; return r.data||{status:'success'};
    }
    if (method === 'resetAllMonitoringData') {
      await requireAdmin('mereset data aktivitas');
      const x=args[0]||{}, archiveChoice=String(x.archiveChoice||'delete');
      if(!['keep','delete'].includes(archiveChoice)) throw fail('Pilihan arsip tidak dikenal.');
      const r=await db.schema('public').rpc('beesmart_reset_period_history_test',{p_archive_choice:archiveChoice});
      if(r.error) throw r.error; return r.data||{status:'success'};
    }
    if (method === 'getSiswaAnalyticsTables') {
      const a=await current(),p=a.profile,nisn=String(args[0]||'').trim();
      if(!roleIs(p,'siswa')||!nisn||nisn!==String(p.nisn||'').trim()) throw fail('Analitik hanya dapat dibaca oleh siswa pemilik data.');
      const period=await activePeriodRows(),periodId=String(period.period_id||period.id||'');
      const [habits,entries,globalStartResult]=await Promise.all([allRows('habit_config','created_at'),allRows('habit_entries','tanggal'),db.schema('public').rpc('beesmart_monitoring_first_entry_date')]);
      if(globalStartResult.error)throw globalStartResult.error;
      const cfg=habits.filter(h=>h.is_active!==false&&String(h.is_active??'true').toLowerCase()!=='false').map(h=>({id:String(h.id),label:String(h.label||h.id),options:Array.isArray(h.pilihan_jawaban)?h.pilihan_jawaban:[],scores:Array.isArray(h.skor_jawaban)?h.skor_jawaban:[]}));
      const rows=entries.filter(r=>String(r.nisn||'').trim()===nisn&&String(r.period_id||'')===periodId),byDate=new Map();
      rows.forEach(r=>{const day=String(r.tanggal||'').slice(0,10);if(!validDate(day))return;let x=byDate.get(day);if(!x){x={tanggal:day,answers:{},score:0};byDate.set(day,x);}x.answers[String(r.habit_id)]=String(r.jawaban||'');x.score+=Number(r.skor)||0;});
      const maxScore=cfg.reduce((sum,h)=>sum+Math.max(0,...h.scores.map(v=>Number(v)||0)),0),todayKey=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
      const complete=[...byDate.values()].filter(x=>cfg.length&&cfg.every(h=>String(x.answers[h.id]||'').trim()!==''));
      const startDate=String(globalStartResult.data||'').slice(0,10);if(!startDate)return {status:'success',tables:{classAverages:{harian:[],mingguan:[],bulanan:[]},habitAverages:cfg.map(h=>({label:h.label,breakdown:[]}))}};if(!validDate(startDate))throw fail('Tanggal awal pemantauan tidak valid untuk analitik siswa.');
      const daily=[];const cursor=new Date(startDate+'T12:00:00+07:00'),lastDay=new Date(todayKey+'T12:00:00+07:00');
      for(let d=new Date(cursor);d<=lastDay;d.setDate(d.getDate()+1)){const key=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);const item=byDate.get(key);const isComplete=!!item&&cfg.length&&cfg.every(h=>String(item.answers[h.id]||'').trim()!=='');daily.push({label:key,rawDate:key,rataSkor:isComplete?Number((maxScore?item.score/maxScore*100:item.score).toFixed(1)):0,jumlahSiswa:isComplete?1:0});}
      daily.sort((x,y)=>y.rawDate.localeCompare(x.rawDate));
      const agg=(keyFn,labelFn,limit)=>{const m=new Map();daily.forEach(x=>{const k=keyFn(x.rawDate);let v=m.get(k);if(!v){v={label:labelFn(x.rawDate),sum:0,count:0,participants:0,last:x.rawDate};m.set(k,v);}v.sum+=x.rataSkor;v.count++;v.participants+=x.jumlahSiswa;if(x.rawDate>v.last)v.last=x.rawDate;});return [...m.values()].sort((x,y)=>y.last.localeCompare(x.last)).slice(0,limit).map(x=>({label:x.label,rataSkor:Number((x.sum/Math.max(1,x.count)).toFixed(1)),jumlahSiswa:Math.round(x.participants/Math.max(1,x.count))}));};
      const weekKey=d=>{const dt=new Date(d+'T12:00:00+07:00');const day=(dt.getDay()+6)%7;dt.setDate(dt.getDate()-day+3);const first=new Date(dt.getFullYear(),0,4);const wk=1+Math.round(((dt-first)/86400000-3+((first.getDay()+6)%7))/7);return dt.getFullYear()+'-'+wk;};
      const monthKey=d=>d.slice(0,7),weekLabel=d=>'Minggu '+weekKey(d).split('-')[1]+' '+weekKey(d).split('-')[0],monthLabel=d=>new Intl.DateTimeFormat('id-ID',{month:'long',year:'numeric'}).format(new Date(d+'T12:00:00+07:00'));
      const habitAverages=cfg.map(h=>{const counts=new Map();let total=0;complete.forEach(day=>{const answer=String(day.answers[h.id]||'').trim();if(answer){counts.set(answer,(counts.get(answer)||0)+1);total++;}});const breakdown=[...counts.entries()].map(([name,count])=>({name,count,pct:0}));let floors=0;breakdown.forEach(x=>{x.pct=total?Math.floor(x.count/total*100):0;floors+=x.pct;});breakdown.sort((x,y)=>((y.count/total*100-Math.floor(y.count/total*100))-(x.count/total*100-Math.floor(x.count/total*100))));for(let i=0;i<100-floors&&i<breakdown.length;i++)breakdown[i].pct++;breakdown.sort((x,y)=>y.count-x.count);return {label:h.label,breakdown:breakdown.map(({name,pct})=>({name,pct}))};});
      return {status:'success',tables:{classAverages:{harian:daily.filter(x=>x.rawDate<=todayKey).slice(0,10),mingguan:agg(weekKey,weekLabel,5),bulanan:agg(monthKey,monthLabel,4)},habitAverages}};
    }
    if (method === 'createMonitoringPeriod') {
      await requireAdmin('membuat periode pemantauan');
      const x=args[0]||{},name=String(x.name||'').trim(),startDate=String(x.startDate||'').slice(0,10);
      if(!name||!validDate(startDate)) return {status:'error',message:'Nama periode dan tanggal mulai wajib diisi.'};
      const r=await db.schema('public').rpc('beesmart_create_monitoring_period',{p_name:name,p_start_date:startDate});
      if(r.error) throw r.error; return r.data||{status:'success',message:'Periode baru berhasil dibuat.'};
    }
    if (method === 'endMonitoringPeriod') {
      await requireAdmin('mengakhiri periode pemantauan');
      const x=args[0]||{},endDate=x.endDate?String(x.endDate).slice(0,10):new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'});
      if(!validDate(endDate)) return {status:'error',message:'Tanggal akhir periode tidak valid.'};
      const r=await db.schema('public').rpc('beesmart_end_monitoring_period',{p_end_date:endDate});
      if(r.error) throw r.error; return r.data||{status:'success',message:'Periode berhasil diakhiri.'};
    }
    if (method === 'getPeriodReportData') {
      await requireAdmin('mengekspor laporan seluruh periode');
      const pageSize=1000;
      async function allRows(table, orderColumn) {
        const out=[];
        for(let from=0;;from+=pageSize){
          let query=db.from(table).select('*');
          if(orderColumn) query=query.order(orderColumn,{ascending:true});
          // Tie-breaker stabil agar pagination tidak melewatkan baris dengan tanggal sama.
          query=query.order('id',{ascending:true}).range(from,from+pageSize-1);
          const r=await query; if(r.error) throw r.error;
          const batch=r.data||[]; out.push(...batch);
          if(batch.length<pageSize) break;
        }
        return out;
      }
      const names=['habit_entries','presensi_logs','puasa_logs','sedekah_logs','parent_validations','journals','teacher_notes','streak_status','streak_archive'];
      const [periods,students,habits,...activity]=await Promise.all([
        allRows('monitoring_periods','tanggal_mulai'),
        allRows('profiles','nama'),
        allRows('habit_config','created_at'),
        ...names.map(n=>allRows(n, n==='streak_status'?'last_update':(n==='streak_archive'?'data_diarsipkan':'tanggal')))
      ]);
      // Laporan lintas periode wajib tetap memuat siswa nonaktif/alumni yang memiliki riwayat.
      // Status aktif hanya digunakan untuk daftar operasional, bukan untuk menghapus sejarah laporan.
      const studentRows=(students||[]).filter(x=>roleIs({role:x.role},'siswa') && x.nisn).map(x=>({nisn:String(x.nisn).trim(),nama:String(x.nama||'')}));
      const studentMap=new Map(studentRows.map(x=>[x.nisn,x.nama]));
      const knownHeaders={
        habit_entries:['id','nisn','tanggal','habit_id','jawaban','skor','alasan','timestamp','period_id'],
        presensi_logs:['id','period_id','nisn','nama','tanggal','status','keterangan','created_at','updated_at'],
        puasa_logs:['id','period_id','nisn','nama','tanggal','jenis_puasa','status','created_at','updated_at'],
        sedekah_logs:['id','period_id','nisn','nama','tanggal','nominal','catatan','created_at','updated_at'],
        parent_validations:['id','period_id','nisn','nama','tanggal','status','catatan','keterangan_wali','validated_by','created_at','updated_at'],
        journals:['id','timestamp','nisn','nama','kebaikan','kesalahan','target','parent_help','tanggal','parent_response','parent_response_timestamp','period_id'],
        teacher_notes:['id','period_id','nisn','nama_siswa','tanggal','kategori','catatan','created_by','created_at'],
        streak_status:['id','nisn','period_id','streak_count','sisa_pulih','multiplier','level','missed_run','last_update','last_evaluated_date','level_anchor_streak','penalty_applied','notif'],
        streak_archive:['id','period_id','nama_periode','data_diarsipkan','nisn','nama','streak_count','sisa_pulih','last_update','notif'],
        habit_config:['id','label','pilihan_jawaban','skor_jawaban','has_reason','trigger_condition','is_active','created_at']
      };
      const headersFor=(rows,table)=>rows.length?Object.keys(rows[0]):(knownHeaders[table]||[]);
      const toSheet=(table,rows)=>{
        const headers=headersFor(rows,table);
        const extra=['NISN','NAMA SISWA'];
        const output=[extra.concat(headers)];
        for(const row of rows){
          const nisn=String(row.nisn||'').trim();
          output.push([nisn,studentMap.get(nisn)||String(row.nama||row.nama_siswa||''),...headers.map(k=>row[k] instanceof Date?row[k].toISOString():row[k]??'')]);
        }
        return output;
      };
      const tableRows={}; names.forEach((n,i)=>{tableRows[n]=activity[i]||[];});
      const monthly=new Map();
      for(const table of ['habit_entries','presensi_logs','puasa_logs','sedekah_logs','parent_validations','journals']){
        for(const row of tableRows[table]){
          const nisn=String(row.nisn||'').trim(),date=String(row.tanggal||'').slice(0,10);
          if(!nisn||!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
          const key=nisn+'|'+date.slice(0,7);
          if(!monthly.has(key)) monthly.set(key,{nisn,nama:studentMap.get(nisn)||String(row.nama||''),bulan:date.slice(0,7),habit:0,presensi:0,puasa:0,validasi:0,sedekah:0,jurnal:0});
          const item=monthly.get(key);
          if(table==='habit_entries')item.habit++; if(table==='presensi_logs')item.presensi++; if(table==='puasa_logs')item.puasa++;
          if(table==='parent_validations')item.validasi++; if(table==='sedekah_logs')item.sedekah++; if(table==='journals')item.jurnal++;
        }
      }
      const periodHeaders=['period_id','nama_periode','tanggal_mulai','tanggal_selesai','status','dibuat_pada'];
      const sheets={
        MONITORING_PERIODS:[periodHeaders,...periods.map(r=>periodHeaders.map(k=>r[k]??''))],
        DAFTAR_SISWA:[['NISN','NAMA SISWA'],...studentRows.sort((x,y)=>x.nama.localeCompare(y.nama,'id')).map(x=>[x.nisn,x.nama])],
        REKAP_BULANAN:[['NISN','NAMA SISWA','BULAN','JUMLAH CATATAN HABIT','JUMLAH PRESENSI','JUMLAH PUASA','JUMLAH VALIDASI ORANG TUA','JUMLAH CATATAN SEDEKAH','JUMLAH JURNAL'],...Array.from(monthly.values()).sort((x,y)=>x.nama.localeCompare(y.nama,'id')||x.bulan.localeCompare(y.bulan)).map(x=>[x.nisn,x.nama,x.bulan,x.habit,x.presensi,x.puasa,x.validasi,x.sedekah,x.jurnal])],
        HABIT_LOGS:toSheet('habit_entries',tableRows.habit_entries),
        PRESENSI_LOGS:toSheet('presensi_logs',tableRows.presensi_logs),
        PUASA_LOGS:toSheet('puasa_logs',tableRows.puasa_logs),
        SEDEKAH_LOGS:toSheet('sedekah_logs',tableRows.sedekah_logs),
        PARENT_VALIDATIONS:toSheet('parent_validations',tableRows.parent_validations),
        JOURNALS:toSheet('journals',tableRows.journals),
        TEACHER_NOTES:toSheet('teacher_notes',tableRows.teacher_notes),
        STREAK_LOGS:toSheet('streak_status',tableRows.streak_status),
        STREAK_ARCHIVE:toSheet('streak_archive',tableRows.streak_archive),
        KONFIGURASI_HABIT:[headersFor(habits,'habit_config'),...habits.map(r=>headersFor(habits,'habit_config').map(k=>r[k]??''))]
      };
      const stamp=new Date().toLocaleString('sv-SE',{timeZone:'Asia/Jakarta'});
      return {status:'success',generatedAt:stamp,school:'SMP Birrul Walidain Muhammadiyah Sragen',sheets,filename:'BeeSmart_Laporan_Seluruh_Periode_'+new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'}).replaceAll('-','')+'.xlsx'};
    }
    if (method === 'registerPeriodReportExport') {
      await requireAdmin('mendaftarkan hasil ekspor periode');
      throw fail('Pendaftaran ekspor tanpa backup server tidak lagi diterima. Unggah backup terverifikasi terlebih dahulu.');
    }
    if (method === 'registerPeriodReportBackup') {
      const a=await requireAdmin('mendaftarkan backup periode');
      const x=args[0]||{}, reportKey=String(x.reportKey||'').trim(), objectPath=String(x.objectPath||'').trim();
      const fileSize=Number(x.fileSize||0), sha256=String(x.sha256||'').toLowerCase();
      if(!/^PR-[A-Za-z0-9-]{8,100}$/.test(reportKey)) throw fail('Penanda backup tidak valid.');
      if(!objectPath.startsWith(String(a.session.user.id)+'/') || !objectPath.endsWith('/'+reportKey+'.xlsx')) throw fail('Lokasi backup tidak sesuai dengan akun Admin.');
      if(!Number.isSafeInteger(fileSize)||fileSize<1024||fileSize>50*1024*1024||! /^[a-f0-9]{64}$/.test(sha256)) throw fail('Ukuran atau checksum backup tidak valid.');
      const r=await db.schema('public').rpc('beesmart_register_period_backup',{p_report_key:reportKey,p_object_path:objectPath,p_file_size:fileSize,p_sha256:sha256});
      if(r.error) throw r.error; return r.data||{status:'success'};
    }
async function bsRunReset(){
  if(!document.getElementById('bsResetConfirm').checked)return alert('Centang konfirmasi terlebih dahulu.');
  const choice=document.getElementById('bsArchiveChoice').value;
  const msg=choice==='keep'?'Riwayat lama dipertahankan sebagai arsip dan periode aktif diakhiri.':'Seluruh arsip dan data aktivitas lama dihapus permanen.';
  if(!confirm('MODE UJI COBA: '+msg+' Data siswa, akun, konfigurasi habit, dan pengaturan tetap dipertahankan. Lanjutkan?'))return;
  const btn=document.getElementById('bsResetConfirmBtn');if(btn){btn.disabled=true;btn.textContent='MEMPROSES RESET…';}
  try{
    const r=await window.BeeSmartGasCompat.call('resetAllMonitoringData',{archiveChoice:choice});
    alert(r.message||'');
    if(r.status==='success'){document.getElementById('bsResetConfirm').checked=false;bsLoadPeriods();fetchGuruDashboardData();}
  }catch(e){alert(e.message||e);}
  finally{if(btn){btn.disabled=false;btn.textContent='RESET DATA AKTIVITAS (MODE UJI COBA)';}}
}
    if (method === 'getAdvancedChartData') {
      const timeframe = String(args[0] || 'HARIAN').toUpperCase();
      const habitId = String(args[1] || 'all');
      const nisnFilter = String(args[2] || '').trim();
      const namaFilter = String(args[3] || '').toLowerCase().replace(/\s+/g, ' ').trim();
      if (nisnFilter && nisnFilter.toLowerCase() !== 'all') {
        const actor = await current(), actorProfile = actor.profile;
        if (roleIs(actorProfile, 'orang tua') || roleIs(actorProfile, 'ortu')) {
          let allowed = nisnFilter === String(actorProfile.nisn || '').trim();
          if (!allowed) {
            const access = await db.schema('public').rpc('parent_can_access_student', { p_nisn: nisnFilter });
            if (access.error) throw access.error;
            allowed = access.data === true;
          }
          if (!allowed) throw fail('Akun keluarga tidak memiliki akses grafik siswa yang diminta.');
        }
      }
      if (!['HARIAN', 'MINGGUAN', 'BULANAN'].includes(timeframe)) {
        throw fail('Rentang grafik tidak dikenali.');
      }

      const selectedPeriodId=String(args[5]||'').trim();
      let period;
      if(selectedPeriodId){
        const actor=await current();
        if(!roleIs(actor.profile,'admin')) throw fail('Pemilihan periode arsip hanya tersedia untuk Admin.');
        const chosen=await db.from('monitoring_periods').select('period_id,tanggal_mulai,tanggal_selesai,status').eq('period_id',selectedPeriodId).limit(1);
        if(chosen.error) throw chosen.error; period=(chosen.data||[])[0];
        if(!period) throw fail('Periode yang dipilih tidak ditemukan.');
      } else { period = await activePeriod(); }
      const start = String(period.tanggal_mulai || '').slice(0, 10);
      if (!validDate(start)) throw fail('Tanggal mulai periode aktif tidak valid.');

      // Tanggal dihitung sebagai tanggal kalender UTC agar tidak bergeser karena
      // zona waktu perangkat/server. Hari ini tetap mengikuti WIB.
      const now = new Date();
      const wibParts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit'
      }).formatToParts(now);
      const part = type => wibParts.find(x => x.type === type)?.value || '';
      const todayKey = `${part('year')}-${part('month')}-${part('day')}`;
      const periodEnd=String(period.tanggal_selesai||todayKey).slice(0,10);
      const reportEnd=periodEnd<todayKey?periodEnd:todayKey;
      if (reportEnd < start) return { labels: [], data: [], isUp: true, delta: '0', currentScore: 0 };

      // Ambil hanya kolom dan rentang yang diperlukan. Hindari memindai seluruh
      // riwayat lintas periode pada setiap pergantian grafik.
      const fetchPaged = async (table, columns, configure, orderBy) => {
        const out = [];
        const size = 1000;
        for (let offset = 0; ; offset += size) {
          let q = db.from(table).select(columns);
          q = configure(q);
          if (orderBy && orderBy !== 'id') q = q.order(orderBy, { ascending: true });
          q = q.order('id', { ascending: true }).range(offset, offset + size - 1);
          const result = await q;
          if (result.error) throw result.error;
          const batch = result.data || [];
          out.push(...batch);
          if (batch.length < size) break;
        }
        return out;
      };

      const needProfiles = true; // Always validate the denominator against active profiles, including individual charts.
      const [habitRows, entryRows, profileRows] = await Promise.all([
        fetchPaged('habit_config', '*', q => q, 'created_at'),
        fetchPaged(
          'habit_entries',
          'id,period_id,nisn,tanggal,habit_id,jawaban',
          q => q.eq('period_id', period.period_id).gte('tanggal', start).lte('tanggal', reportEnd),
          'tanggal'
        ),
        needProfiles
          ? fetchPaged('profiles', 'id,nisn,nama,role,status_siswa', q => q, 'nama')
          : Promise.resolve([])
      ]);

      const habits = (habitRows || [])
        .filter(h => h.is_active !== false && String(h.is_active ?? 'true').toLowerCase() !== 'false')
        .map(h => {
          const labels = Array.isArray(h.pilihan_jawaban) ? h.pilihan_jawaban : [];
          const scores = Array.isArray(h.skor_jawaban) ? h.skor_jawaban : [];
          const options = labels.map((label, i) => ({
            label: String(label),
            score: Number.isFinite(Number(scores[i])) ? Number(scores[i]) : 0
          }));
          return {
            id: String(h.id),
            options,
            maxScore: options.reduce((max, option) => Math.max(max, option.score), 0)
          };
        });

      if (!habits.length) {
        return { labels: [], data: [], isUp: true, delta: '0', currentScore: 0 };
      }

      const selectedHabit = habitId.toLowerCase() !== 'all'
        ? habits.find(h => h.id.toLowerCase() === habitId.toLowerCase())
        : null;
      if (habitId.toLowerCase() !== 'all' && !selectedHabit) {
        throw fail('Konfigurasi habit untuk grafik tidak ditemukan.');
      }
      if (selectedHabit && selectedHabit.maxScore <= 0) {
        throw fail('Skor maksimal habit ini belum dikonfigurasi dengan benar.');
      }

      const scoreFor = (habit, answer) => {
        const normalized = String(answer ?? '').trim().toLowerCase();
        const option = habit.options.find(x => x.label.trim().toLowerCase() === normalized);
        return option ? option.score : 0;
      };
      const allHabitsMaxScore = habits.reduce((sum, h) => sum + Math.max(0, h.maxScore), 0);
      const scoreDenominator = selectedHabit ? 100 : allHabitsMaxScore;
      if (scoreDenominator <= 0) {
        throw fail('Skor maksimal konfigurasi habit tidak valid.');
      }

      const studentProfiles = (profileRows || []).filter(x =>
        roleIs({ role: x.role }, 'siswa') &&
        ['aktif','active','1','true'].includes(String(x.status_siswa || 'aktif').trim().toLowerCase())
      );
      // All active profiles belong to the denominator, including test accounts
      // without NISN. Only records with a valid NISN can contribute entry scores.
      const studentSet = new Set(studentProfiles.map(x => String(x.nisn || '').trim() || ('__profile__' + String(x.id || ''))));
      const studentByNisn = new Map(studentProfiles.filter(x => String(x.nisn || '').trim()).map(x => [String(x.nisn).trim(), x]));
      const normalizedNisn = nisnFilter.toLowerCase();
      const filteredRows = (entryRows || []).filter(row => {
        const nisn = String(row.nisn || '').trim();
        if (!nisn || !studentByNisn.has(nisn)) return false;
        if (nisnFilter && normalizedNisn !== 'all' && nisn.toLowerCase() !== normalizedNisn) return false;
        if (namaFilter) {
          const profile = studentProfiles.find(x => String(x.nisn || '').trim() === nisn);
          if (!profile || String(profile.nama || '').toLowerCase().replace(/\s+/g, ' ').trim() !== namaFilter) return false;
        }
        return true;
      });

      const isIndividual = (!!nisnFilter && normalizedNisn !== 'all') || !!namaFilter;
      const studentDenominator = isIndividual ? 1 : Math.max(1, studentProfiles.length);
      const habitById = new Map(habits.map(h => [h.id.toLowerCase(), h]));
      const perDate = Object.create(null);

      filteredRows.forEach(row => {
        const dateKey = String(row.tanggal || '').slice(0, 10);
        if (!validDate(dateKey) || dateKey < start || dateKey > reportEnd) return;
        const habit = habitById.get(String(row.habit_id || '').toLowerCase());
        if (!habit) return;

        let score = 0;
        if (selectedHabit) {
          if (habit.id.toLowerCase() !== selectedHabit.id.toLowerCase()) return;
          // Skor satu habit dinormalisasi langsung menjadi 0–100.
          score = selectedHabit.maxScore > 0
            ? (scoreFor(habit, row.jawaban) / selectedHabit.maxScore) * 100
            : 0;
        } else {
          score = scoreFor(habit, row.jawaban);
        }
        perDate[dateKey] = (perDate[dateKey] || 0) + score;
      });

      const parseKey = key => {
        const [year, month, day] = key.split('-').map(Number);
        return new Date(Date.UTC(year, month - 1, day));
      };
      const keyOf = date => [
        date.getUTCFullYear(),
        String(date.getUTCMonth() + 1).padStart(2, '0'),
        String(date.getUTCDate()).padStart(2, '0')
      ].join('-');
      const formatDay = date => new Intl.DateTimeFormat('id-ID', {
        day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC'
      }).format(date);
      const first = parseKey(start);
      const today = parseKey(todayKey);
      const values = [];
      const labels = [];
      const dailyPercent = key => {
        const raw = (perDate[key] || 0) / studentDenominator / scoreDenominator * 100;
        return Math.max(0, Math.min(100, raw));
      };

      if (timeframe === 'HARIAN') {
        for (let date = new Date(first); date <= parseKey(reportEnd); date.setUTCDate(date.getUTCDate() + 1)) {
          const key = keyOf(date);
          labels.push(formatDay(date));
          values.push(Math.round(dailyPercent(key) * 10) / 10);
        }
      } else if (timeframe === 'MINGGUAN') {
        const firstWeek = new Date(first);
        firstWeek.setUTCDate(firstWeek.getUTCDate() - ((firstWeek.getUTCDay() + 6) % 7));
        const currentWeek = new Date(today);
        currentWeek.setUTCDate(currentWeek.getUTCDate() - ((currentWeek.getUTCDay() + 6) % 7));

        for (let week = new Date(firstWeek); week <= currentWeek; week.setUTCDate(week.getUTCDate() + 7)) {
          let total = 0;
          let days = 0;
          for (let offset = 0; offset < 7; offset++) {
            const date = new Date(week);
            date.setUTCDate(date.getUTCDate() + offset);
            if (date < first || date > today) continue;
            total += dailyPercent(keyOf(date));
            days++;
          }
          const weekEnd = new Date(week);
          weekEnd.setUTCDate(weekEnd.getUTCDate() + 6);
          labels.push(
            new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: '2-digit', timeZone: 'UTC' }).format(week)
            + '–' +
            new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC' }).format(weekEnd)
          );
          values.push(days ? Math.round((total / days) * 10) / 10 : 0);
        }
      } else {
        const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
        const firstMonth = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1));
        const lastMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
        for (let month = new Date(firstMonth); month <= lastMonth; month.setUTCMonth(month.getUTCMonth() + 1)) {
          let total = 0;
          let days = 0;
          const daysInMonth = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate();
          for (let day = 1; day <= daysInMonth; day++) {
            const date = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), day));
            if (date < first || date > today) continue;
            total += dailyPercent(keyOf(date));
            days++;
          }
          labels.push(`${monthNames[month.getUTCMonth()]} ${month.getUTCFullYear()}`);
          values.push(days ? Math.round((total / days) * 10) / 10 : 0);
        }
      }

      const last = values.length ? values[values.length - 1] : 0;
      const previous = values.length > 1 ? values[values.length - 2] : 0;
      const delta = previous > 0
        ? (Math.abs(last - previous) / previous * 100).toFixed(1)
        : (last > 0 ? '100' : '0');
      return { labels, data: values, isUp: last >= previous, delta, currentScore: last };
    }

    if (method === 'saveBatchSedekah') {
      const a=await current(); if(!roleIs(a.profile,'wali')&&!roleIs(a.profile,'admin')&&!roleIs(a.profile,'guru')) throw fail('Hanya wali kelas yang dapat mencatat nominal sedekah.');
      const batch=args[0]; if(!Array.isArray(batch)||!batch.length)return {status:'error',message:'Tidak ada data sedekah untuk disimpan.'};
      if(batch.length>500) throw fail('Maksimal 500 catatan per penyimpanan.');
      const clean=batch.map(x=>({nisn:String(x&&x.nisn||'').trim(),nama:String(x&&x.nama||'').trim(),tanggal:String(x&&x.tanggal||'').slice(0,10),nominal:Number(x&&x.nominal),catatan:String(x&&x.catatan||'-').trim()}));
      if(clean.some(x=>!x.nisn||!validDate(x.tanggal)||!Number.isFinite(x.nominal)||x.nominal<0))return {status:'error',message:'Data sedekah tidak valid. Nominal harus berupa angka nol atau lebih.'};
      await assertStudentNisns(clean.map(x=>x.nisn));
      const r=await db.schema('public').rpc('beesmart_save_batch_sedekah',{p_batch:clean});
      if(r.error) throw r.error; if(!r.data||r.data.status!=='success') throw fail(r.data&&r.data.message||'Batch sedekah gagal disimpan.'); return r.data;
    }
    if (method === 'saveThemeSettings') {
      await requireAdmin('mengubah tema aplikasi');
      const mode = String(args[0] || '').toLowerCase();
      const color = String(args[1] || '').trim();
      if (!['light','dark','auto'].includes(mode)) return {status:'error',message:'Mode tema tidak valid.'};
      if (!/^#[0-9a-f]{6}$/i.test(color)) return {status:'error',message:'Warna harus berupa kode HEX, misalnya #0BEA38.'};
      const rows = [{setting_key:'THEME_MODE',setting_value:mode},{setting_key:'THEME_COLOR',setting_value:color}];
      const saved = await db.from('app_settings').upsert(rows,{onConflict:'setting_key'});
      if (saved.error) throw saved.error;
      return {status:'success',message:'Tema berhasil disimpan dan akan digunakan oleh seluruh pengguna.'};
    }
    if (method === 'saveLogoUrl') {
      await requireAdmin('mengubah logo aplikasi');
      const url = String(args[0] || '').trim();
      if (url && !/^https:\/\//i.test(url) && !/^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,/i.test(url)) return {status:'error',message:'Logo harus berupa URL HTTPS atau gambar yang diunggah.'};
      const saved = await db.from('app_settings').upsert({setting_key:'LOGO_URL',setting_value:url},{onConflict:'setting_key'});
      if (saved.error) throw saved.error;
      return {status:'success',message:url?'Link logo berhasil disimpan.':'Logo bawaan BeeSmart berhasil diaktifkan kembali.',url:url};
    }
    if (method === 'uploadAppLogo') {
      await requireAdmin('mengunggah logo aplikasi');
      const dataUrl = String(args[0] || '');
      const mime = String(args[2] || '').toLowerCase();
      if (!/^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,/i.test(dataUrl)) return {status:'error',message:'Format gambar tidak didukung.'};
      if (!['image/png','image/jpeg','image/webp','image/gif','image/svg+xml'].includes(mime)) return {status:'error',message:'Format gambar tidak didukung.'};
      if (dataUrl.length > 2800000) return {status:'error',message:'Ukuran logo terlalu besar. Maksimal 2 MB.'};
      const saved = await db.from('app_settings').upsert({setting_key:'LOGO_URL',setting_value:dataUrl},{onConflict:'setting_key'});
      if (saved.error) throw saved.error;
      return {status:'success',message:'Logo berhasil diunggah dan diterapkan.',url:dataUrl};
    }
    if (method === 'savePwaIcons') {
      await requireAdmin('memperbarui ikon instalasi aplikasi');
      const x=args[0]||{}, icon192=String(x.icon192||''), icon512=String(x.icon512||'');
      const valid=v=>!v || (/^data:image\/png;base64,/i.test(v)&&v.length<700000);
      if(!valid(icon192)||!valid(icon512)) throw fail('Ikon PWA harus PNG dan berukuran wajar.');
      const rows=[{setting_key:'PWA_ICON_192',setting_value:icon192},{setting_key:'PWA_ICON_512',setting_value:icon512}];
      const saved=await db.from('app_settings').upsert(rows,{onConflict:'setting_key'});if(saved.error)throw saved.error;
      return {status:'success',message:'Ikon PWA berhasil diperbarui.'};
    }
    if (method === 'getAppSettings') {
      const {data,error}=await db.from('app_settings').select('*'); if(error) throw error;
      const out={appName:'BeeSmart',appSub:'Be Consistent, Bee Better!',themeMode:'dark',themeColor:'#0BEA38',logoUrl:''};
      const raw={}; (data||[]).forEach(r=>{ const k=String(val(r,['setting_key','key','name','setting','config_key'], '')).trim().toUpperCase(); const v=val(r,['setting_value','value','data','config_value'],''); if(k)raw[k]=v; });
      out.themeMode=raw.THEME_MODE||out.themeMode; out.themeColor=raw.THEME_COLOR||out.themeColor;
      if(String(out.themeColor).toLowerCase()==='#f1f5f9' || String(out.themeColor).toLowerCase()==='#1b941d') out.themeColor='#0BEA38';
      out.appName=raw.APP_NAME||out.appName; out.appSub=raw.APP_SUBTITLE||raw.APP_SUB||out.appSub;
      out.logoUrl=raw.LOGO_URL||'';
      const count=Math.max(0,Math.min(100,Number(raw.LOGO_DATA_PARTS)||0));
      if(!out.logoUrl&&count&&raw.LOGO_DATA_MIME){let b64='';for(let i=0;i<count;i++){const part=raw['LOGO_DATA_'+String(i).padStart(3,'0')];if(!part){b64='';break;}b64+=part;}if(b64)out.logoUrl='data:'+raw.LOGO_DATA_MIME+';base64,'+b64;}
      return out;
    }
    if (method === 'createHabitConfig') {
      await requireAdmin('menambah konfigurasi habit');
      const x=args[0]||{};
      const q=await db.schema('public').rpc('admin_create_habit_config_v2',{p_habit_id:String(x.habitId||'').trim(),p_label:String(x.label||'').trim(),p_options:x.options,p_has_reason:String(x.reasonMode||'false'),p_trigger_condition:String(x.triggerCondition||'')});
      if(q.error) throw q.error; return {status:'success',message:'Habit berhasil ditambahkan.'};
    }
    if (method === 'updateHabitLabel') {
      await requireAdmin('mengubah nama habit');
      const x=args[0]||{};
      const q=await db.schema('public').rpc('admin_update_habit_label',{p_habit_id:String(x.habitId||'').trim(),p_label:String(x.label||'').trim()});
      if(q.error) throw q.error; return {status:'success',message:'Nama habit berhasil diperbarui.'};
    }
    if (method === 'updateHabitConfig') {
      await requireAdmin('mengubah konfigurasi habit');
      const x=args[0]||{};
      const q=await db.schema('public').rpc('admin_update_habit_config_v2',{
        p_habit_id:String(x.habitId||'').trim(),
        p_label:String(x.label||'').trim(),
        p_options:x.options,
        p_has_reason:String(x.reasonMode||'false'),
        p_trigger_condition:String(x.triggerCondition||'')
      });
      if(q.error) throw q.error;
      return {status:'success',message:'Konfigurasi habit berhasil diperbarui.'};
    }
    if (method === 'setHabitActive') {
      await requireAdmin('mengubah status habit');
      const x=args[0]||{};
      const q=await db.schema('public').rpc('admin_set_habit_active',{p_habit_id:String(x.habitId||'').trim(),p_is_active:!!x.isActive});
      if(q.error) throw q.error; return {status:'success',message:'Status habit berhasil diperbarui.'};
    }
    if (method === 'saveHabitGenderOptions') {
      await requireAdmin('mengubah opsi habit');
      const x=args[0]||{};
      const q=await db.schema('public').rpc('admin_update_habit_gender_options',{p_habit_id:String(x.habitId||'').trim(),p_options:x.options});
      if(q.error) throw q.error; return {status:'success',message:'Opsi habit berhasil disimpan.'};
    }
    if (method === 'getAdminHabitConfig') {
      await requireAdmin('melihat konfigurasi habit');
      const {data,error}=await db.schema('beesmart').from('habit_config').select('*').order('id',{ascending:true});
      if(error) throw error;
      return (data||[]).map(r=>{
        const rawOpts=Array.isArray(r.pilihan_jawaban)?r.pilihan_jawaban:[];
        const rawScores=Array.isArray(r.skor_jawaban)?r.skor_jawaban:[];
        const options=rawOpts.map((x,i)=>({label:String(x),score:Number(rawScores[i]||0)}));
        const stored=r.opsi_gender&&typeof r.opsi_gender==='object'?r.opsi_gender:{};
        const genderOptions={
          UMUM:Array.isArray(stored.UMUM)?stored.UMUM.slice():[],
          PUTRA:Array.isArray(stored.PUTRA)?stored.PUTRA.slice():[],
          PUTRI:Array.isArray(stored.PUTRI)?stored.PUTRI.slice():[]
        };
        if(!genderOptions.UMUM.length&&!genderOptions.PUTRA.length&&!genderOptions.PUTRI.length)genderOptions.UMUM=options;
        const reasonMode=String(r.has_reason||'false').toLowerCase();
        return {id:String(r.id),label:String(r.label||r.id),options,genderOptions,isActive:r.is_active!==false,has_reason:['true','1','ya','optional','required'].includes(reasonMode),reasonMode:['optional','required'].includes(reasonMode)?reasonMode:(['true','1','ya'].includes(reasonMode)?'required':'false'),trigger_condition:String(r.trigger_condition||'')};
      });
    }
    if (method === 'getHabitConfig') {
      const auth=await w.BeeSmartDB.getCurrentSession();
      const studentGender=String(auth&&auth.profile&&auth.profile.gender||'').toUpperCase();
      const {data,error}=await db.from('habit_config').select('*'); if(error) throw error;
      return (data||[]).filter(r=>val(r,['is_active','aktif','active'],true)!==false && String(val(r,['is_active','aktif','active'],'true')).toLowerCase()!=='false').map(r=>{
        const id=String(val(r,['habit_id','id','kode'],'')).trim();
        const byGender=r.opsi_gender&&typeof r.opsi_gender==='object'?r.opsi_gender:{};
        const genderOptions=Array.isArray(byGender[studentGender])?byGender[studentGender]:[];
        const commonOptions=Array.isArray(byGender.UMUM)?byGender.UMUM:[];
        const genderLabels=new Set(genderOptions.map(o=>String(o&&o.label||'').trim().toLocaleLowerCase()));
        const visibleOptions=[...commonOptions.filter(o=>!genderLabels.has(String(o&&o.label||'').trim().toLocaleLowerCase())),...genderOptions];
        const rawOpts=genderOptions.length||commonOptions.length?visibleOptions:val(r,['pilihan_jawaban','options','opsi','pilihan','answer_options'],[]);
        const rawScores=val(r,['skor_jawaban','scores','skor_opsi','nilai'],[]);
        let opts=[];
        if(Array.isArray(rawOpts)) opts=rawOpts.map((x,i)=>typeof x==='object'?{label:String(val(x,['label','jawaban','name'],'')),score:Number(val(x,['score','skor','nilai'],0))}:{label:String(x),score:Number(rawScores[i]||0)});
        else if(typeof rawOpts==='string') { const labels=rawOpts.split(/[|;]/).map(x=>x.trim()).filter(Boolean); const scores=Array.isArray(rawScores)?rawScores:String(rawScores||'').split(/[|,;]/); opts=labels.map((x,i)=>({label:String(x),score:Number(scores[i]||0)})); }
        return {id,label:String(val(r,['label','nama_habit','habit_name','name'],id)),opsi_gender:r.opsi_gender||{},options:opts,maxScore:opts.reduce((m,x)=>Math.max(m,x.score),0),has_reason:['true','1','ya','optional','required'].includes(String(val(r,['has_reason','perlu_alasan','alasan'],'false')).toLowerCase()),reason_mode:['optional','required'].includes(String(val(r,['has_reason'],'false')).toLowerCase())?String(r.has_reason).toLowerCase():(['true','1','ya'].includes(String(val(r,['has_reason'],'false')).toLowerCase())?'required':'false'),trigger_condition:String(val(r,['trigger_condition','kondisi pemicu'],'')||'')};
      }).filter(x=>x.id);
    }
    if (method === 'getMonitoringPeriods') {
      const {data,error}=await db.from('monitoring_periods').select('*').order('tanggal_mulai',{ascending:false}); if(error) throw error;
      const rows=data||[]; const active=rows.find(r=>String(val(r,['status'],'')).toLowerCase()==='aktif' || val(r,['is_active'],false)===true);
      const fmt=r=>({id:val(r,['period_id','id']),name:val(r,['nama_periode','name','nama'],'Periode'),start:val(r,['tanggal_mulai','start_date']),end:val(r,['tanggal_selesai','end_date']),status:val(r,['status'],active&&r===active?'AKTIF':'SELESAI')});
      return {status:'success',active:active?fmt(active):{inactive:true},periods:rows.map(fmt)};
    }
    if (method === 'getStreakMascotAssets') {
      const response=await fetch('Mascots.html?v=27',{cache:'force-cache'}); if(!response.ok)throw fail('Aset maskot tidak dapat dimuat.');
      const assets=JSON.parse(await response.text()); if(!Array.isArray(assets)||assets.length!==16)throw fail('Aset maskot harus berisi 16 level.'); return assets;
    }
    if (method === 'saveSiswaJournal') {
      const a=await current(), p=a.profile, x=args[0]||{};
      if(!roleIs(p,'siswa') || String(x.nisn||'').trim()!==String(p.nisn||'').trim()) throw fail('Siswa hanya dapat mengubah jurnal miliknya.');
      const period=await activePeriod();
      const d=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'});
      if(!inPeriod(d,period)) return {status:'error',message:'Tanggal jurnal berada di luar periode pemantauan aktif.'};
      const keys=['kebaikan','kesalahan','target','parentHelp'];
      if(!keys.some(k=>Object.prototype.hasOwnProperty.call(x,k)) && !Object.prototype.hasOwnProperty.call(x,'parent_help')) return {status:'error',message:'Tidak ada bagian jurnal atau rencana yang dikirim.'};
      const q=await db.from('journals').select('*').eq('period_id',period.period_id).eq('nisn',p.nisn).eq('tanggal',d).order('timestamp',{ascending:false}).limit(1);
      if(q.error) throw q.error;
      const old=(q.data||[])[0];
      const payload={period_id:period.period_id,nisn:p.nisn,nama:String(x.nama||p.nama||'').trim(),tanggal:d,timestamp:new Date().toISOString()};
      for(const k of keys){const col=k==='parentHelp'?'parent_help':k;if(Object.prototype.hasOwnProperty.call(x,k))payload[col]=String(x[k]??'').trim();else if(k==='parentHelp'&&Object.prototype.hasOwnProperty.call(x,'parent_help'))payload[col]=String(x.parent_help??'').trim();}
      const saved=old?await db.from('journals').update(payload).eq('id',old.id).select('id').maybeSingle():await db.from('journals').insert(payload).select('id').single();
      if(saved.error) throw saved.error; if(!saved.data)throw fail('Jurnal belum dapat diverifikasi tersimpan.');
      return {status:'success',message:old?'Perubahan berhasil disimpan tanpa menghapus bagian lainnya.':'Jurnal berhasil disimpan.',tanggal:d,updated:keys.filter(k=>Object.prototype.hasOwnProperty.call(x,k)||(k==='parentHelp'&&Object.prototype.hasOwnProperty.call(x,'parent_help')))};
    }
    if (method === 'saveParentJournalResponse') {
      const a=await current(),p=a.profile,x=args[0]||{};
      if(!roleIs(p,'orang tua') && !roleIs(p,'ortu')) throw fail('Fitur ini hanya untuk akun orang tua.');
      const nisn=String(x.nisn||'').trim(),d=String(x.tanggal||'').slice(0,10),response=String(x.response||'').trim();
      let allowed=!!nisn&&nisn===String(p.nisn||'').trim();
      if(nisn&&!allowed){const access=await db.schema('public').rpc('parent_can_access_student',{p_nisn:nisn});if(access.error)throw access.error;allowed=access.data===true;}
      if(!allowed)throw fail('Akun keluarga tidak memiliki akses ke siswa yang dipilih.');
      if(!validDate(d)||!response) return {status:'error',message:'Identitas, tanggal, atau tanggapan jurnal tidak valid.'};
      if(response.length>1200) return {status:'error',message:'Tanggapan maksimal 1.200 karakter.'};
      const period=await activePeriod(); if(!inPeriod(d,period)) return {status:'error',message:'Tanggal berada di luar periode pemantauan aktif.'};
      const q=await db.from('journals').select('id').eq('period_id',period.period_id).eq('nisn',nisn).eq('tanggal',d).order('timestamp',{ascending:false}).limit(1);
      if(q.error) throw q.error; if(!(q.data||[]).length) return {status:'error',message:'Jurnal anak pada tanggal tersebut tidak ditemukan.'};
      const u=await db.from('journals').update({parent_response:response,parent_response_timestamp:new Date().toISOString()}).eq('id',q.data[0].id).select('id').maybeSingle(); if(u.error)throw u.error;if(!u.data)throw fail('Tanggapan belum dapat diverifikasi tersimpan.');
      return {status:'success',message:'Tanggapan berhasil dikirim kepada anak.',tanggal:d,response};
    }
    if (method === 'saveTeacherNote') {
      const a=await current(),p=a.profile,x=args[0]||{}; if(!roleIs(p,'wali')) throw fail('Hanya wali kelas yang dapat mengirim catatan.');
      const nisn=String(x.nisn||'').trim(),period=await activePeriod(),d=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'});
      if(nisn) await assertStudentNisns([nisn]);
      const kategori=String(x.kategori||'').trim(),catatan=String(x.catatan||'').trim();if(!nisn||!inPeriod(d,period)) return {status:'error',message:'Identitas siswa atau periode pemantauan tidak valid.'};if(!catatan)return {status:'error',message:'Isi catatan sebelum mengirim.'};
      const r=await db.from('teacher_notes').insert({period_id:period.period_id,nisn,nama_siswa:String(x.namaSiswa||'').trim(),tanggal:d,kategori,catatan,created_by:p.id}).select('id').single();
      if(r.error)throw r.error;if(!r.data)throw fail('Catatan belum dapat diverifikasi tersimpan.'); return {status:'success',message:'Pesan terkirim ke Orang Tua.',id:r.data.id};
    }
    if (method === 'saveBatchPresensi') {
      const a=await current(); if(!roleIs(a.profile,'wali')&&!roleIs(a.profile,'admin')&&!roleIs(a.profile,'guru')) throw fail('Hanya wali kelas yang dapat mencatat presensi.');
      const batch=args[0]; if(!Array.isArray(batch)||!batch.length)return {status:'error',message:'Tidak ada data presensi untuk disimpan.'};
      if(batch.length>500) throw fail('Maksimal 500 catatan per penyimpanan.');
      const clean=batch.map(x=>({nisn:String(x&&x.nisn||'').trim(),nama:String(x&&x.nama||'').trim(),tanggal:String(x&&x.tanggal||'').slice(0,10),status:String(x&&x.status||'').trim(),keterangan:String(x&&x.keterangan||'-').trim()}));
      if(clean.some(x=>!x.nisn||!validDate(x.tanggal)||!x.status))return {status:'error',message:'Data presensi tidak lengkap atau tanggal tidak valid.'};
      const todayWib=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'});
      if(clean.some(x=>x.tanggal>todayWib))return {status:'error',message:'Tanggal presensi tidak boleh melebihi hari ini (WIB).'};
      await assertStudentNisns(clean.map(x=>x.nisn));
      const r=await db.schema('public').rpc('beesmart_save_batch_presensi',{p_batch:clean});
      if(r.error) throw r.error; if(!r.data||r.data.status!=='success') throw fail(r.data&&r.data.message||'Batch presensi gagal disimpan.'); return r.data;
    }
    if (method === 'saveBatchPuasa') {
      const a=await current();if(!roleIs(a.profile,'wali')&&!roleIs(a.profile,'admin')&&!roleIs(a.profile,'guru'))throw fail('Hanya wali kelas yang dapat mencatat puasa.');
      const x=args[0]||{},d=String(x.tanggal||'').slice(0,10),jenis=String(x.jenis||'').trim();
      if(!validDate(d)||!jenis||!Array.isArray(x.data)||!x.data.length)return {status:'error',message:'Data atau tanggal puasa tidak valid.'};
      if(x.data.length>500) throw fail('Maksimal 500 catatan per penyimpanan.');
      const clean=x.data.map(item=>({nisn:String(item&&item.nisn||'').trim(),nama:String(item&&item.nama||'').trim(),status:String(item&&item.status||'').trim()}));
      if(clean.some(item=>!item.nisn||!item.status))return {status:'error',message:'Ada siswa dengan NISN atau status puasa yang kosong. Tidak ada data yang disimpan.'};
      await assertStudentNisns(clean.map(item=>item.nisn));
      const r=await db.schema('public').rpc('beesmart_save_batch_puasa',{p_tanggal:d,p_jenis:jenis,p_batch:clean});
      if(r.error) throw r.error; if(!r.data||r.data.status!=='success') throw fail(r.data&&r.data.message||'Batch puasa gagal disimpan.'); return r.data;
    }
    if (method === 'updatePuasaStatus') {
      const a=await current(),p=a.profile;
      if(!roleIs(p,'wali')&&!roleIs(p,'admin'))throw fail('Hanya Wali Kelas atau Admin yang dapat mengoreksi tanggungan puasa.');
      const x=args[0]||{},nisn=String(x.nisn||'').trim(),date=String(x.tanggal||'').slice(0,10);
      const replacement=String(x.replacementDate||x.tanggalPengganti||'').slice(0,10);
      const note=String(x.note||x.catatan||'').trim();
      if(!nisn||!validDate(date)||!validDate(replacement)||replacement<=date)throw fail('Tanggal puasa dan tanggal pengganti tidak valid. Tanggal pengganti harus setelah tanggal asal.');
      if(!note)throw fail('Catatan koreksi wajib diisi agar riwayat audit lengkap.');
      await assertStudentNisns([nisn]);
      const period=await activePeriod();
      const listed=await db.schema('public').rpc('beesmart_puasa_list_monitorings',{p_class_id:null});
      if(listed.error)throw listed.error;
      let monitorings=listed.data;
      if(typeof monitorings==='string'){try{monitorings=JSON.parse(monitorings)}catch(_){monitorings=[]}}
      if(!Array.isArray(monitorings))monitorings=monitorings&&Array.isArray(monitorings.rows)?monitorings.rows:[];
      const candidates=monitorings.filter(m=>m&&m.is_active!==false&&String(m.period_id||'')===String(period.period_id));
      const matches=[];
      for(const m of candidates){
        const recap=await db.schema('public').rpc('beesmart_puasa_recap',{
          p_monitoring_id:m.id,p_month:Number(date.slice(5,7)),p_year:Number(date.slice(0,4)),p_status:'Tidak Puasa',p_name:null
        });
        if(recap.error)throw recap.error;
        const rows=recap.data&&Array.isArray(recap.data.rows)?recap.data.rows:[];
        rows.filter(r=>String(r.nisn||'').trim()===nisn&&String(r.tanggal||'').slice(0,10)===date&&String(r.status||'')==='Tidak Puasa')
          .forEach(r=>matches.push({monitoring:m,row:r}));
      }
      if(matches.length!==1)throw fail(matches.length===0
        ?'Tanggungan tidak ditemukan pada Generic Puasa periode aktif. Catatan Puasa lama tidak dapat ditandai lunas tanpa data tanggal pengganti dan audit.'
        :'Ada lebih dari satu monitoring dengan tanggungan pada tanggal ini. Lakukan koreksi dari menu Generic Puasa agar monitoring yang tepat dipilih.');
      const target=matches[0].row,monitoring=matches[0].monitoring;
      const rpcName=target.id?'beesmart_puasa_correct_answer':'beesmart_puasa_correct_pending';
      const payload=target.id
        ? {p_answer_id:target.id,p_status:'Sudah Diganti',p_replacement_date:replacement,p_note:note}
        : {p_monitoring_id:monitoring.id,p_profile_id:target.profile_id,p_tanggal:date,p_status:'Sudah Diganti',p_replacement_date:replacement,p_note:note};
      const saved=await db.schema('public').rpc(rpcName,payload);
      if(saved.error)throw saved.error;
      if(!saved.data||saved.data.status!=='success')throw fail('Koreksi belum dapat diverifikasi tersimpan.');
      return {status:'success',message:'Tanggungan puasa berhasil ditandai sudah diganti. Tanggal pengganti dan catatan audit tersimpan.',replacementDate:replacement};
    }
    if (method === 'saveParentValidation') {
      const a=await current(),p=a.profile,x=args[0]||{};if(!roleIs(p,'orang tua')&&!roleIs(p,'ortu'))throw fail('Validasi ini hanya dapat dikirim oleh akun orang tua.');
      const nisn=String(x.nisn||'').trim(),d=String(x.tanggal||'').slice(0,10),status=String(x.status||'Sesuai').trim();let allowed=!!nisn&&nisn===String(p.nisn||'').trim();if(nisn&&!allowed){const access=await db.schema('public').rpc('parent_can_access_student',{p_nisn:nisn});if(access.error)throw access.error;allowed=access.data===true;}if(!allowed||!validDate(d))return {status:'error',message:'Akun keluarga tidak memiliki akses ke siswa atau tanggal validasi tidak valid.'};
      if(!['Sesuai','Tidak Sesuai','Perlu Bimbingan'].includes(status))return {status:'error',message:'Pilihan status validasi tidak dikenali.'};const period=await activePeriod();if(!inPeriod(d,period))return {status:'error',message:'Tanggal validasi berada di luar periode pemantauan aktif.'};
      const q=await db.from('parent_validations').select('id').eq('period_id',period.period_id).eq('nisn',nisn).eq('tanggal',d).order('created_at',{ascending:false}).limit(1);if(q.error)throw q.error;
      const payload={period_id:period.period_id,nisn,nama:String(x.nama||p.namaSiswa||p.nama||'').trim(),tanggal:d,status,catatan:String(x.catatan||'').trim(),keterangan_wali:String(x.keteranganWali||x.keterangan_wali||'').trim(),validated_by:p.authUserId,updated_at:new Date().toISOString()};
      const r=(q.data||[]).length?await db.from('parent_validations').update(payload).eq('id',q.data[0].id).select('id,status').maybeSingle():await db.from('parent_validations').insert(payload).select('id,status').single();if(r.error)throw r.error;if(!r.data||String(r.data.status)!==status)throw fail('Validasi belum dapat diverifikasi tersimpan.');return {status:'success',message:'Validasi tersimpan dan berhasil diverifikasi.',tanggal:d,validationStatus:status};
    }
    if (method === 'clearStreakNotif') {
      const a=await current(),p=a.profile,nisn=String(args[0]||'').trim(),expected=String(args[1]||'').trim();
      if(!nisn||(!roleIs(p,'siswa')&&!roleIs(p,'wali'))||(roleIs(p,'siswa')&&nisn!==String(p.nisn||'').trim()))throw fail('Tidak memiliki akses untuk mengubah notifikasi streak ini.');
      if(expected){
        const ack=await db.schema('public').rpc('beesmart_ack_streak_notif',{p_nisn:nisn,p_expected_notif:expected});
        if(ack.error)throw ack.error;
        return {status:'success',cleared:ack.data===true};
      }
      const r=await db.schema('public').rpc('beesmart_clear_streak_notif',{p_nisn:nisn});
      if(r.error)throw r.error;
      return {status:'success'};
    }
    if (method === 'saveSiswaHabitLog') {
      const a=await current(),p=a.profile;
      if(!roleIs(p,'siswa')||!p.nisn)throw fail('Sesi siswa tidak valid. Silakan login kembali.');
      const x=args[0]||{};
      if(!x.habits||typeof x.habits!=='object'||Array.isArray(x.habits)||!Object.keys(x.habits).length)throw fail('Data habit tidak valid. Lengkapi seluruh habit sebelum menyimpan.');
      if(!validDate(x.tanggal))throw fail('Tanggal pengisian tidak valid.');
      // RPC SECURITY DEFINER memvalidasi auth.uid(), periode, seluruh habit aktif,
      // jawaban, alasan wajib, skor, serta aturan streak secara atomik di database.
      const rpc=await db.schema('public').rpc('save_daily_habits',{p_tanggal:String(x.tanggal).slice(0,10),p_habits:x.habits,p_reasons:x.reasons||{}});
      if(rpc.error)throw rpc.error;
      const result=rpc.data||{};
      if(result.status!=='success'&&result.success!==true)throw fail(result.message||'Habit belum berhasil disimpan.');
      return {status:'success',message:result.message||'Habit berhasil disimpan.',tanggal:result.tanggal||x.tanggal,skor:Number(result.skor??result.total_skor)||0,streak:Number(result.streak)||0,notifLevel:result.notifLevel||'',isDimmed:!!result.isDimmed,level:Number(result.level)||0,period_id:result.period_id||null};
    }
    if (method === 'exportMonitoringBackupExcel') {
      await requireTeacher(); const periodId=String(args[1]||'').trim();
      const periods=await allRows('monitoring_periods','tanggal_mulai');let selected=null;
      if(periodId){selected=periods.find(x=>String(x.period_id)===periodId);if(!selected)throw fail('Periode arsip tidak ditemukan.');}
      const names=['habit_entries','presensi_logs','puasa_logs','sedekah_logs','parent_validations','journals','teacher_notes','streak_status','streak_archive'];
      const [profiles,habits,...datasets]=await Promise.all([allRows('profiles','nama'),allRows('habit_config','created_at'),...names.map(n=>allRows(n,n==='streak_status'?'last_update':(n==='streak_archive'?'data_diarsipkan':'tanggal')))]);
      const students=profiles.filter(x=>roleIs({role:x.role},'siswa')&&x.nisn);
      const sheets={INFO_BACKUP:[['Aplikasi','BeeSmart'],['Diekspor',new Date().toISOString()],['Cakupan',selected?(selected.nama_periode||selected.name||selected.period_id):'SELURUH DATA'],['Periode ID',selected?selected.period_id:'SEMUA']],DAFTAR_SISWA:[['NISN','NAMA','STATUS'],...students.map(x=>[x.nisn,x.nama,x.status_siswa||''])],KONFIGURASI_HABIT:[['ID','Nama Habit','Aktif','Pilihan Jawaban','Skor Jawaban'],...habits.map(x=>[x.id,x.label,x.is_active,JSON.stringify(x.pilihan_jawaban||[]),JSON.stringify(x.skor_jawaban||[])])],MONITORING_PERIODS:[['ID','Nama','Mulai','Selesai','Status'],...periods.map(x=>[x.period_id,x.nama_periode,x.tanggal_mulai,x.tanggal_selesai,x.status])]};
      const backupHeaders={habit_entries:['id','nisn','tanggal','habit_id','jawaban','skor','alasan','timestamp','period_id'],presensi_logs:['id','period_id','nisn','nama','tanggal','status','keterangan','created_at','updated_at'],puasa_logs:['id','period_id','nisn','nama','tanggal','jenis_puasa','status','created_at','updated_at'],sedekah_logs:['id','period_id','nisn','nama','tanggal','nominal','catatan','created_at','updated_at'],parent_validations:['id','period_id','nisn','nama','tanggal','status','catatan','keterangan_wali','validated_by','created_at','updated_at'],journals:['id','timestamp','nisn','nama','kebaikan','kesalahan','target','parent_help','tanggal','parent_response','parent_response_timestamp','period_id'],teacher_notes:['id','period_id','nisn','nama_siswa','tanggal','kategori','catatan','created_by','created_at'],streak_status:['id','nisn','period_id','streak_count','sisa_pulih','multiplier','level','missed_run','last_update','last_evaluated_date','level_anchor_streak','penalty_applied','notif'],streak_archive:['id','period_id','nama_periode','data_diarsipkan','nisn','nama','streak_count','sisa_pulih','last_update','notif']};
      names.forEach((name,i)=>{let rows=datasets[i]||[];if(selected){rows=rows.filter(r=>{if(name==='streak_archive')return String(r.period_id)===String(selected.period_id);if(r.period_id)return String(r.period_id)===String(selected.period_id);return inPeriod(r.tanggal||r.last_update,selected);});}const cols=rows.length?Object.keys(rows[0]):backupHeaders[name];sheets[name.toUpperCase()]=[cols,...rows.map(r=>cols.map(k=>r[k]??''))];});
      const file= xlsxBase64(sheets,'BeeSmart_Backup_'+(periodId?String(periodId).replace(/[^A-Za-z0-9_-]/g,'_'):'Seluruh_Data')+'.xlsx');return file;
    }
    if (method === 'generateSedekahRekapExcel' || method === 'generateSedekahRekapPDF') {
      const account=await requireTeacher();
      const scope=await teacherNisnScope(account);
      const arg=args[0]||{};
      const startMonth=typeof arg==='string'?arg:String(arg.startMonth||arg.start||'');
      const endMonth=typeof arg==='string'?arg:String(arg.endMonth||arg.end||'');
      if(!/^\d{4}-\d{2}$/.test(startMonth)||!/^\d{4}-\d{2}$/.test(endMonth)||startMonth>endMonth)throw fail('Rentang bulan Sedekah tidak valid.');
      const period=await activePeriodRows();
      const periodStart=String(period.tanggal_mulai||'').slice(0,7);
      const todayWib=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'});
      const currentMonth=todayWib.slice(0,7);
      const periodEnd=String(period.tanggal_selesai||todayWib).slice(0,7);
      if((periodStart&&startMonth<periodStart)||endMonth>currentMonth||(periodEnd&&endMonth>periodEnd))throw fail('Rentang bulan harus berada di dalam periode aktif dan tidak boleh melewati bulan berjalan.');
      const months=[];
      let cursor=new Date(startMonth+'-01T00:00:00Z'),last=new Date(endMonth+'-01T00:00:00Z'),guard=0;
      while(cursor<=last&&guard++<36){months.push(cursor.toISOString().slice(0,7));cursor.setUTCMonth(cursor.getUTCMonth()+1);}
      if(!months.length||guard>36)throw fail('Rentang bulan kosong atau terlalu panjang (maksimal 36 bulan).');
      const d=await getReportData(period,scope);
      const students=d.students.map(s=>({nisn:s.nisn,nama:s.nama,byMonth:{},stampByMonth:{},total:0}));
      const byNisn=new Map(students.map(s=>[String(s.nisn),s]));
      d.periodSedekah.filter(r=>months.includes(String(r.tanggal||'').slice(0,7))).forEach(r=>{
        const st=byNisn.get(String(r.nisn||'').trim());if(!st)return;
        const month=String(r.tanggal||'').slice(0,7);
        const stamp=String(r.updated_at||r.created_at||r.tanggal||'');
        if(!st.stampByMonth[month]||stamp>=st.stampByMonth[month]){st.byMonth[month]=Number(r.nominal)||0;st.stampByMonth[month]=stamp;}
      });
      students.forEach(st=>{st.total=months.reduce((sum,m)=>sum+(Number(st.byMonth[m])||0),0);});
      students.sort((a,b)=>a.nama.localeCompare(b.nama,'id'));
      const headers=['No.','Nama Siswa',...months.map(m=>m),'Total'];
      const table=students.map((st,i)=>[i+1,st.nama,...months.map(m=>Number(st.byMonth[m])||0),st.total]);
      const totalRow=['','TOTAL',...months.map(m=>students.reduce((sum,st)=>sum+(Number(st.byMonth[m])||0),0)),students.reduce((sum,st)=>sum+st.total,0)];
      const rangeLabel=startMonth===endMonth?startMonth:startMonth+' s.d. '+endMonth;
      if(method==='generateSedekahRekapExcel')return xlsxBase64({'REKAP SEDEKAH':[['REKAP SEDEKAH BeeSmart'],['Periode',period.nama_periode||period.period_id],['Rentang Bulan',rangeLabel],['Jumlah Siswa',students.length],[],headers,...table,totalRow]},'Rekap_Sedekah_'+startMonth+'_sd_'+endMonth+'.xlsx');
      return await pdfBase64('REKAP SEDEKAH BeeSmart','Periode '+(period.nama_periode||period.period_id)+' | '+rangeLabel,headers,[...table,totalRow],'Rekap_Sedekah_'+startMonth+'_sd_'+endMonth+'.pdf','landscape');
    }
    if (method === 'getWaliStudentList' || method === 'generateWaliStudentListExcel' || method === 'generateWaliStudentListPDF') {
      const account=await requireTeacher();
      const scope=await teacherNisnScope(account);
      const period=await activePeriodRows();
      const d=await getReportData(period,scope);
      const rows=d.students.map((student,index)=>({no:index+1,nisn:student.nisn,nama:student.nama}));
      if(method==='getWaliStudentList')return {status:'success',rows,period:period.nama_periode||period.period_id};
      const table=rows.map(r=>[r.no,r.nama]);
      if(method==='generateWaliStudentListExcel')return xlsxBase64({'DAFTAR SISWA':[['DAFTAR SISWA KELAS'],['Periode',period.nama_periode||period.period_id],[],['No.','Nama Siswa'],...table]},'Daftar_Siswa_Kelas.xlsx');
      return await pdfBase64('DAFTAR SISWA KELAS','SMP Birrul Walidain Muhammadiyah Sragen | '+(period.nama_periode||period.period_id),['No.','Nama Siswa'],table,'Daftar_Siswa_Kelas.pdf','portrait');
    }
    if (method === 'generateWaliPresensiReportExcel' || method === 'generateWaliPresensiReportPDF') {
      const account=await requireTeacher();
      const scope=await teacherNisnScope(account);
      const period=await activePeriodRows();
      const d=await getReportData(period,scope);
      const rows=d.students.map((student,index)=>{
        const item=d.byNisn.get(student._reportKey||student.nisn);
        const p=item&&item.presensi||{};
        return {no:index+1,nama:student.nama,hadir:Number(p.Hadir)||0,sakit:Number(p.Sakit)||0,izin:Number(p.Izin)||0,absen:Number(p.Alpha)||0};
      });
      const total=rows.reduce((a,r)=>({hadir:a.hadir+r.hadir,sakit:a.sakit+r.sakit,izin:a.izin+r.izin,absen:a.absen+r.absen}),{hadir:0,sakit:0,izin:0,absen:0});
      const table=rows.map(r=>[r.no,r.nama,r.hadir,r.sakit,r.izin,r.absen]);
      table.push(['','TOTAL KELAS',total.hadir,total.sakit,total.izin,total.absen]);
      const subtitle='SMP Birrul Walidain Muhammadiyah Sragen | '+(period.nama_periode||period.period_id);
      const headers=['No.','Nama Siswa','Hadir','Sakit','Izin','Absen'];
      if(method==='generateWaliPresensiReportExcel')return xlsxBase64({'PRESENSI SISWA':[['REKAP PRESENSI SISWA'],['Periode',period.nama_periode||period.period_id],[],headers,...table]},'Rekap_Presensi_Siswa.xlsx');
      return await pdfBase64('REKAP PRESENSI SISWA',subtitle,headers,table,'Rekap_Presensi_Siswa.pdf','portrait');
    }
    if (method === 'generateLaporanKelasExcel' || method === 'generateLaporanKelasPDF') {
      const account=await requireTeacher();const scope=await teacherNisnScope(account);const period=await activePeriodRows();const d=await getReportData(period,scope);const today=monthKey;const days=Number(today.slice(0,4))===new Date().getFullYear()?Number(today.slice(5,7))===new Date().getMonth()+1?new Date().getDate():new Date(Number(today.slice(0,4)),Number(today.slice(5,7)),0).getDate():new Date(Number(today.slice(0,4)),Number(today.slice(5,7)),0).getDate();
      const headers=['No','Nama Siswa','NISN','Rata-rata Skor','Streak','Sedekah (Rp)','Puasa (Hari)','Hadir','Sakit','Izin','Alpha',...d.habits.map(h=>h.label+' (%)')];
      const maxDaily=d.habits.reduce((sum,h)=>sum+Math.max(0,...(Array.isArray(h.skor_jawaban)?h.skor_jawaban.map(Number):[])),0);const monthStart=today+'-01';const periodStart=String(period.tanggal_mulai||monthStart).slice(0,10);const elapsedStart=periodStart>monthStart?periodStart:monthStart;const elapsedDays=Math.max(1,Math.floor((new Date(today+'T12:00:00+07:00')-new Date(elapsedStart+'T12:00:00+07:00'))/86400000)+1);const rows=d.students.map((s,i)=>{const x=d.byNisn.get(s._reportKey||s.nisn);const totalRaw=d.entries.filter(r=>String(r.nisn)===s.nisn).reduce((sum,r)=>sum+scoreForReport(d.habits.find(z=>String(z.id)===String(r.habit_id))||{},r.jawaban),0);const avg=maxDaily?Math.round(totalRaw/(maxDaily*elapsedDays)*100):0;const habitPct=d.habits.map(h=>{const max=Math.max(0,...(Array.isArray(h.skor_jawaban)?h.skor_jawaban.map(Number):[]));const count=x.habitCounts[h.id]||0;return count&&max?Math.round((x.habitScores[h.id]||0)/(max*count)*100):0;});return [i+1,s.nama,s.nisn,avg,x.streak,x.sedekah,x.puasa,x.presensi.Hadir,x.presensi.Sakit,x.presensi.Izin,x.presensi.Alpha,...habitPct];});
      if(method==='generateLaporanKelasExcel')return xlsxBase64({'LAPORAN KELAS':[['LAPORAN BULANAN PENDIDIKAN KARAKTER KELAS'],['SMP Birrul Walidain Muhammadiyah Sragen'],['Bulan',today],['Periode',period.nama_periode||period.period_id],[],headers,...rows]},'Laporan_Kelas_'+today+'.xlsx');
      return await pdfBase64('LAPORAN PENDIDIKAN KARAKTER KELAS','SMP Birrul Walidain Muhammadiyah Sragen | '+today,['No','Nama','NISN','Rata2','Streak','Sedekah','Puasa','H','S','I','A',...d.habits.map(h=>h.label)],rows,'Laporan_Kelas_'+today+'.pdf','landscape');
    }
    if (method === 'generateRaporSiswaPDF' || method === 'generateRaporSemuaSiswaPDF') {
      const account=await requireTeacher();const scope=await teacherNisnScope(account);const period=await activePeriodRows();const d=await getReportData(period,scope);const target=method==='generateRaporSiswaPDF'?String(args[0]||'').trim():'';if(target&&!d.byNisn.has(target))throw fail('Profil siswa tidak ditemukan atau tidak termasuk dalam data siswa.');const selected=target?[d.byNisn.get(target)]:d.students.map(s=>d.byNisn.get(s._reportKey||s.nisn));if(!selected.length)throw fail('Belum ada profil siswa yang dapat dimasukkan ke rapor.');
      const JsPDF=await loadJsPdf();const doc=new JsPDF({orientation:'portrait',unit:'mm',format:'a4'});const pageW=doc.internal.pageSize.getWidth(),pageH=doc.internal.pageSize.getHeight();
      const todayWib=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'});const start=String(period.tanggal_mulai||todayWib).slice(0,10);const end=String(period.tanggal_selesai&&period.tanggal_selesai<todayWib?period.tanggal_selesai:todayWib).slice(0,10);const dayCount=Math.max(1,Math.floor((new Date(end+'T12:00:00+07:00')-new Date(start+'T12:00:00+07:00'))/86400000)+1);
      const maxByHabit=h=>Math.max(0,...(Array.isArray(h.skor_jawaban)?h.skor_jawaban.map(Number):[]));const maxDaily=d.habits.reduce((sum,h)=>sum+maxByHabit(h),0);const money=v=>'Rp '+(Number(v)||0).toLocaleString('id-ID');
      selected.forEach((student,index)=>{
        if(index)doc.addPage();const x=d.byNisn.get(student._reportKey||student.nisn);const raw=d.habits.reduce((sum,h)=>sum+(Number(x.habitScores[h.id])||0),0);const avg=maxDaily?Math.round(raw/(maxDaily*dayCount)*100):0;
        doc.setFillColor(7,74,49);doc.rect(0,0,pageW,35,'F');doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(16);doc.text('BeeSmart',14,14);doc.setFontSize(9);doc.setFont('helvetica','normal');doc.text('SMP Birrul Walidain Muhammadiyah Sragen',14,21);doc.setFont('helvetica','bold');doc.setFontSize(12);doc.text('RAPOR KEBIASAAN BAIK',pageW-14,14,{align:'right'});doc.setFont('helvetica','normal');doc.setFontSize(8);doc.text('Laporan periode pemantauan',pageW-14,21,{align:'right'});
        doc.setTextColor(23,61,45);doc.setFont('helvetica','bold');doc.setFontSize(15);doc.text(student.nama,14,48);doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(82,107,94);doc.text('NISN: '+student.nisn,14,55);doc.text('Periode: '+(period.nama_periode||period.period_id),14,61);doc.text(start+' s.d. '+end+'  ·  '+dayCount+' hari kalender',14,67);
        const cards=[['RATA-RATA CAPAIAN',avg+'%'],['STREAK TERAKHIR',String(x.streak)+' hari'],['SEDEKAH',money(x.sedekah)],['PUASA',String(x.puasa)+' hari']];const cardGap=4,cardW=(pageW-28-cardGap*3)/4;cards.forEach((c,i)=>{const cx=14+i*(cardW+cardGap);doc.setFillColor(235,247,239);doc.roundedRect(cx,74,cardW,20,3,3,'F');doc.setTextColor(8,123,83);doc.setFont('helvetica','bold');doc.setFontSize(6.5);doc.text(c[0],cx+3,81);doc.setTextColor(23,61,45);doc.setFontSize(11);doc.text(c[1],cx+3,89);});
        let y=105;doc.setTextColor(23,61,45);doc.setFont('helvetica','bold');doc.setFontSize(10);doc.text('CAPAIAN SETIAP HABIT',14,y);y+=7;doc.setFillColor(8,123,83);doc.roundedRect(14,y,pageW-28,8,1.5,1.5,'F');doc.setTextColor(255,255,255);doc.setFontSize(7);doc.text('NAMA HABIT',17,y+5.3);doc.text('SKOR',pageW-63,y+5.3);doc.text('PENGISIAN',pageW-43,y+5.3);doc.text('CAPAIAN',pageW-17,y+5.3,{align:'right'});y+=11;
        d.habits.forEach((h,hi)=>{if(y>pageH-44){doc.addPage();y=18;}const max=maxByHabit(h),count=Number(x.habitCounts[h.id])||0,score=Number(x.habitScores[h.id])||0,pct=max&&dayCount?Math.max(0,Math.min(100,Math.round(score/(max*dayCount)*100))):0;doc.setDrawColor(220,235,225);doc.line(14,y+3,pageW-14,y+3);doc.setTextColor(35,67,51);doc.setFont('helvetica','normal');doc.setFontSize(8);doc.text(doc.splitTextToSize(String(h.label||'Habit'),pageW-110)[0]||'-',17,y);doc.text(String(score),pageW-63,y);doc.text(String(count)+'/'+dayCount,pageW-43,y);doc.setFont('helvetica','bold');doc.setTextColor(pct>=80?8:132,pct>=80?116:77,pct>=80?72:14);doc.text(pct+'%',pageW-17,y,{align:'right'});y+=8;});
        y=Math.max(y+7,Math.min(pageH-39,y+4));doc.setFillColor(245,250,246);doc.roundedRect(14,y,pageW-28,20,3,3,'F');doc.setTextColor(65,88,74);doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.text(doc.splitTextToSize('Catatan perhitungan: rata-rata capaian menggunakan seluruh hari kalender dalam periode. Hari tanpa pengisian dihitung 0. Persentase habit dihitung dari skor yang diperoleh dibandingkan skor maksimal selama periode.',pageW-38),18,y+7);
        const sigY=pageH-20;doc.setTextColor(82,107,94);doc.setFontSize(8);doc.text('Wali Kelas',35,sigY,{align:'center'});doc.text('Orang Tua/Wali',pageW-35,sigY,{align:'center'});doc.setDrawColor(160,190,171);doc.line(17,sigY+13,53,sigY+13);doc.line(pageW-53,sigY+13,pageW-17,sigY+13);
      });
      const b=doc.output('datauristring').split(',')[1];return {status:'success',data:b,filename:target?'Rapor_BeeSmart_'+target+'.pdf':'Rapor_Seluruh_Siswa_BeeSmart.pdf',mimeType:'application/pdf'};
    }
    if (method === 'generateSchoolWideReportPDF' || method === 'generateSchoolWideReportExcel') {
      await requireAdmin('mencetak laporan seluruh sekolah');const period=await activePeriodRows();const d=await getReportData(period,null);if(!d.students.length)throw fail('Belum ada profil siswa yang dapat dimasukkan ke laporan sekolah.');const todayWib=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'});const start=String(period.tanggal_mulai||todayWib).slice(0,10);const end=String(period.tanggal_selesai&&period.tanggal_selesai<todayWib?period.tanggal_selesai:todayWib).slice(0,10);const days=Math.max(1,Math.floor((new Date(end+'T12:00:00+07:00')-new Date(start+'T12:00:00+07:00'))/86400000)+1);const maxFor=h=>Math.max(0,...(Array.isArray(h.skor_jawaban)?h.skor_jawaban.map(Number):[]));const maxDaily=d.habits.reduce((a,h)=>a+maxFor(h),0);
      const rows=d.students.map((s,i)=>{const x=d.byNisn.get(s._reportKey||s.nisn);const raw=d.habits.reduce((a,h)=>a+(Number(x.habitScores[h.id])||0),0);const avg=maxDaily?Math.round(raw/(maxDaily*days)*100):0;return {no:i+1,nama:s.nama,nisn:s.nisn,rata:avg,streak:x.streak,sedekah:x.sedekah,puasa:x.puasa,hadir:x.presensi.Hadir,sakit:x.presensi.Sakit,izin:x.presensi.Izin,alpha:x.presensi.Alpha,habits:d.habits.map(h=>{const max=maxFor(h);return max?Math.round((Number(x.habitScores[h.id])||0)/(max*days)*100):0;})};});
      const headers=['No','Nama Siswa','NISN','Rata-rata Capaian (%)','Streak (hari)','Sedekah (Rp)','Puasa (hari)','Hadir','Sakit','Izin','Alpha',...d.habits.map(h=>h.label+' (%)')];
      if(method==='generateSchoolWideReportExcel'){const habitRows=[['Nama Siswa','NISN','Habit','Skor','Jumlah Pengisian','Capaian Periode (%)']];d.students.forEach(s=>{const x=d.byNisn.get(s._reportKey||s.nisn);d.habits.forEach(h=>{const max=maxFor(h);habitRows.push([s.nama,s.nisn,h.label,Number(x.habitScores[h.id])||0,Number(x.habitCounts[h.id])||0,max?Math.round((Number(x.habitScores[h.id])||0)/(max*days)*100):0]);});});return xlsxBase64({'INFO LAPORAN':[['BeeSmart - Laporan Capaian Sekolah'],['Sekolah','SMP Birrul Walidain Muhammadiyah Sragen'],['Periode',period.nama_periode||period.period_id],['Tanggal',start+' s.d. '+end],['Hari kalender',days],['Jumlah siswa',d.students.length],['Catatan','Siswa tanpa pengisian tetap disertakan dan dihitung 0.']],'RINGKASAN SISWA':[headers,...rows.map(r=>[r.no,r.nama,r.nisn,r.rata,r.streak,r.sedekah,r.puasa,r.hadir,r.sakit,r.izin,r.alpha,...r.habits])],'CAPAIAN PER HABIT':habitRows},'BeeSmart_Rekap_Sekolah_'+String(period.period_id).replace(/[^A-Za-z0-9_-]/g,'_')+'.xlsx');}
      const pdfHeaders=['No','Nama Siswa','NISN','Rata-rata','Streak','Sedekah','Puasa','Hadir','Sakit','Izin','Alpha'];const JsPDF=await loadJsPdf();const doc=new JsPDF({orientation:'landscape',unit:'mm',format:'a4'});const pageW=doc.internal.pageSize.getWidth(),pageH=doc.internal.pageSize.getHeight();let y=16;doc.setFillColor(7,74,49);doc.rect(0,0,pageW,28,'F');doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(15);doc.text('LAPORAN CAPAIAN HABIT SELURUH SEKOLAH',pageW/2,12,{align:'center'});doc.setFont('helvetica','normal');doc.setFontSize(9);doc.text('SMP Birrul Walidain Muhammadiyah Sragen | '+(period.nama_periode||period.period_id),pageW/2,20,{align:'center'});y=36;const cols=pdfHeaders.length,margin=9,usable=pageW-2*margin,width=usable/cols,rowH=8;const draw=(cells,head)=>{if(y+rowH>pageH-10){doc.addPage();y=14;}let x=margin;cells.forEach((v,i)=>{if(head){doc.setFillColor(8,123,83);doc.setTextColor(255,255,255);doc.rect(x,y,width,rowH,'F');}else{doc.setDrawColor(218,232,222);doc.setTextColor(35,61,46);doc.rect(x,y,width,rowH);}doc.setFont('helvetica',head?'bold':'normal');doc.setFontSize(cols>14?5.2:(cols>10?6:7));const lines=doc.splitTextToSize(String(v??''),Math.max(4,width-1.5));doc.text(lines[0]||'',x+.8,y+5.2);x+=width;});y+=rowH;};draw(pdfHeaders,true);rows.forEach(r=>draw([r.no,r.nama,r.nisn,r.rata+'%',r.streak,r.sedekah,r.puasa,r.hadir,r.sakit,r.izin,r.alpha],false));const b=doc.output('datauristring').split(',')[1];return {status:'success',data:b,filename:'BeeSmart_Rekap_Capaian_Sekolah.pdf',mimeType:'application/pdf'};
    }

    if (method === 'getAdminStudentDirectory') {
      await requireAdmin('melihat direktori siswa');
      const s=db.schema('beesmart');
      const [pr,pc,cl]=await Promise.all([
        s.from('profiles').select('id,nama,nisn,username,gender,role,status_siswa,angkatan,tanggal_keluar').eq('role','Siswa').order('nama'),
        s.from('profile_classes').select('profile_id,class_id,is_active,created_at'),
        s.from('classes').select('id,code,name,is_active').order('code')
      ]);
      if(pr.error) throw pr.error; if(pc.error) throw pc.error; if(cl.error) throw cl.error;
      return (pr.data||[]).map(p=>{
        const memberships=(pc.data||[]).filter(m=>m.profile_id===p.id);
        const active=memberships.filter(m=>m.is_active);
        // Siswa nonaktif tetap dikelompokkan pada kelas terakhirnya agar tidak
        // tampak sebagai siswa tanpa kelas; keanggotaan historis tidak diubah.
        const directoryMemberships=active.length?active:memberships.slice().sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||''))).slice(0,1);
        const names=directoryMemberships.map(m=>{const c=(cl.data||[]).find(x=>x.id===m.class_id);return c?(c.name||c.code):null;}).filter(Boolean);
        return {...p,kelas:names.join(', ')||'Belum ditempatkan',class_ids:active.map(m=>m.class_id),directory_class_ids:directoryMemberships.map(m=>m.class_id)};
      });
    }
    if (method === 'getAdminClassOptions') {
      await requireAdmin('melihat daftar kelas');
      const q=await db.schema('beesmart').from('classes').select('id,code,name,is_active').eq('is_active',true).order('code');
      if(q.error) throw q.error; return q.data||[];
    }
    if (method === 'adminImporSiswaMassal') {
      await requireAdmin('mengimpor data siswa');
      const rows=Array.isArray(args[0])?args[0]:[];
      if(!rows.length) throw fail('Tidak ada data siswa untuk diimpor.');
      if(rows.length>500) throw fail('Maksimal 500 siswa per sekali impor.');
      const q=await db.schema('public').rpc('admin_impor_siswa_massal_v2',{p_rows:rows});
      if(q.error) throw q.error; return q.data;
    }
    if (method === 'adminTambahSiswa' || method === 'adminEditSiswa' ||
        method === 'adminPindahKelasSiswa' || method === 'adminNonaktifkanSiswa' ||
        method === 'adminAktifkanKembaliSiswa') {
      await requireAdmin('mengelola data siswa');
      const x=args[0]||{};
      const map={
        adminTambahSiswa:['admin_tambah_siswa_v2',{p_nama:x.nama,p_nisn:x.nisn,p_username:x.username,p_angkatan:x.angkatan||null,p_class_id:x.class_id,p_gender:x.gender}],
        adminEditSiswa:['admin_edit_siswa_v2',{p_profile_id:x.profile_id,p_nama:x.nama,p_nisn:x.nisn,p_username:x.username,p_angkatan:x.angkatan||null,p_gender:x.gender}],
        adminPindahKelasSiswa:['admin_pindah_kelas_siswa',{p_profile_id:x.profile_id,p_class_id_baru:x.class_id}],
        adminNonaktifkanSiswa:['admin_nonaktifkan_siswa',{p_profile_id:x}],
        adminAktifkanKembaliSiswa:['admin_aktifkan_kembali_siswa',{p_profile_id:x.profile_id,p_class_id:x.class_id}]
      };
      const [fn,params]=map[method];
      const q=await db.schema('public').rpc(fn,params);
      if(q.error) throw q.error; return q.data;
    }
    throw fail('Endpoint '+method+' belum dimigrasikan ke Supabase.');
  }
  function runner(state){return new Proxy(function(){},{get:function(_,prop){
    if(prop==='withSuccessHandler')return fn=>runner({...state,success:fn});
    if(prop==='withFailureHandler')return fn=>runner({...state,failure:fn});
    if(prop==='withUserObject')return obj=>runner({...state,userObject:obj});
    if(prop==='then')return undefined; if(typeof prop!=='string')return undefined;
    return function(){const args=[].slice.call(arguments);Promise.resolve().then(()=>callBackend(prop,args)).then(v=>{if(typeof state.success==='function')state.success(v,state.userObject);},e=>{if(typeof state.failure==='function')state.failure(e,state.userObject);else console.error('[BeeSmart adapter]',e);});};
  }});}
  w.google=w.google||{};w.google.script=w.google.script||{};w.google.script.run=runner({success:null,failure:null,userObject:null});
  // Public API used by the migrated UI passes one payload value (object, scalar, or array).
  // callBackend and google.script.run use an argument-list array. Wrap the payload exactly
  // once so args[0] is always the payload; this also preserves bulk-import arrays as args[0].
  function call(method, payload) {
    const callArgs = arguments.length > 1 ? [payload] : [];
    return callBackend(method, callArgs);
  }
  w.BeeSmartGasCompat=Object.freeze({migrated:Array.from(migrated),call});
})(window);
