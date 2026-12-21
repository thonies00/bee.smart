/* BeeSmart Tahap 37 — normalisasi hasil RPC publik + data grafik agregat.
 * RPC lama dapat mengembalikan JSON langsung, JSON string, atau wrapper kolom
 * hasil_dashboard_publik (objek/array). Semua bentuk dinormalisasi di sini.
 */
(function(w){
 'use strict';
 function unwrap(value){
  let v=value;
  for(let i=0;i<4;i++){
   if(typeof v==='string'){
    try{v=JSON.parse(v);continue;}catch(_){return null;}
   }
   if(Array.isArray(v)){
    if(v.length!==1)return v;
    v=v[0];continue;
   }
   if(v&&typeof v==='object'){
    const keys=['hasil_dashboard_publik','beesmart_public_dashboard','result','data'];
    const key=keys.find(k=>Object.prototype.hasOwnProperty.call(v,k));
    if(key){v=v[key];continue;}
   }
   break;
  }
  return v&&typeof v==='object'?v:null;
 }
 async function getDashboard(){
  if(!w.BeeSmartDB) throw new Error('Client BeeSmart belum siap.');
  const client=w.BeeSmartDB.getClient();
  const [main,charts,missedRpc]=await Promise.all([
   client.schema('public').rpc('beesmart_public_dashboard'),
   client.schema('public').rpc('beesmart_public_dashboard_charts'),
   client.schema('public').rpc('beesmart_public_missed_days')
  ]);
  if(main.error) throw new Error('Dashboard publik belum tersedia: '+main.error.message);
  const normalized=unwrap(main.data);
  if(!normalized||normalized.status!=='success') throw new Error('Respons dashboard publik tidak valid. Periksa bentuk hasil RPC beesmart_public_dashboard.');
  const total=Math.max(0,Number(normalized.totalSiswa)||0);
  const completed=Math.max(0,Math.min(total,Number(normalized.sudahMengisi)||0));
  const chartData=!charts.error?unwrap(charts.data):null;
  const habitsFromMain=Array.isArray(normalized.habitsConfig)?normalized.habitsConfig:[];
  const habitsFromCharts=chartData&&Array.isArray(chartData.habitsConfig)?chartData.habitsConfig:[];
  const habitsFromTrends=chartData&&Array.isArray(chartData.habitTrends)?chartData.habitTrends.map(h=>({id:h.id,label:h.label})).filter(h=>h.id!=null&&h.label):[];
  const habits=habitsFromMain.length?habitsFromMain:(habitsFromCharts.length?habitsFromCharts:habitsFromTrends);
  const score=Array.isArray(normalized.fullScoreList)?normalized.fullScoreList:[];
  const streak=Array.isArray(normalized.fullStreakList)?normalized.fullStreakList:[];
  const baseMissing=Array.isArray(normalized.belumMengisiList)?normalized.belumMengisiList:[];
  let missedRows=[];
  if(!missedRpc.error){
   const rawMissed=typeof missedRpc.data==='string'?unwrap(missedRpc.data):missedRpc.data;
   missedRows=Array.isArray(rawMissed)?rawMissed:(rawMissed&&Array.isArray(rawMissed.rows)?rawMissed.rows:[]);
  }
  const missingMap=new Map();
  baseMissing.forEach(row=>{
   const key=String(row.nisn||row.nama||'').trim().toLowerCase();
   if(key) missingMap.set(key,{...row,missedDaysOverall:row.missedDaysOverall==null?null:Math.max(0,Number(row.missedDaysOverall)||0)});
  });
  missedRows.forEach(row=>{
   const key=String(row.nisn||row.nama||'').trim().toLowerCase();
   if(key) missingMap.set(key,{...(missingMap.get(key)||{}),...row,missedDaysOverall:row.missedDaysOverall==null?null:Math.max(0,Number(row.missedDaysOverall)||0)});
  });
  const missing=missedRpc.error?baseMissing:[...missingMap.values()].filter(row=>Number(row.missedDaysOverall)>0)
   .sort((a,b)=>Number(b.missedDaysOverall)-Number(a.missedDaysOverall)||String(a.nama||'').localeCompare(String(b.nama||''),'id'));
  const tables=normalized.tables&&typeof normalized.tables==='object'?normalized.tables:{};
  const chartAverages=chartData&&chartData.classAverages&&typeof chartData.classAverages==='object'?chartData.classAverages:{};
  const tableAverages=tables.classAverages&&typeof tables.classAverages==='object'?tables.classAverages:{};
  // Jangan biarkan objek chart yang ada tetapi berisi array kosong menimpa tabel
  // yang sudah disediakan RPC dashboard utama.
  const chooseRows=(a,b)=>Array.isArray(a)&&a.length?a:(Array.isArray(b)?b:[]);
  const mergedClassAverages={
   harian:chooseRows(chartAverages.harian,tableAverages.harian),
   mingguan:chooseRows(chartAverages.mingguan,tableAverages.mingguan),
   bulanan:chooseRows(chartAverages.bulanan,tableAverages.bulanan)
  };
  const safeTables={
   classAverages:mergedClassAverages,
   habitAverages:chooseRows(chartData&&chartData.habitAverages,tables.habitAverages)
  };
  const safeChartData=chartData?{...chartData,classAverages:mergedClassAverages}:null;
  const warnings=Array.isArray(normalized.readWarnings)?normalized.readWarnings.slice():[];
  if(charts.error||!chartData||chartData.status!=='success'){warnings.push('Grafik agregat belum tersedia: '+(charts.error&&charts.error.message?charts.error.message:'RPC grafik belum mengembalikan data.'));}
  if(missedRpc.error){warnings.push('Jumlah hari belum lengkap belum tersedia: '+missedRpc.error.message);}
  return {...normalized,totalSiswa:total,sudahMengisi:completed,belumMengisi:Math.max(0,total-completed),habitsConfig:habits,fullScoreList:score,fullStreakList:streak,belumMengisiList:missing,totalSedekah:Math.max(0,Number(normalized.totalSedekah)||0),tables:safeTables,chartData:safeChartData,partial:!!normalized.partial||!chartData||chartData.status!=='success',readWarnings:warnings};
 }
 w.BeeSmartPublicRead=Object.freeze({getDashboard,unwrap});
})(window);
