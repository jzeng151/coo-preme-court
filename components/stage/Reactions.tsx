import { useCallback, useRef, useState, type CSSProperties } from 'react';
import { Sprite } from './Sprite';

type Emoji = '🍅'|'🐦';
type Flight = {id:number; emoji:Emoji; origin:number; land:number};
export function useThrows() {
  const [flights,set] = useState<Flight[]>([]), next = useRef(0);
  const receive = useCallback((emoji:Emoji) => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const flight = {id:++next.current, emoji, origin:Math.random()<0.5 ? 2 : 95, land:33+Math.round(Math.random()*34)};
    set(old=>[...old.slice(-15),flight]);
  },[]);
  const done = useCallback((id:number)=>set(old=>old.filter(f=>f.id!==id)),[]);
  return {flights,receive,done};
}
function Reaction({flight,done,splat}: {flight:Flight;done:(id:number)=>void;splat:()=>void}) {
  const [landed,land] = useState(false);
  const tomato = flight.emoji === '🍅';
  return <span aria-hidden="true" className={`stage-throw ${landed?'landed':''}`} style={{'--origin':`${flight.origin}%`,'--mid':`${Math.round((flight.origin+flight.land)/2)}%`,'--land':`${flight.land}%`} as CSSProperties}
    onAnimationEnd={()=>{if(!landed && tomato){ land(true); splat(); } else done(flight.id);}}>
    <Sprite kind={landed?'splat':tomato?'tomato':'pigeon'}/></span>;
}
export function Reactions({flights,done,splat}: {flights:Flight[];done:(id:number)=>void;splat:()=>void}) {
  return flights.map(f=><Reaction key={f.id} flight={f} done={done} splat={splat}/>);
}
