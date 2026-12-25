import kaguraou from '../assets/icons/kaguraou.webp';
import tsukikage from '../assets/tsukikage.png';
import play from '../assets/icons/play.webp';
import taiko from '../assets/icons/taiko.webp';
import listen from '../assets/icons/listen.webp';
import oni from '../assets/icons/oni.webp';
import pet from '../assets/icons/pet.webp';
import rest from '../assets/icons/rest.webp';
import map from '../assets/icons/map.webp';
import ear from '../assets/icons/ear.webp';
import daily from '../assets/icons/daily.webp';
import book from '../assets/icons/book.webp';
import compose from '../assets/icons/compose.webp';
import shrine from '../assets/icons/shrine.webp';
import lantern from '../assets/icons/lantern.webp';
import bamboo from '../assets/icons/bamboo.webp';
import wave from '../assets/icons/wave.webp';
import castle from '../assets/icons/castle.webp';
import dragon from '../assets/icons/dragon.webp';
import star from '../assets/icons/star.webp';
import fire from '../assets/icons/fire.webp';
import seed from '../assets/icons/seed.webp';
import music from '../assets/icons/music.webp';
import medal from '../assets/icons/medal.webp';
import check from '../assets/icons/check.webp';
import lock from '../assets/icons/lock.webp';
import speaker from '../assets/icons/speaker.webp';
import mail from '../assets/icons/mail.webp';
import retry from '../assets/icons/retry.webp';
import sparkle from '../assets/icons/sparkle.webp';
import sheep from '../assets/icons/sheep.webp';
import trumpet from '../assets/icons/trumpet.webp';
import burst from '../assets/icons/burst.webp';
import marimba from '../assets/icons/marimba.webp';
import clap from '../assets/icons/clap.webp';

// Glossy 3D Japanese festival toy icons matching boss-lineup.png.
const icons = {
  play,
  taiko,
  listen,
  oni,
  pet,
  rest,
  map,
  ear,
  daily,
  book,
  compose,
  shrine,
  lantern,
  bamboo,
  wave,
  castle,
  dragon,
  tsukikage,
  kaguraou,
  star,
  fire,
  seed,
  music,
  medal,
  check,
  lock,
  speaker,
  mail,
  retry,
  sparkle,
  sheep,
  trumpet,
  burst,
  marimba,
  clap,
} as const;

export type IconName = keyof typeof icons;

export function GameIcon({ name, label }: { name: IconName; label?: string }) {
  return (
    <img
      src={icons[name]}
      alt={label ?? ''}
      aria-hidden={!label}
      draggable={false}
      decoding="async"
      className={'game-icon icon-' + name}
    />
  );
}

// Existing browser saves use three historical stamp values.
export function Stamp({ value }: { value: string }) {
  const rank = value === '💮' ? 'medal' : value === '🌟' ? 'star' : 'clap';
  return (
    <GameIcon
      name={rank}
      label={
        rank === 'medal'
          ? 'たいへんよくできました'
          : rank === 'star'
            ? 'よくできました'
            : 'チャレンジ'
      }
    />
  );
}
