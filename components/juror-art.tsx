// Pixel illustrations are decorative. Every control and state has a text label.
export function JudgeSeal() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="72" height="72" shapeRendering="crispEdges">
    <path fill="var(--gold)" d="M6 0h12v2h4v4h2v12h-2v4h-4v2H6v-2H2v-4H0V6h2V2h4z" />
    <path fill="var(--wood-dark)" d="M6 2h12v2h2v2h2v12h-2v2h-2v2H6v-2H4v-2H2V6h2V4h2z" />
    <image href="/sprites/judge/still.png" x="2" y="2" width="20" height="20" style={{imageRendering:'pixelated'}}/>
  </svg>;
}
