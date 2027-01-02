/* BeeSmart Realtime Core — authenticated Postgres Changes for schema beesmart.
 * Reads remain in the normal database reader; events only invalidate UI data,
 * then the visible page re-reads through the existing role-scoped RLS policies.
 */
(function(w,d){
  'use strict';
  const TABLES = Object.freeze([
    'profiles','classes','profile_classes','teacher_class_assignments',
    'monitoring_periods','habit_config','habit_entries','streak_status',
    'streak_badges','sedekah_logs','journals','presensi_logs','puasa_logs',
    'parent_validations','teacher_notes','puasa_monitorings','puasa_monitoring_answers'
  ]);
  const EVENTS = Object.freeze(['INSERT','UPDATE']);
  // DELETE payloads are deliberately limited to opaque UUID primary keys (default replica identity).
  // Do not add profile/class join tables here: Postgres Changes DELETE cannot apply RLS filters.
  const DELETE_TABLES = Object.freeze([
    'habit_entries','journals','parent_validations','presensi_logs','puasa_logs',
    'sedekah_logs','streak_status','teacher_notes','puasa_monitorings','puasa_monitoring_answers'
  ]);
  let channel=null, sessionKey='', channelStatus='CLOSED', starting=null;
  let generation=0, authSubscription=null, boundClient=null;

  function emit(detail){
    try{
      w.dispatchEvent(new CustomEvent('beesmart:data-changed',{
        detail:Object.assign({receivedAt:Date.now()},detail||{})
      }));
    }catch(e){console.warn('[BeeSmart Realtime] Gagal mengirim event UI:',e);}
  }
  function safeLogStatus(status,error){
    const message=error&&error.message?String(error.message).slice(0,180):'';
    if(status==='SUBSCRIBED')console.info('[BeeSmart Realtime] Terhubung.');
    else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'||status==='CLOSED')
      console.warn('[BeeSmart Realtime] Koneksi:',status,message);
  }
  async function detachCurrent(){
    const current=channel;
    channel=null;
    sessionKey='';
    channelStatus='CLOSED';
    if(current){
      try{
        const client=boundClient||(w.BeeSmartDB&&w.BeeSmartDB.getClient());
        if(client&&typeof client.removeChannel==='function')await client.removeChannel(current);
      }catch(e){console.warn('[BeeSmart Realtime] Pelepasan channel gagal:',e);}
    }
  }
  function bindAuthLifecycle(client){
    if(boundClient===client&&authSubscription)return;
    if(authSubscription&&authSubscription.unsubscribe){
      try{authSubscription.unsubscribe();}catch(_){}
    }
    boundClient=client;
    if(!client.auth||typeof client.auth.onAuthStateChange!=='function')return;
    const result=client.auth.onAuthStateChange((event,session)=>{
      if(event==='SIGNED_OUT'){
        stop();
        return;
      }
      if(session&&session.access_token&&client.realtime&&typeof client.realtime.setAuth==='function'){
        try{client.realtime.setAuth(session.access_token);}catch(e){console.warn('[BeeSmart Realtime] Pembaruan token gagal:',e);}
      }
      if(event==='SIGNED_IN'&&!channel){
        Promise.resolve().then(()=>start({resync:true})).catch(e=>console.warn('[BeeSmart Realtime] Sambungan ulang gagal:',e));
      }
    });
    authSubscription=result&&result.data&&result.data.subscription?result.data.subscription:null;
  }
  async function stop(){
    generation++;
    starting=null;
    await detachCurrent();
    emit({type:'connection',status:'CLOSED',reason:'stopped'});
    return true;
  }
  async function start(options){
    options=options||{};
    if(starting)return starting;
    const myGeneration=generation;
    const task=(async()=>{
      if(!w.BeeSmartDB)throw new Error('Client BeeSmart belum siap.');
      const auth=await w.BeeSmartDB.getCurrentSession();
      if(myGeneration!==generation)return {status:'CANCELLED'};
      if(!auth||!auth.profile){
        await detachCurrent();
        return {status:'NO_SESSION'};
      }
      const client=w.BeeSmartDB.getClient();
      const key=String(auth.session&&auth.session.user&&auth.session.user.id||auth.profile.authUserId||auth.profile.id||'');
      if(!key)throw new Error('Identitas sesi tidak tersedia untuk Realtime.');
      bindAuthLifecycle(client);

      const token=auth.session&&auth.session.access_token;
      if(token&&client.realtime&&typeof client.realtime.setAuth==='function'){
        try{client.realtime.setAuth(token);}catch(e){console.warn('[BeeSmart Realtime] Token belum dapat dipasang:',e);}
      }

      if(channel&&sessionKey===key&&channelStatus==='SUBSCRIBED'){
        if(options.resync)emit({type:'resync',reason:options.reason||'resume'});
        return {status:'ALREADY_SUBSCRIBED'};
      }
      if(channel)await detachCurrent();
      if(myGeneration!==generation)return {status:'CANCELLED'};
      if(!client||typeof client.channel!=='function')throw new Error('Realtime Supabase belum tersedia pada client.');

      const next=client.channel('beesmart-live-'+key.replace(/[^a-zA-Z0-9_-]/g,'_'));
      TABLES.forEach(table=>{
        EVENTS.forEach(event=>{
          next.on('postgres_changes',{event,schema:'beesmart',table},payload=>{
            emit({type:'data',schema:'beesmart',table,event,payload});
          });
        });
        if(DELETE_TABLES.includes(table)){
          next.on('postgres_changes',{event:'DELETE',schema:'beesmart',table},payload=>{
            emit({type:'data',schema:'beesmart',table,event:'DELETE',payload});
          });
        }
      });
      channel=next;
      sessionKey=key;
      channelStatus='SUBSCRIBING';
      next.subscribe((status,error)=>{
        if(channel!==next)return;
        channelStatus=status;
        safeLogStatus(status,error);
        emit({type:'connection',status,error:error&&error.message?String(error.message).slice(0,180):''});
        if(status==='SUBSCRIBED'){
          // A reconnect may have happened while the phone was asleep/offline.
          // Re-read the database so no events missed during disconnection remain stale.
          emit({type:'resync',reason:'subscribed'});
        }
      });
      return {status:'SUBSCRIBING'};
    })();
    starting=task;
    try{return await task;}
    finally{if(starting===task)starting=null;}
  }

  function resume(){
    if(d&&d.visibilityState&&d.visibilityState!=='visible')return;
    start({resync:true,reason:'app-resume'}).catch(e=>console.warn('[BeeSmart Realtime] Resume gagal:',e));
  }
  if(d&&typeof d.addEventListener==='function'){
    d.addEventListener('visibilitychange',resume);
  }
  if(w&&typeof w.addEventListener==='function'){
    w.addEventListener('online',()=>start({resync:true,reason:'network-online'}).catch(e=>console.warn('[BeeSmart Realtime] Online reconnect gagal:',e)));
  }

  w.BeeSmartRealtime=Object.freeze({
    start,stop,tables:TABLES,
    getStatus:()=>channelStatus
  });
})(window,document);
