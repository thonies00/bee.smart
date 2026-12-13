/* BeeSmart Tahap 31 — pembacaan dashboard publik melalui RPC terkontrol.
 * Browser tidak membaca tabel profil/aktivitas secara langsung sebagai anon.
 */
(function(w){
 'use strict';
 async function getDashboard(){
  if(!w.BeeSmartDB) throw new Error('Client BeeSmart belum siap.');
  const client=w.BeeSmartDB.getClient();
  const {data,error}=await client.schema('public').rpc('beesmart_public_dashboard');
  if(error) throw new Error('Dashboard publik belum tersedia: '+error.message);
  if(!data||data.status!=='success') throw new Error('Respons dashboard publik tidak valid.');
  return data;
 }
 w.BeeSmartPublicRead=Object.freeze({getDashboard});
})(window);
