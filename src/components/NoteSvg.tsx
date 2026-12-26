import React from 'react';
import { NoteKind, JudgementGrade } from '../types/music';

interface NoteSvgProps {
  kind: NoteKind;
  size?: number;
  color?: string;
  holeFill?: string;
  className?: string;
  /** 流れる譜面では、丸枠だけでなく符頭の中心も打点に合わせる。 */
  laneAligned?: boolean;
}

/**
 * OSや端末のフォントに一切依存せず、全11種の音符・休符を
 * 音楽教科書に準拠した形状で鮮明に描画するインラインSVGコンポーネント
 */
export const NoteSvg: React.FC<NoteSvgProps> = ({
  kind,
  size = 56,
  color = '#1e293b',
  holeFill = '#ffffff',
  className,
  laneAligned = false,
}) => {
  const viewBoxFor = (headX: number) => `${laneAligned ? headX - 32 : 0} 0 64 64`;
  switch (kind) {
    case 'quarter':
      return (
        <svg width={size} height={size} viewBox={viewBoxFor(28)} className={className} aria-hidden="true">
          <ellipse cx="28" cy="45" rx="10" ry="7.4" transform="rotate(-22 28 45)" fill={color} />
          <line x1="36.5" y1="43" x2="36.5" y2="12" stroke={color} strokeWidth="3.6" strokeLinecap="round" />
        </svg>
      );

    case 'eighth_single':
      return (
        <svg width={size} height={size} viewBox={viewBoxFor(25)} className={className} aria-hidden="true">
          <ellipse cx="25" cy="45" rx="10" ry="7.4" transform="rotate(-22 25 45)" fill={color} />
          <line x1="33.5" y1="43" x2="33.5" y2="12" stroke={color} strokeWidth="3.6" strokeLinecap="round" />
          <path
            d="M 33.5 12 C 45 17, 49 25, 42 35 C 45 27, 41 21, 33.5 18 Z"
            fill={color}
            stroke={color}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'eighth_pair':
      return (
        <svg width={size} height={size} viewBox="0 0 68 64" className={className} aria-hidden="true">
          <ellipse cx="17" cy="46" rx="8.8" ry="6.5" transform="rotate(-22 17 46)" fill={color} />
          <ellipse cx="45" cy="46" rx="8.8" ry="6.5" transform="rotate(-22 45 46)" fill={color} />
          <line x1="24.5" y1="44" x2="24.5" y2="14" stroke={color} strokeWidth="3.3" strokeLinecap="round" />
          <line x1="52.5" y1="44" x2="52.5" y2="14" stroke={color} strokeWidth="3.3" strokeLinecap="round" />
          <rect x="23" y="12" width="31" height="6.2" rx="1.5" fill={color} />
        </svg>
      );

    case 'sixteenth_quad':
      return (
        <svg width={size * 1.25} height={size} viewBox="0 0 88 64" className={className} aria-hidden="true">
          {[12, 30, 48, 66].map((cx, i) => (
            <g key={i}>
              <ellipse cx={cx} cy="47" rx="6.8" ry="5.1" transform={`rotate(-22 ${cx} 47)`} fill={color} />
              <line x1={cx + 5.6} y1="45.5" x2={cx + 5.6} y2="14" stroke={color} strokeWidth="2.7" strokeLinecap="round" />
            </g>
          ))}
          <rect x="16.3" y="12" width="56.8" height="4.8" rx="1.2" fill={color} />
          <rect x="16.3" y="20" width="56.8" height="4.8" rx="1.2" fill={color} />
        </svg>
      );

    case 'half':
      return (
        <svg width={size} height={size} viewBox={viewBoxFor(28)} className={className} aria-hidden="true">
          <ellipse
            cx="28"
            cy="45"
            rx="10"
            ry="7.2"
            transform="rotate(-22 28 45)"
            fill={holeFill}
            stroke={color}
            strokeWidth="3.8"
          />
          <line x1="36.8" y1="43" x2="36.8" y2="12" stroke={color} strokeWidth="3.6" strokeLinecap="round" />
        </svg>
      );

    case 'dotted_half':
      return (
        <svg width={size} height={size} viewBox={viewBoxFor(24)} className={className} aria-hidden="true">
          <ellipse
            cx="24"
            cy="45"
            rx="9.8"
            ry="7"
            transform="rotate(-22 24 45)"
            fill={holeFill}
            stroke={color}
            strokeWidth="3.8"
          />
          <line x1="32.6" y1="43" x2="32.6" y2="12" stroke={color} strokeWidth="3.6" strokeLinecap="round" />
          <circle cx="44.5" cy="44" r="4" fill={color} />
        </svg>
      );

    case 'whole':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
          <ellipse cx="32" cy="36" rx="14" ry="9.6" fill={color} />
          <ellipse cx="32" cy="36" rx="7.4" ry="5.2" transform="rotate(-26 32 36)" fill={holeFill} />
        </svg>
      );

    case 'dotted_quarter':
      return (
        <svg width={size} height={size} viewBox={viewBoxFor(24)} className={className} aria-hidden="true">
          <ellipse cx="24" cy="45" rx="9.8" ry="7.2" transform="rotate(-22 24 45)" fill={color} />
          <line x1="32.5" y1="43" x2="32.5" y2="12" stroke={color} strokeWidth="3.6" strokeLinecap="round" />
          <circle cx="44.5" cy="44" r="4" fill={color} />
        </svg>
      );

    case 'quarter_rest':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path
            d="M 27 10 L 38 22 L 27 32 L 38 42 C 32 39.5, 24.5 42.5, 25.5 49 C 26 52.5, 30 55, 34.5 53.5"
            fill="none"
            stroke={color}
            strokeWidth="4.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'half_rest':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
          {/* 五線の第3線を表す基準線と、その上に乗る帽子型の休符 */}
          <line x1="12" y1="39" x2="52" y2="39" stroke={color} strokeWidth="3.2" strokeLinecap="round" />
          <rect x="20" y="26" width="24" height="13" rx="2" fill={color} />
        </svg>
      );

    case 'eighth_rest':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
          <circle cx="25.5" cy="23.5" r="5" fill={color} />
          <path
            d="M 27 25.5 Q 34.5 26, 38.5 18.5 L 28.5 50"
            fill="none"
            stroke={color}
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
};

interface LaneBeamedSvgProps {
  kind: 'eighth_pair' | 'sixteenth_quad';
  pxPerBeat: number;
  subGrades: (JudgementGrade | undefined)[];
  isTeacher?: boolean;
}

/**
 * 演奏レーン上で、各たまのX座標が正確な拍タイミング（0.5拍ごと / 0.25拍ごと）に
 * ピッタリ一致するよう動的な幅で連桁（♫ / ♬）を描画する専用SVG
 */
export const LaneBeamedSvg: React.FC<LaneBeamedSvgProps> = ({
  kind,
  pxPerBeat,
  subGrades,
  isTeacher,
}) => {
  const count = kind === 'eighth_pair' ? 2 : 4;
  const stepBeat = kind === 'eighth_pair' ? 0.5 : 0.25;
  const padX = 28;
  const lastOffset = (count - 1) * stepBeat * pxPerBeat;
  const totalW = lastOffset + padX * 2;
  const h = 76;
  // 丸バッジの cy - 2 とレーンの中央(h / 2)を一致させる。
  const cy = h / 2 + 2;
  const topY = 4;
  const rx = kind === 'eighth_pair' ? 11 : 8.5;
  const ry = kind === 'eighth_pair' ? 8.2 : 6.4;
  const stemOffset = rx - 1.6;

  const firstStemX = padX + stemOffset;
  const lastStemX = padX + lastOffset + stemOffset;

  return (
    <svg
      width={totalW}
      height={h}
      viewBox={`0 0 ${totalW} ${h}`}
      style={{ marginLeft: -padX, overflow: 'visible', display: 'block' }}
      aria-hidden="true"
    >
      {/* 横桁（ビーム）：濃紺レーン上でもくっきり見える明るいオレンジ＋白縁取り */}
      <rect
        x={firstStemX - 2}
        y={topY - 1}
        width={Math.max(8, lastStemX - firstStemX + 4)}
        height={7.5}
        rx={2.5}
        fill="#fb923c"
        stroke="#fff7ed"
        strokeWidth="1.6"
      />
      {kind === 'sixteenth_quad' && (
        <rect
          x={firstStemX - 2}
          y={topY + 8.5}
          width={Math.max(8, lastStemX - firstStemX + 4)}
          height={6.5}
          rx={2}
          fill="#fb923c"
          stroke="#fff7ed"
          strokeWidth="1.4"
        />
      )}

      {/* 各音符の丸バッジ＋たま＋縦棒 */}
      {Array.from({ length: count }).map((_, idx) => {
        const cx = padX + idx * stepBeat * pxPerBeat;
        const grade = subGrades[idx];
        const circleR = Math.min(kind==='eighth_pair'?22:16.5, stepBeat*pxPerBeat*.5-2.5);
        let badgeFill = isTeacher ? '#fef3c7' : '#ffedd5';
        let badgeStroke = isTeacher ? '#d97706' : '#ea580c';
        if (grade === 'perfect') {
          badgeFill = '#fef08a';
          badgeStroke = '#ca8a04';
        } else if (grade === 'good') {
          badgeFill = '#dcfce7';
          badgeStroke = '#16a34a';
        } else if (grade === 'miss') {
          badgeFill = '#fee2e2';
          badgeStroke = '#dc2626';
        }

        return (
          <g key={idx}>
            <circle
              cx={cx}
              cy={cy - 2}
              r={circleR}
              fill={badgeFill}
              stroke={badgeStroke}
              strokeWidth="3.2"
            />
            <ellipse
              cx={cx}
              cy={cy + 2}
              rx={rx}
              ry={ry}
              transform={`rotate(-22 ${cx} ${cy + 2})`}
              fill="#1e293b"
            />
            <line
              x1={cx + stemOffset}
              y1={cy}
              x2={cx + stemOffset}
              y2={topY + 2}
              stroke="#fb923c"
              strokeWidth={kind === 'eighth_pair' ? 3.8 : 3.1}
              strokeLinecap="round"
            />
          </g>
        );
      })}
    </svg>
  );
};
