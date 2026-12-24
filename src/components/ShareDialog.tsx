import qrcode from 'qrcode-generator';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GameIcon } from './GameIcon';
import { R } from './RubyText';

/** カメラが読み取るために必要な、まわりの白い余白（マス数） */
const QUIET = 4;

const QrCode: React.FC<{ text: string }> = ({ text }) => {
  const { size, path } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (qr.isDark(y, x)) d += `M${x + QUIET} ${y + QUIET}h1v1h-1z`;
      }
    }
    return { size: n + QUIET * 2, path: d };
  }, [text]);

  return (
    <svg
      className="share-qr"
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label="このリズムのQRコード"
    >
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
};

/** 作ったリズムをQRコードで友達にわたす画面 */
export const ShareDialog: React.FC<{ url: string; onClose: () => void }> = ({ url, onClose }) => {
  const ref = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState<boolean | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    // <dialog> が使えない古い端末（iPadOS 15.4より前）でも、ふつうの箱として表示する
    if (typeof dialog.showModal !== 'function') {
      dialog.setAttribute('open', '');
      return;
    }
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <dialog
      ref={ref}
      className="share-dialog"
      aria-labelledby="share-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="howto-modal-card share-card">
        <h2 id="share-title" className="howto-modal-title">
          QRコードで わたそう！
        </h2>
        <p className="howto-modal-lead">
          <R k="友" r="とも" />だちの カメラで <R k="読" r="よ" />みとると、<br />
          この リズムを <R k="聞" r="き" />けるよ
        </p>
        <QrCode text={url} />
        <div className="share-actions">
          <button type="button" className="share-copy-btn" onClick={copy}>
            <GameIcon name="mail" /> リンクを コピー
          </button>
          <button type="button" className="howto-close-btn" onClick={onClose}>
            とじる
          </button>
        </div>
        <p className="share-copy-msg" role="status">
          {copied && 'コピーしました！ ロイロノートなどに はって おくろう！'}
          {copied === false && (
            <>
              このリンクを コピーして おくってね
              <span className="share-url">{url}</span>
            </>
          )}
        </p>
      </div>
    </dialog>
  );
};
