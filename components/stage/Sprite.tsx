'use client';
import { useEffect, useRef } from 'react';

// One character = one source pixel. Dots leave the backdrop visible.
const art = {
  judge: ['....wwWWWWww....','...wWWWWWWWWw...','..wWWKKKKKKWWw..','..wWKGGGGGGKWw..','..wWKGOKKOGKWw..','..wWKGGkkGGKWw..','..wwKgGGGGgKww..','..wW.KTPPTK.Ww..','..ww.KTPPTK.ww..','....KBBBBBBK....','...KBBBWWBBBK...','..KBBBBWWBBBBK..','..KBBBBBBBBBBK..'],
  tomato: ['...tt...','..KttK..','.KRRRRK.','KRRWRRRK','KRRRRRRK','KRRRRRRK','.KRRRRK.','..KKKK..'],
  pigeon: ['.....KK...','....KGGK..','....KGOKk.','..KKKTGK..','.KGGGPGK..','KggGGGK...','KKggKK....','..kk.k....'],
  gavel: ['..KKKK....','.KCCcK....','.KCCcK....','..KKKH....','.....KHH..','.......KHK'],
  splat: ['R.......R.','..R..R....','...RRRR...','.RRWRRRR.R','RRRRRRRR..','..RRRRR.R.','.R..R.....','....R.....'],
  scales: ['.......Y.......','......YYY......','..YYYYYYYYYYY..','...Y...Y...Y...','..Y.Y..Y..Y.Y..','.Y...Y.Y.Y...Y.','.YYYYY.Y.YYYYY.','..YYY..Y..YYY..','.......Y.......','.....YYYYY.....','....YYYYYYY....'],
};
const palette: Record<string,string> = { K:'ink',k:'ink',G:'pigeon',g:'pigeon-dark',W:'wig',w:'wig-shade',O:'eye',T:'neck-teal',P:'neck-purple',B:'robe',t:'acquitted',R:'guilty',C:'wood-dark',c:'wood',H:'wood-light',Y:'gold' };
export function Sprite({kind,className}: {kind:keyof typeof art; className?:string}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const rows = art[kind];
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const css = getComputedStyle(document.documentElement);
    ctx.clearRect(0,0,rows[0].length,rows.length);
    rows.forEach((row,y) => [...row].forEach((pixel,x) => {
      if (pixel === '.') return;
      ctx.fillStyle = css.getPropertyValue(`--${palette[pixel]}`).trim();
      ctx.fillRect(x,y,1,1);
    }));
  }, [rows]);
  return <canvas aria-hidden="true" className={className} ref={ref} width={rows[0].length} height={rows.length}/>;
}
