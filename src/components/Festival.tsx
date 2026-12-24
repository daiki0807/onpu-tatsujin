import { GameIcon } from './GameIcon';
import { memo } from 'react';

// The sky remains behind the WebGL canvas, outside the playable lane.
const Skyline = memo(() => (
  <div className="festival-sky">
    <svg width="100%" height="100%" viewBox="0 0 1000 500" preserveAspectRatio="none">
      <path fill="#674062" d="M0 136L52 154 136 122 177 143 216 135 308 169 425 141 528 182 629 159 689 172 795 135 830 140 892 116 1000 142V300H0Z"/>
      <path fill="#3d294b" d="M0 146Q92 184 180 159T399 175T620 176T878 173L1000 144V300H0Z"/>
      {Array.from({length:64},(_,i)=>(
        <path key={i} fill="#302240" transform={`translate(${i*16} 213) scale(1 ${.45+.35*Math.sin(i*13)**2+.2*Math.cos(i*.31)})`}
          d="M0 -82L-10 -53L-5 -55L-14 -32L-8 -36L-19 -8L-3 -10V8H3V-10L19 -8L8 -36L14 -32L5 -55L10 -53Z"/>
      ))}
      <path fill="#302240" d="M0 198H1000V300H0Z"/>
      {[-1,1].map(side => (
        <g key={side} transform={side === 1 ? '' : 'translate(1000 0) scale(-1 1)'}>
          <path d="M0 38Q190 168 500 130" stroke="#291e39" strokeWidth="2" fill="none"/>
          {Array.from({length:16},(_,i)=>{
            const t=(i+.45)/16;
            const x=380*t+120*t*t;
            const y=38+260*t-168*t*t;
            return <g key={i} transform={`translate(${x} ${y}) scale(${1.15-.62*t})`}>
              <ellipse cy="10" rx="13" ry="14" fill="#ffbf4e" opacity=".1"/>
              <rect x="-4" y="0" width="8" height="20" fill="#311c35"/>
              <ellipse cy="10" rx="7" ry="8" fill={i%2 ? '#ffab51':'#f44e37'}/>
              <ellipse cy="10" rx="5" ry="6" fill={i%2 ? '#ffe59e':'#ff9c63'}/>
            </g>;
          })}
        </g>
      ))}
    </svg>
  </div>
));

export const Festival = memo(({ peak, venue }: { peak: number; venue: boolean }) => (
  <div aria-hidden="true" className={'matsuri' + (venue ? ' venue' : '') + (peak >= 5 ? ' dusk' : '') + (peak >= 20 ? ' night' : '')}>
    {venue ? <Skyline/> : <>
    <svg width="100%" height="100%" viewBox="0 0 1000 300" preserveAspectRatio="none">
      <path fill="#503461" d="M0 112Q45 59 116 135T310 132T555 126T777 107T1000 113V300H0Z"/>
      <path fill="#302349" d="M0 166Q88 110 174 164T388 166T589 147T850 155T1000 131V300H0Z"/>
      <path fill="#1f1c39" d="M0 223Q500 190 1000 223V300H0Z"/>
      {peak >= 5 && <>
        <path d="M0 34Q500 186 1000 34" stroke="#382140" fill="none" strokeWidth="2"/>
        {Array.from({length:23},(_,i) => <ellipse key={i} cx={16+i*44} cy={118-0.000304*(484-i*44)**2} rx="5" ry="8" fill={i%2 ? '#ffae65' : '#ffe6a1'}/>)}
      </>}
    </svg>
    <svg className="torii" viewBox="0 0 160 180">
      <circle cx="80" cy="64" r="48" fill="#ffe2a4"/>
      <path stroke="#992f3e" strokeWidth="13" d="M38 32L31 173M122 32L129 173M12 68H148M8 32H152"/>
      <path d="M0 12Q80 26 160 12L155 27Q80 38 5 27Z" fill="#302039"/>
      <path stroke="#492739" strokeWidth="5" d="M80 34V68M26 78H134"/>
    </svg>
    {peak >= 20 && <svg className="yatai" viewBox="0 0 180 164">
      <path fill="#ffd880" stroke="#703035" strokeWidth="8" d="M18 37H162V122H18Z"/>
      <path fill="#148485" d="M11 107H169V164H11Z"/>
      <path fill="#fff5d2" d="M0 42L22 5H158L180 42V57H0Z"/>
      <path fill="#eb4641" d="M0 42L22 5H42L30 42V57Q15 73 0 57ZM60 42L68 5H90V57Q75 73 60 57ZM120 42L115 5H138L150 42V57Q135 73 120 57Z"/>
      <text x="90" y="97" fontSize="24" fill="#63212a" textAnchor="middle" fontWeight="bold">りんごあめ</text>
    </svg>}
    </>}
    {peak >= 10 && <div className="guests"><GameIcon name="sheep"/><GameIcon name="pet"/><GameIcon name="oni"/></div>}
  </div>
));
