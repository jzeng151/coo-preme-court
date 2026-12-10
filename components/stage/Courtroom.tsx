import type { judgePose } from './model.mjs';

// Flat, pixel-grid scenery. The actor and its replaceable sprite remain separate.
function Backdrop() {
  return <svg className="stage-backdrop" aria-hidden="true" viewBox="0 0 320 108" preserveAspectRatio="none" shapeRendering="crispEdges">
    <defs>
      <pattern id="wall" width="23" height="108" patternUnits="userSpaceOnUse"><rect width="23" height="108" fill="#89492e"/><path fill="#a85c37" d="M1 0h2v108H1zM6 0h1v108H6z"/><path fill="#663823" d="M20 0h3v108h-3z"/></pattern>
      <pattern id="bench" width="42" height="20" patternUnits="userSpaceOnUse"><rect width="42" height="20" fill="#9c5633"/><path fill="#5a2e1c" d="M3 2h36v15H3z"/><path fill="#b86f3e" d="M5 4h32v11H5z"/><path fill="#88492e" d="M7 5h28v8H7z"/></pattern>
      <g id="drape"><path fill="#50283c" d="M0 0h110v4h-8v4H90v4H79v4H65v4H51v4H37v5H26v7H16v6H0z"/><path fill="#b13e53" d="M0 0h108v3H96v4H82v4H69v4H55v4H40v4H27v5H15v9H0z"/><path fill="#d85c64" d="M12 0h8v20h-7zM31 0h6v14h-6zM51 0h5v10h-5zM76 0h4v4h-4z"/><path fill="#8c3048" d="M0 0h12v25h5v9h4v12h-4v15h-3v19h-4v25H0z"/><path fill="#d85c64" d="M3 0h4v36H3zM3 49h4v39H3z"/><path fill="#ffcd75" d="M0 40h19v3H0zM11 44h2v8h-2zM10 51h4v3h-4z"/></g>
      <g id="lamp"><path fill="#422f2c" d="M0 1h5v5H0zM2 6h1v4H2zM-1 9h7v2h-7z"/><path fill="#ffcd75" d="M-2 0h9v3h-9z"/><path fill="#f4e4c1" d="M0 -3h5v4H0z"/></g>
    </defs>
    <rect width="320" height="108" fill="url(#wall)"/><path fill="#5a2e1c" d="M0 32h320v3H0zM0 69h320v4H0z"/>
    <g fill="#693a29" stroke="#c37b4b" strokeWidth="1"><path d="M41 38h42v26H41zM237 38h42v26h-42zM89 38h28v26H89zM203 38h28v26h-28z"/></g>
    <use href="#lamp" x="61" y="39"/><use href="#lamp" x="256" y="39"/>
    <path fill="#422b26" d="M132 22h56v3h5v56h-66V25h5z"/><path fill="#b77b4d" d="M134 25h52v3h4v53h-60V28h4z"/><path fill="#59273c" d="M136 30h48v3h3v49h-54V33h3z"/>
    <use href="#drape"/><use href="#drape" transform="translate(320 0) scale(-1 1)"/>
    <path fill="#412b26" d="M0 84h320v24H0z"/><rect x="0" y="87" width="320" height="21" fill="url(#bench)"/><path fill="#c98553" d="M0 83h320v3H0z"/>
    <path fill="#402c25" d="M66 78h188v30H66z"/><path fill="#be7949" d="M64 77h192v3H64z"/><path fill="#75402c" d="M69 82h182v26H69z"/><path fill="#98593b" d="M72 83h176v23H72z"/><path fill="#633a2d" d="M76 86h168v17H76z"/>
  </svg>;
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
