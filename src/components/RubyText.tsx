import React from 'react';
import { FuriganaSegment } from '../types/music';

interface RubyProps {
  k: string;
  r: string;
}

/** 単一の漢字＋ふりがな要素。親の .furigana-off で <rt> が非表示になる */
export const R: React.FC<RubyProps> = ({ k, r }) => (
  <ruby>
    {k}
    <rt>{r}</rt>
  </ruby>
);

/** セグメント配列からふりがな付きテキストを描画 */
export const SegText: React.FC<{ segments: FuriganaSegment[] }> = ({ segments }) => (
  <>
    {segments.map((seg, i) =>
      seg.ruby ? (
        <ruby key={i}>
          {seg.text}
          <rt>{seg.ruby}</rt>
        </ruby>
      ) : (
        <React.Fragment key={i}>{seg.text}</React.Fragment>
      )
    )}
  </>
);
