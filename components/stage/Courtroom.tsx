import type { judgePose } from './model.mjs';

function Backdrop() {
  return <picture className="stage-backdrop" aria-hidden="true">
    <source media="(max-width: 700px)" srcSet="/backgrounds/courtroom-mobile.webp"/>
    <img src="/backgrounds/courtroom-desktop.webp" alt="" width="2172" height="724"/>
  </picture>;
}
export function Courtroom({pose,ruling,clock,children}: {pose:ReturnType<typeof judgePose>|null;ruling:string|null;clock:string;children:React.ReactNode}) {
  return <div className="stage-scene" aria-label="Pixel courtroom with Judge Pigeon at the bench">
    <Backdrop/>
    <div className="stage-clock" aria-label={`Trial clock: ${clock}`}>{clock}</div>
    <picture className="stage-judge" key={pose}>
      {pose && <source media="(prefers-reduced-motion: no-preference)" type="image/webp" srcSet={`/sprites/judge/${pose}.webp`}/>}
      <img src="/sprites/judge/still.png" width="256" height="256" alt=""/>
    </picture>
    {!ruling && <span className="stage-nameplate">HON. JUDGE PIGEON</span>}
    {children}
  </div>;
}
