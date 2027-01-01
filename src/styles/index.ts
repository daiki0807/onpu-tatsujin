// 画面のCSSは互いの部品を使い合う（例：タイトルのボタンは adventure.css、ボス一覧は guardians.css）。
// 画面ごとに後読みすると、初めて開いたときに見た目が崩れ、開いた順でも上書きの強さが変わる。
// 合わせて約30KB（圧縮後）なので、必ずこの順番で最初にまとめて読む。各コンポーネントからは読み込まない。
import './battle.css';
import './guardians.css';
import './pause.css';
import './rhythmFeedback.css';
import './islands.css';
import './adventure.css';
import './intro.css';
import './wipe.css';
import './deck.css';
import './foyer.css';
import './global.css';
import './results.css';
import './phone.css';
