import { GameIcon } from './GameIcon';
import type { SongMeta } from '../data/songCharts';

// The same four illustrated sleeves are used in the picker and on the turntable.
export function SongJacket({song}:{song:SongMeta}) {
  return <span className={'sleeve sleeve-'+song.songId} aria-hidden="true">
    <svg viewBox="0 0 120 100" fill="currentColor">
      {song.songId==='kirakira' && <>
        <path d="M0 68L45 28L17 68L120 5L55 67L120 32V100H0Z" opacity=".22"/>
        <path fill="#fff2ad" d="M24 11a14 14 0 1 0 13 18A15 15 0 0 1 24 11"/>
        <path fill="#9894ff" d="M0 79L29 59L66 83L98 61L120 76V100H0Z"/>
        <path fill="#242260" d="M0 71Q45 95 120 70V100H0Z"/>
      </>}
      {song.songId==='mary' && <>
        <circle cx="86" cy="29" r="19" fill="#ffeb95"/>
        <path fill="#fff9ed" d="M0 31Q7 23 12 24Q21 6 34 22Q48 20 48 31Z"/>
        <path d="M0 60Q38 32 120 77V100H0Z" fill="#bade62"/>
        <path d="M0 88Q85 56 120 62V100H0Z" fill="#30a37d"/>
        <path d="M0 85Q66 74 120 98V100H0Z" fill="#187763"/>
      </>}
      {song.songId==='saints' && <>
        <path d="M60 57L0 24V0H13ZM60 57L49 0H73ZM60 57L102 0H120V24Z" fill="#fff7a9" opacity=".6"/>
        <path d="M0 100V58H11V43L17 34L23 43V61H35V75H88V52H99V36L106 28L113 36V53H120V100" fill="#483379"/>
        <path d="M0 100V81L40 74L71 89L120 69V100" fill="#271b58"/>
      </>}
      {song.songId==='matsuri' && <>
        <circle cx="60" cy="56" r="39" fill="#ffba57"/>
        <path d="M10 100V68H17V42H30V68H42V100M78 100V68H90V42H103V68H110V100" fill="#612141"/>
        <path d="M0 32L25 14L48 32ZM72 32L96 14L120 32Z" fill="#ff633e"/>
        <path d="M0 28H48L39 38H8ZM72 28H120L112 38H81ZM0 71Q55 102 120 71V100H0Z" fill="#291b47"/>
      </>}
      {Array.from({length:12},(_,i)=><path key={i} fill="#fff8c3" transform={`translate(${(i*43+6)%112} ${(i*27+15)%90}) scale(${i%3===0?1:.55})`} d="M0-6Q1 0 5 0Q0 1 0 6Q-1 0-5 0Q0-1 0-6"/>)}
    </svg>
    <GameIcon name={song.icon}/>
  </span>
}
