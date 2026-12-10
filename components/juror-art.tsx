// Pixel illustrations are decorative. Every control and state has a text label.
const judge = [
  '....wwWWWWww....', '...wWWWWWWWWw...', '..wWWKKKKKKWWw..',
  '..wWKGGGGGGKWw..', '..wWKGOKKOGKWw..', '..wWKGGkkGGKWw..',
  '..wwKgGGGGgKww..', '..wW.KTPPTK.Ww..', '..ww.KTPPTK.ww..',
  '....KBBBBBBK....', '...KBBBWWBBBK...', '..KBBBBWWBBBBK..', '..KBBBBBBBBBBK..',
];
const colors: Record<string, string> = {
  w: 'wig-shade', W: 'wig', K: 'ink', G: 'pigeon', O: 'eye', k: 'ink',
  g: 'pigeon-dark', T: 'neck-teal', P: 'neck-purple', B: 'robe',
};
export function JudgeSeal() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="72" height="72" shapeRendering="crispEdges">
    <path fill="var(--gold)" d="M6 0h12v2h4v4h2v12h-2v4h-4v2H6v-2H2v-4H0V6h2V2h4z" />
    <path fill="var(--wood-dark)" d="M6 2h12v2h2v2h2v12h-2v2h-2v2H6v-2H4v-2H2V6h2V4h2z" />
    {judge.flatMap((row,y) => [...row].map((ch,x) => ch === '.' ? null : <rect key={`${x}-${y}`} x={x+4} y={y+5} width="1" height="1" fill={`var(--${colors[ch]})`}/>))}
    <path fill="var(--gold)" d="M7 18h10v1H7z" />
  </svg>;
}
export function Skyline() {
  return <svg aria-hidden="true" viewBox="0 0 320 38" preserveAspectRatio="none" shapeRendering="crispEdges" className="jr-sky">
    <path fill="#424660" d="M0 38V20h9v-5h13v17h9V12h4V9h10v3h4v16h9V16h10v-5h9v16h12V6h3V2h2v4h3v23h10V19h18v9h11V14h13v-4h3v17h17V9h19v19h10V15h12v16h12V9h5V6h4v3h5v22h14V16h13v13h20V17h12v15h9V11h16v27z" />
    <path fill="var(--ink)" d="M0 38V30h12V18h16v18h9V25h17v9h13V22h7v-4h7v17h18V21h13v-4h5v4h4v11h15V19h11v12h14V13h5V8h2V0h2v8h2v5h5v20h9V23h14v12h9V21h15v7h10V17h14v15h8V22h18v12h9V19h17v10h10v9z" />
    <path stroke="var(--gold)" strokeWidth="2" strokeDasharray="2 4" d="M15 23h10m77 3h13m48-8h10m62 4h9m43 2h8" />
  </svg>;
}
