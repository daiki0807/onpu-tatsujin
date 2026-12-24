import { useEffect, useRef, useState } from 'react';
import { CHARGE_MS, FULL_HITS } from '../game/finisher';
import { GameIcon } from './GameIcon';

interface Props {
  name: string;
  hits: number;
  deadline: number;
  firing: boolean;
  onTap: () => void;
}

export function ChargeBanner({ name, hits, deadline, firing, onTap }: Props) {
  const [seconds,setSeconds] = useState(CHARGE_MS/1000);
  const clock = useRef<HTMLDivElement>(null);
  const power = Math.min(1,hits/FULL_HITS);
  useEffect(() => {
    if (!deadline || firing) return;
    let id = 0;
    let shown = CHARGE_MS/1000;
    function tick() {
      const left = Math.max(0,deadline-performance.now());
      if (clock.current) clock.current.style.transform = 'scaleX('+left/CHARGE_MS+')';
      const next = Math.ceil(left/1000);
      if (shown !== next) {
        shown = next;
        setSeconds(next);
      }
      if (left>0) id=requestAnimationFrame(tick);
    }
    tick();
    return () => cancelAnimationFrame(id);
  },[deadline,firing]);

  return <div className={'charge-banner'+(firing?' fired':power===1?' full':'')}>
    <div className="charge-clock" ref={clock}/>
    <div className="charge-stats">
      <span><GameIcon name="fire"/> {name}</span>
      <b>{firing ? 'はつどう！' : (deadline ? 'あと ' : '') + seconds+'びょう'}</b>
    </div>
    <div className="charge-row">
      <button className="charge-hit" type="button" onClick={onTap} disabled={firing}>
        <GameIcon name="taiko"/>{firing?'ドーン！':'たたけ！'}
      </button>
      <div className="charge-meter">
        <div className="charge-label">
          <span>{power===1?'まんたん！':'パワー'}</span>
          <strong key={hits}>{hits} <small>れんだ</small></strong>
        </div>
        <div role="meter" aria-label="パワー" aria-valuemin={0} aria-valuemax={FULL_HITS} aria-valuenow={Math.min(hits,FULL_HITS)}>
          <i style={{transform:'scaleX('+power+')'}}/>
        </div>
      </div>
    </div>
  </div>;
}
