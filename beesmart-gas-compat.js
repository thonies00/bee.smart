/* BeeSmart Tahap 26/27 compatibility adapter. Original UI call signatures stay intact. */
(function (w) {
  'use strict';
  const migrated = new Set(['getAppSettings','getHabitConfig','getMonitoringPeriods','getStreakMascotAssets','saveSiswaHabitLog','getSiswaDashboardData','getGuruDashboardData','getPublicDashboardFull','saveBatchSedekah','saveThemeSettings','saveLogoUrl','uploadAppLogo','saveSiswaJournal','saveParentJournalResponse','saveTeacherNote','saveBatchPresensi','saveBatchPuasa','updatePuasaStatus','saveParentValidation','clearStreakNotif']);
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
    const roleIs = (p, part) => String(p && p.role || '').toLowerCase().includes(part);
    const validDate = x => /^\d{4}-\d{2}-\d{2}$/.test(String(x||'').slice(0,10));
    const inPeriod = (d,p) => validDate(d) && String(d).slice(0,10)>=p.tanggal_mulai && (!p.tanggal_selesai || String(d).slice(0,10)<=p.tanggal_selesai);
    if (method === 'getSiswaDashboardData') {
      if (!w.BeeSmartStudentRead) throw fail('Modul dashboard siswa belum dimuat.');
      return await w.BeeSmartStudentRead.getDashboard();
    }
    if (method === 'getGuruDashboardData') {
      if (!w.BeeSmartTeacherRead) throw fail('Modul dashboard wali kelas belum dimuat.');
      return await w.BeeSmartTeacherRead.getDashboard(args[0], args[1]);
    }
    if (method === 'getPublicDashboardFull') {
      if (!w.BeeSmartPublicRead) throw fail('Modul dashboard publik belum dimuat.');
      return await w.BeeSmartPublicRead.getDashboard();
    }
    if (method === 'saveBatchSedekah') {
      const auth = await w.BeeSmartDB.getCurrentSession();
      if (!auth || !auth.profile || !String(auth.profile.role || '').toLowerCase().includes('wali')) throw fail('Hanya wali kelas yang dapat mencatat nominal sedekah.');
      const batch = args[0];
      if (!Array.isArray(batch) || !batch.length) return {status:'error', message:'Tidak ada data sedekah untuk disimpan.'};
      const periods = await db.from('monitoring_periods').select('period_id,tanggal_mulai,tanggal_selesai,status').eq('status','AKTIF').order('tanggal_mulai',{ascending:false}).limit(1);
      if (periods.error) throw periods.error;
      const period = (periods.data || [])[0];
      if (!period) return {status:'error',message:'Tidak ada periode pemantauan aktif.'};
      const clean = batch.map(x => ({nisn:String(x.nisn||'').trim(),nama:String(x.nama||'').trim(),tanggal:String(x.tanggal||'').slice(0,10),nominal:Number(x.nominal),catatan:String(x.catatan||'-')}));
      if (clean.some(x => !x.nisn || !/^\d{4}-\d{2}-\d{2}$/.test(x.tanggal) || !Number.isFinite(x.nominal) || x.nominal <= 0)) return {status:'error',message:'Data sedekah tidak valid. Periksa tanggal dan nominal.'};
      if (clean.some(x => x.tanggal < period.tanggal_mulai || (period.tanggal_selesai && x.tanggal > period.tanggal_selesai))) return {status:'error',message:'Ada tanggal sedekah di luar periode pemantauan aktif.'};
      const client=db;
      for (const item of clean) {
        const monthStart=item.tanggal.slice(0,7)+'-01';
        const ym=item.tanggal.slice(0,7).split('-').map(Number);
        const monthEnd=item.tanggal.slice(0,7)+'-'+String(new Date(ym[0],ym[1],0).getDate()).padStart(2,'0');
        const found=await client.from('sedekah_logs').select('id,tanggal').eq('period_id',period.period_id).eq('nisn',item.nisn).gte('tanggal',monthStart).lte('tanggal',monthEnd).limit(1);
        if(found.error) throw found.error;
        const payload={period_id:period.period_id,nisn:item.nisn,nama:item.nama,tanggal:item.tanggal,nominal:item.nominal,catatan:item.catatan,updated_at:new Date().toISOString()};
        if(found.data && found.data.length){ const up=await client.from('sedekah_logs').update(payload).eq('id',found.data[0].id); if(up.error)throw up.error; }
        else { payload.created_at=new Date().toISOString(); const ins=await client.from('sedekah_logs').insert(payload); if(ins.error)throw ins.error; }
      }
      return {status:'success',message:'Data sedekah bulanan berhasil disimpan.',count:clean.length};
    }
    if (method === 'saveThemeSettings') {
      const auth = await w.BeeSmartDB.getCurrentSession();
      const role = String(auth && auth.profile && auth.profile.role || '').toLowerCase();
      if (!role.includes('wali') && !role.includes('admin') && !role.includes('guru')) throw fail('Hanya wali kelas yang dapat mengubah tema aplikasi.');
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
      const auth = await w.BeeSmartDB.getCurrentSession();
      const role = String(auth && auth.profile && auth.profile.role || '').toLowerCase();
      if (!role.includes('wali') && !role.includes('admin') && !role.includes('guru')) throw fail('Hanya wali kelas yang dapat mengubah logo aplikasi.');
      const url = String(args[0] || '').trim();
      if (url && !/^https:\/\//i.test(url) && !/^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,/i.test(url)) return {status:'error',message:'Logo harus berupa URL HTTPS atau gambar yang diunggah.'};
      const saved = await db.from('app_settings').upsert({setting_key:'LOGO_URL',setting_value:url},{onConflict:'setting_key'});
      if (saved.error) throw saved.error;
      return {status:'success',message:url?'Link logo berhasil disimpan.':'Logo bawaan BeeSmart berhasil diaktifkan kembali.',url:url};
    }
    if (method === 'uploadAppLogo') {
      const auth = await w.BeeSmartDB.getCurrentSession();
      const role = String(auth && auth.profile && auth.profile.role || '').toLowerCase();
      if (!role.includes('wali') && !role.includes('admin') && !role.includes('guru')) throw fail('Hanya wali kelas yang dapat mengunggah logo aplikasi.');
      const dataUrl = String(args[0] || '');
      const mime = String(args[2] || '').toLowerCase();
      if (!/^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,/i.test(dataUrl)) return {status:'error',message:'Format gambar tidak didukung.'};
      if (!['image/png','image/jpeg','image/webp','image/gif','image/svg+xml'].includes(mime)) return {status:'error',message:'Format gambar tidak didukung.'};
      if (dataUrl.length > 2800000) return {status:'error',message:'Ukuran logo terlalu besar. Maksimal 2 MB.'};
      const saved = await db.from('app_settings').upsert({setting_key:'LOGO_URL',setting_value:dataUrl},{onConflict:'setting_key'});
      if (saved.error) throw saved.error;
      return {status:'success',message:'Logo berhasil diunggah dan diterapkan.',url:dataUrl};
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
    if (method === 'getHabitConfig') {
      const {data,error}=await db.from('habit_config').select('*'); if(error) throw error;
      return (data||[]).filter(r=>val(r,['is_active','aktif','active'],true)!==false && String(val(r,['is_active','aktif','active'],'true')).toLowerCase()!=='false').map(r=>{
        const id=String(val(r,['habit_id','id','kode'],'')).trim();
        const rawOpts=val(r,['pilihan_jawaban','options','opsi','pilihan','answer_options'],[]);
        const rawScores=val(r,['skor_jawaban','scores','skor_opsi','nilai'],[]);
        let opts=[];
        if(Array.isArray(rawOpts)) opts=rawOpts.map((x,i)=>typeof x==='object'?{label:String(val(x,['label','jawaban','name'],'')),score:Number(val(x,['score','skor','nilai'],0))}:{label:String(x),score:Number(rawScores[i]||0)});
        else if(typeof rawOpts==='string') { const labels=rawOpts.split(/[|;]/).map(x=>x.trim()).filter(Boolean); const scores=Array.isArray(rawScores)?rawScores:String(rawScores||'').split(/[|,;]/); opts=labels.map((x,i)=>({label:String(x),score:Number(scores[i]||0)})); }
        return {id,label:String(val(r,['label','nama_habit','habit_name','name'],id)),options:opts,maxScore:opts.reduce((m,x)=>Math.max(m,x.score),0),has_reason:['true','1','ya'].includes(String(val(r,['has_reason','perlu_alasan','alasan'],'false')).toLowerCase()),trigger_condition:String(val(r,['trigger_condition','kondisi pemicu'],'')||'')};
      }).filter(x=>x.id);
    }
    if (method === 'getMonitoringPeriods') {
      const {data,error}=await db.from('monitoring_periods').select('*').order('tanggal_mulai',{ascending:false}); if(error) throw error;
      const rows=data||[]; const active=rows.find(r=>String(val(r,['status'],'')).toLowerCase()==='aktif' || val(r,['is_active'],false)===true);
      const fmt=r=>({id:val(r,['id','period_id']),name:val(r,['nama_periode','name','nama'],'Periode'),start:val(r,['tanggal_mulai','start_date']),end:val(r,['tanggal_selesai','end_date']),status:val(r,['status'],active&&r===active?'AKTIF':'SELESAI')});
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
      const saved=old?await db.from('journals').update(payload).eq('id',old.id):await db.from('journals').insert(payload);
      if(saved.error) throw saved.error;
      return {status:'success',message:old?'Perubahan berhasil disimpan tanpa menghapus bagian lainnya.':'Jurnal berhasil disimpan.',tanggal:d,updated:keys.filter(k=>Object.prototype.hasOwnProperty.call(x,k)||(k==='parentHelp'&&Object.prototype.hasOwnProperty.call(x,'parent_help')))};
    }
    if (method === 'saveParentJournalResponse') {
      const a=await current(),p=a.profile,x=args[0]||{};
      if(!roleIs(p,'orang tua') && !roleIs(p,'ortu')) throw fail('Fitur ini hanya untuk akun orang tua.');
      const nisn=String(x.nisn||'').trim(),d=String(x.tanggal||'').slice(0,10),response=String(x.response||'').trim();
      if(!nisn||nisn!==String(p.nisn||'').trim()) throw fail('Orang tua hanya dapat menanggapi jurnal anak yang terhubung ke akunnya.');
      if(!validDate(d)||!response) return {status:'error',message:'Identitas, tanggal, atau tanggapan jurnal tidak valid.'};
      if(response.length>1200) return {status:'error',message:'Tanggapan maksimal 1.200 karakter.'};
      const period=await activePeriod(); if(!inPeriod(d,period)) return {status:'error',message:'Tanggal berada di luar periode pemantauan aktif.'};
      const q=await db.from('journals').select('id').eq('period_id',period.period_id).eq('nisn',nisn).eq('tanggal',d).order('timestamp',{ascending:false}).limit(1);
      if(q.error) throw q.error; if(!(q.data||[]).length) return {status:'error',message:'Jurnal anak pada tanggal tersebut tidak ditemukan.'};
      const u=await db.from('journals').update({parent_response:response,parent_response_timestamp:new Date().toISOString()}).eq('id',q.data[0].id); if(u.error)throw u.error;
      return {status:'success',message:'Tanggapan berhasil dikirim kepada anak.',tanggal:d,response};
    }
    if (method === 'saveTeacherNote') {
      const a=await current(),p=a.profile,x=args[0]||{}; if(!roleIs(p,'wali')) throw fail('Hanya wali kelas yang dapat mengirim catatan.');
      const nisn=String(x.nisn||'').trim(),period=await activePeriod(),d=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'});
      if(!nisn||!inPeriod(d,period)) return {status:'error',message:'Identitas siswa atau periode pemantauan tidak valid.'};
      const r=await db.from('teacher_notes').insert({period_id:period.period_id,nisn,nama_siswa:String(x.namaSiswa||'').trim(),tanggal:d,kategori:String(x.kategori||'').trim(),catatan:String(x.catatan||'').trim(),created_by:p.id});
      if(r.error)throw r.error; return {status:'success',message:'Pesan terkirim ke Orang Tua.'};
    }
    if (method === 'saveBatchPresensi') {
      const a=await current(); if(!roleIs(a.profile,'wali')) throw fail('Hanya wali kelas yang dapat mencatat presensi.');
      const batch=args[0],period=await activePeriod(); if(!Array.isArray(batch)||!batch.length)return {status:'error',message:'Tidak ada data presensi untuk disimpan.'};
      const latest=new Map(); for(const x of batch){if(!x||!x.nisn||!x.status||!inPeriod(x.tanggal,period))return {status:'error',message:'Data presensi tidak lengkap atau tanggal di luar periode aktif.'};const d=String(x.tanggal).slice(0,10);latest.set(d+'|'+String(x.nisn).trim(),{period_id:period.period_id,nisn:String(x.nisn).trim(),nama:String(x.nama||'').trim(),tanggal:d,status:String(x.status).trim(),keterangan:String(x.keterangan||'-').trim(),updated_at:new Date().toISOString()});}
      let updated=0,inserted=0; for(const item of latest.values()){const q=await db.from('presensi_logs').select('id').eq('period_id',period.period_id).eq('nisn',item.nisn).eq('tanggal',item.tanggal).limit(1);if(q.error)throw q.error;if((q.data||[]).length){const u=await db.from('presensi_logs').update(item).eq('id',q.data[0].id);if(u.error)throw u.error;updated++;}else{const r=await db.from('presensi_logs').insert(item);if(r.error)throw r.error;inserted++;}}
      return {status:'success',message:'Presensi tersimpan otomatis.',updated,inserted};
    }
    if (method === 'saveBatchPuasa') {
      const a=await current(); if(!roleIs(a.profile,'wali')) throw fail('Hanya wali kelas yang dapat mencatat puasa.');
      const x=args[0]||{},period=await activePeriod(),d=String(x.tanggal||'').slice(0,10),jenis=String(x.jenis||'').trim();
      if(!inPeriod(d,period)||!jenis||!Array.isArray(x.data))return {status:'error',message:'Data atau tanggal puasa tidak valid.'};
      let updated=0,inserted=0; for(const item of x.data){if(!item||!item.nisn||!item.status)continue;const payload={period_id:period.period_id,nisn:String(item.nisn).trim(),nama:String(item.nama||'').trim(),tanggal:d,jenis_puasa:jenis,status:String(item.status).trim(),updated_at:new Date().toISOString()};const q=await db.from('puasa_logs').select('id').eq('period_id',period.period_id).eq('nisn',payload.nisn).eq('tanggal',d).eq('jenis_puasa',jenis).limit(1);if(q.error)throw q.error;if((q.data||[]).length){const u=await db.from('puasa_logs').update(payload).eq('id',q.data[0].id);if(u.error)throw u.error;updated++;}else{const r=await db.from('puasa_logs').insert(payload);if(r.error)throw r.error;inserted++;}}
      return {status:'success',message:'Catatan puasa berhasil disimpan.',updated,inserted};
    }
    if (method === 'updatePuasaStatus') {
      const a=await current(); if(!roleIs(a.profile,'wali'))throw fail('Hanya wali kelas yang dapat memperbarui tanggungan puasa.');
      const x=args[0]||{},period=await activePeriod(),d=String(x.tanggal||'').slice(0,10),nisn=String(x.nisn||'').trim();if(!nisn||!inPeriod(d,period))return {status:'error',message:'Identitas siswa atau tanggal puasa tidak valid.'};
      const u=await db.from('puasa_logs').update({status:'Sudah Diganti',updated_at:new Date().toISOString()}).eq('period_id',period.period_id).eq('nisn',nisn).eq('tanggal',d);if(u.error)throw u.error;return {status:'success',message:'Tanggungan berhasil diperbarui.'};
    }
    if (method === 'saveParentValidation') {
      const a=await current(),p=a.profile,x=args[0]||{};if(!roleIs(p,'orang tua')&&!roleIs(p,'ortu'))throw fail('Validasi ini hanya dapat dikirim oleh akun orang tua.');
      const nisn=String(x.nisn||'').trim(),d=String(x.tanggal||'').slice(0,10),status=String(x.status||'Sesuai').trim();if(!nisn||nisn!==String(p.nisn||'').trim()||!validDate(d))return {status:'error',message:'Identitas siswa atau tanggal validasi tidak valid.'};
      if(!['Sesuai','Tidak Sesuai','Perlu Bimbingan'].includes(status))return {status:'error',message:'Pilihan status validasi tidak dikenali.'};const period=await activePeriod();if(!inPeriod(d,period))return {status:'error',message:'Tanggal validasi berada di luar periode pemantauan aktif.'};
      const q=await db.from('parent_validations').select('id').eq('period_id',period.period_id).eq('nisn',nisn).eq('tanggal',d).order('created_at',{ascending:false}).limit(1);if(q.error)throw q.error;
      const payload={period_id:period.period_id,nisn,nama:String(x.nama||p.namaSiswa||p.nama||'').trim(),tanggal:d,status,catatan:String(x.catatan||'').trim(),keterangan_wali:String(x.keteranganWali||x.keterangan_wali||'').trim(),validated_by:p.authUserId,updated_at:new Date().toISOString()};
      const r=(q.data||[]).length?await db.from('parent_validations').update(payload).eq('id',q.data[0].id):await db.from('parent_validations').insert(payload);if(r.error)throw r.error;return {status:'success',message:'Validasi tersimpan dan berhasil diverifikasi.',tanggal:d,validationStatus:status};
    }
    if (method === 'clearStreakNotif') {
      const a=await current(),p=a.profile,nisn=String(args[0]||'').trim();if(!nisn||(!roleIs(p,'siswa')&& !roleIs(p,'wali'))||(roleIs(p,'siswa')&&nisn!==String(p.nisn||'').trim()))throw fail('Tidak memiliki akses untuk mengubah notifikasi streak ini.');
      const r=await db.schema('public').rpc('beesmart_clear_streak_notif',{p_nisn:nisn});if(r.error)throw r.error;return {status:'success'};
    }
    if (method === 'saveSiswaHabitLog') {
      const p=profile(); if(!p||!p.nisn||String(p.role||'').toLowerCase().indexOf('siswa')<0)throw fail('Sesi siswa tidak valid. Silakan login kembali.');
      if(!w.BeeSmartAPI||typeof w.BeeSmartAPI.saveDailyHabits!=='function')throw fail('API penyimpanan habit belum siap.');
      const x=args[0]||{}; const result=await w.BeeSmartAPI.saveDailyHabits({tanggal:x.tanggal,habits:x.habits,reasons:x.reasons||{}});
      if(!result||(result.status!=='success'&&result.success!==true))return {status:'error',message:result&&result.message||'Habit belum berhasil disimpan.'};
      return {status:'success',message:result.message||'Habit berhasil disimpan.',streak:Number(result.streak)||0,notifLevel:result.notifLevel||'',isDimmed:!!result.isDimmed,level:Number(result.level)||0,period_id:result.period_id||null};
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
  w.BeeSmartGasCompat=Object.freeze({migrated:Array.from(migrated),call:callBackend});
})(window);
