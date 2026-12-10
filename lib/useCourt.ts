'use client';

import {useCallback, useEffect, useRef, useState} from 'react';
import type {RealtimeChannel, SupabaseClient, User} from '@supabase/supabase-js';
import {getClient} from './client';
import type {CourtState, Take} from './contract';

type Mode = 'phone'|'screen';
type Emoji = '🍅'|'🐦';
type Snapshot = Omit<CourtState,'refresh'|'throwItem'>;
const empty:Snapshot = {active:null,docket:[],offenders:[],logs:[],guilty:0,acquitted:0,sealed:false,jurors:0,ready:false,error:'',userId:null,alias:'',esq:false};
const columns = 'id,author,body,status,trial_ends_at,ruled_at,verdict,sentence,precedent_id,evidence_path';
function message(error:unknown) {return error && typeof error === 'object' && 'message' in error ? String(error.message) : 'The clerk lost the connection.';}
// A remount must join the same anonymous sign-in, not register a second pigeon.
let joining:Promise<User>|null = null;
function signIn(db:SupabaseClient) {
  return joining ??= (async()=>{
    const session=await db.auth.getSession(); if(session.error) throw session.error;
    if(session.data.session) return session.data.session.user;
    const joined=await db.auth.signInAnonymously();
    if(joined.error || !joined.data.user) throw joined.error ?? new Error('Anonymous sign-in is unavailable.');
    return joined.data.user;
  })().finally(()=>{joining=null;});
}

export function useCourt(mode:Mode, onThrow?:(emoji:Emoji)=>void):CourtState {
  const [state,setState]=useState<Snapshot>(empty);
  const channel=useRef<RealtimeChannel|null>(null);
  const subscribed=useRef(false);
  const refreshRef=useRef<()=>void>(()=>{});
  const throwRef=useRef(onThrow);
  useEffect(()=>{throwRef.current=onThrow;},[onThrow]);
  const refresh=useCallback(()=>refreshRef.current(),[]);
  const throwItem=useCallback(async(emoji:Emoji)=>{
    if(!channel.current || !subscribed.current || await channel.current.send({type:'broadcast',event:'throw',payload:{emoji}})!=='ok') throw new Error('The gallery is disconnected. Try again.');
  },[]);
  useEffect(()=>{
    const db=getClient();
    if(!db){setState({...empty,error:'Court is offline: Supabase has not been configured.'});return;}
    let alive=true, busy=false, dirty=false, user:User|null=null, room:RealtimeChannel|null=null;
    let retry:ReturnType<typeof setInterval>|undefined, timer:ReturnType<typeof setTimeout>|undefined;
    const update=(s:Partial<Snapshot>)=>{if(alive)setState(old=>({...old,...s}));};
    // Read absolute counts (not event increments), including after reconnect. Coalesce bursts.
    async function readSnapshot(client:SupabaseClient){
      if(!alive)return;
      if(busy){dirty=true;return;} busy=true;
      try {
        const [current,past,leaders,log]=await Promise.all([
          client.from('takes').select(columns).in('status',['on_trial','deliberating']).order('id').limit(1),
          client.from('takes').select(columns).eq('status','ruled').order('ruled_at',{ascending:false}).limit(5),
          mode==='screen'?client.from('repeat_offenders').select('alias,convictions,cases').limit(5):Promise.resolve({data:[],error:null}),
          mode==='screen'?client.from('court_log').select('id,feature,message').order('id',{ascending:false}).limit(10):Promise.resolve({data:[],error:null})
        ]);
        for(const result of [current,past,leaders,log]) if(result.error)throw result.error;
        const active=current.data?.[0]??null, docket=past.data??[], focus=active??docket[0];
        const ids=[...new Set([...(active?[active]:[]),...docket].map(t=>t.author))];
        const [names,g,a,own]=await Promise.all([
          ids.length?client.from('profiles').select('id,alias').in('id',ids):Promise.resolve({data:[],error:null}),
          focus?client.from('votes').select('take_id',{head:true,count:'exact'}).eq('take_id',focus.id).eq('guilty',true):Promise.resolve({count:0,error:null}),
          focus?client.from('votes').select('take_id',{head:true,count:'exact'}).eq('take_id',focus.id).eq('guilty',false):Promise.resolve({count:0,error:null}),
          focus&&user?client.from('votes').select('take_id').eq('take_id',focus.id).eq('voter',user.id).limit(1):Promise.resolve({data:[],error:null})
        ]);
        for(const result of [names,g,a,own])if(result.error)throw result.error;
        const aliases=new Map((names.data??[]).map(p=>[p.id,p.alias]));
        const decorate=(row:(typeof docket)[number]):Take=>({...row,alias:aliases.get(row.author)??'Unknown pigeon'});
        update({active:active?decorate(active):null,docket:docket.map(decorate),guilty:g.count??0,acquitted:a.count??0,sealed:!!own.data?.length,offenders:leaders.data??[],logs:(log.data??[]).reverse(),ready:true,error:''});
      }catch(e){update({error:message(e)});}finally{busy=false;if(dirty && alive){dirty=false;schedule();}}
    }
    function schedule(){if(!alive||timer)return;timer=setTimeout(()=>{timer=undefined;void readSnapshot(db!);},80);}
    async function start(client:SupabaseClient){
      try{
        let alias='';
        if(mode==='phone'){
          user=await signIn(client);if(!alive)return;
          const profile=await client.from('profiles').select('alias').eq('id',user.id).single();
          if(profile.error)throw profile.error;alias=String(profile.data.alias);
          update({userId:user.id,alias,esq:!!user.identities?.some(i=>i.provider==='github')});
        }
        if(!alive)return;
        refreshRef.current=schedule;
        room=client.channel('court',user?{config:{presence:{key:user.id}}}:{config:{presence:{enabled:true}}});channel.current=room;
        room.on('presence',{event:'sync'},()=>update({jurors:Object.keys(room!.presenceState()).length}))
          .on('broadcast',{event:'throw'},({payload})=>{if(alive&&(payload?.emoji==='🍅'||payload?.emoji==='🐦'))throwRef.current?.(payload.emoji);})
          .on('postgres_changes',{event:'*',schema:'public',table:'takes'},schedule)
          .on('postgres_changes',{event:'INSERT',schema:'public',table:'votes'},schedule)
          .on('postgres_changes',{event:'INSERT',schema:'public',table:'court_log'},schedule)
          .subscribe(status=>{if(!alive)return;subscribed.current=status==='SUBSCRIBED';if(subscribed.current){if(user)void room!.track({alias});schedule();}});
        schedule();retry=setInterval(schedule,12000);
      }catch(e){update({error:message(e)});}
    }
    const wake=()=>{if(document.visibilityState==='visible')schedule();};
    document.addEventListener('visibilitychange',wake);void start(db);
    return ()=>{alive=false;clearTimeout(timer);clearInterval(retry);document.removeEventListener('visibilitychange',wake);refreshRef.current=()=>{};subscribed.current=false;channel.current=null;if(room)void db.removeChannel(room);};
  },[mode]);
  return {...state,refresh,throwItem};
}
