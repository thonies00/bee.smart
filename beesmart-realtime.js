/* BeeSmart Realtime Core — authenticated Postgres Changes for schema beesmart.
 * INSERT/UPDATE only: Supabase cannot apply row-level SELECT policy to DELETE payloads.
 * UI consumers refresh the relevant view; database rows remain the source of truth.
 */
(function(w){
  'use strict';
  const TABLES = Object.freeze([
    'profiles','classes','profile_classes','teacher_class_assignments',
    'monitoring_periods','habit_config','habit_entries','streak_status',
    'streak_badges','sedekah_logs','journals','presensi_logs','puasa_logs',
    'parent_validations','teacher_notes'
  ]);
  let channel=null,sessionKey='',starting=null;
  function emit(detail){
    try{w.dispatchEvent(new CustomEvent('beesmart:data-changed',{detail}));}
    catch(e){console.warn('[BeeSmart Realtime] Event UI gagal dipancarkan:',e);}
  }
  async function stop(){
    const current=channel;
    channel=null;sessionKey='';starting=null;
    if(current){
      try{
        const client=w.BeeSmartDB&&w.BeeSmartDB.getClient();
        if(client&&typeof client.removeChannel==='function') await client.removeChannel(current);
      }catch(e){console.warn('[BeeSmart Realtime] Pelepasan channel gagal:',e);}
    }
    return true;
  }
  async function start(){
    if(starting)return starting;
    starting=(async()=>{
      if(!w.BeeSmartDB)throw new Error('Client BeeSmart belum siap.');
      const auth=await w.BeeSmartDB.getCurrentSession();
      if(!auth||!auth.profile){await stop();return {status:'NO_SESSION'};}
      const key=String(auth.session&&auth.session.user&&auth.session.user.id||auth.profile.authUserId||auth.profile.id||'');
      if(!key)throw new Error('Identitas sesi tidak tersedia untuk Realtime.');
      if(channel&&sessionKey===key)return {status:'ALREADY_SUBSCRIBED'};
      if(channel)await stop();
      const client=w.BeeSmartDB.getClient();
      if(!client||typeof client.channel!=='function')throw new Error('Realtime Supabase belum tersedia pada client.');
      const next=client.channel('beesmart-live-'+key.replace(/[^a-zA-Z0-9_-]/g,'_'));
      TABLES.forEach(table=>{
        ['INSERT','UPDATE'].forEach(event=>{
          next.on('postgres_changes',{event,schema:'beesmart',table},payload=>{
            emit({schema:'beesmart',table,event,payload,receivedAt:Date.now()});
          });
        });
      });
      channel=next;sessionKey=key;
      next.subscribe(status=>{
        if(status==='SUBSCRIBED'){
          emit({type:'connection',status,sessionKey:key});
          console.info('[BeeSmart Realtime] Terhubung untuk tabel BeeSmart.');
        }else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'||status==='CLOSED'){
          emit({type:'connection',status,sessionKey:key});
          console.warn('[BeeSmart Realtime] Status koneksi:',status);
        }
      });
      return {status:'SUBSCRIBING'};
    })();
    try{return await starting;}finally{starting=null;}
  }
  w.BeeSmartRealtime=Object.freeze({start,stop,tables:TABLES});
})(window);
