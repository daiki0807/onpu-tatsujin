import { GameIcon } from './GameIcon';
import '../styles/wipe.css';

export type WipePhase = 'idle' | 'in' | 'out';
export type WipeScene = 'curtain' | 'gate' | 'sky';

export function ScreenTransition({phase,scene}:{phase:WipePhase;scene:WipeScene}) {
  if (phase==='idle') return null;
  return <div className={`screen-wipe-overlay wipe-${phase} wipe-${scene}`} aria-hidden="true">
    {scene==='curtain' ? <><div/><div/><GameIcon name="taiko"/></> :
      scene==='gate' ? <svg viewBox="0 0 300 230">
        <path d="M48 230L64 28M252 230L236 28M147 32V86" stroke="#6d152f" strokeWidth="26"/>
        <path d="M45 230L61 28M249 230L233 28M144 32V86" stroke="#ff4a24" strokeWidth="16"/>
        <path d="M27 78H273M33 35Q150 54 267 35" fill="none" stroke="#ff4522" strokeWidth="18"/>
        <path d="M0 6Q150 40 300 6L279 32Q150 57 21 32Z" fill="#261830" stroke="#ffcc68" strokeWidth="3"/>
        <path d="M129 42H171V88H129Z" fill="#351831" stroke="#ffcd73" strokeWidth="4"/>
        <circle cx="150" cy="65" r="12" fill="#ffb746"/>
      </svg> : <><i/><i/><i/></>}
  </div>;
}
