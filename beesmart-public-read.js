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
  const [main,charts]=await Promise.all([
   client.schema('public').rpc('beesmart_public_dashboard'),
   client.schema('public').rpc('beesmart_public_dashboard_charts')
  ]);
  if(main.error) throw new Error('Dashboard publik belum tersedia: '+main.error.message);
  const normalized=unwrap(main.data);
  if(!normalized||normalized.status!=='success') throw new Error('Respons dashboard publik tidak valid. Periksa bentuk hasil RPC beesmart_public_dashboard.');
  const total=Math.max(0,Number(normalized.totalSiswa)||0);
  const completed=Math.max(0,Math.min(total,Number(normalized.sudahMengisi)||0));
  const habits=Array.isArray(normalized.habitsConfig)?normalized.habitsConfig:[];
  const score=Array.isArray(normalized.fullScoreList)?normalized.fullScoreList:[];
  const streak=Array.isArray(normalized.fullStreakList)?normalized.fullStreakList:[];
  const missing=Array.isArray(normalized.belumMengisiList)?normalized.belumMengisiList:[];
  const tables=normalized.tables&&typeof normalized.tables==='object'?normalized.tables:{};
  const chartData=!charts.error?unwrap(charts.data):null;
  const chartAverages=chartData&&chartData.classAverages?chartData.classAverages:null;
  const averages=chartAverages||(tables.classAverages&&typeof tables.classAverages==='object'?tables.classAverages:{});
  const safeTables={
   classAverages:{harian:Array.isArray(averages.harian)?averages.harian:[],mingguan:Array.isArray(averages.mingguan)?averages.mingguan:[],bulanan:Array.isArray(averages.bulanan)?averages.bulanan:[]},
   habitAverages:chartData&&Array.isArray(chartData.habitAverages)?chartData.habitAverages:(Array.isArray(tables.habitAverages)?tables.habitAverages:[])
  };
  const warnings=Array.isArray(normalized.readWarnings)?normalized.readWarnings.slice():[];
  if(charts.error||!chartData){warnings.push('Grafik agregat belum tersedia: '+(charts.error&&charts.error.message?charts.error.message:'RPC grafik belum mengembalikan data.'));}
  return {...normalized,totalSiswa:total,sudahMengisi:completed,belumMengisi:Math.max(0,total-completed),habitsConfig:habits,fullScoreList:score,fullStreakList:streak,belumMengisiList:missing,totalSedekah:Math.max(0,Number(normalized.totalSedekah)||0),tables:safeTables,chartData:chartData||null,partial:!!normalized.partial||!chartData,readWarnings:warnings};
 }
 w.BeeSmartPublicRead=Object.freeze({getDashboard,unwrap});
})(window);
