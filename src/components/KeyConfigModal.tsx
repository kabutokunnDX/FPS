import { useEffect, useState } from 'react';
import { Check, Keyboard, RotateCcw, X } from 'lucide-react';
import { DEFAULT_KEY_BINDINGS, KeyBindAction, KeyBindings } from '../game/types';

interface KeyConfigModalProps {
  initialBindings?: Partial<KeyBindings>;
  onSave: (bindings: KeyBindings) => void;
  onCancel: () => void;
  onCaptureChange: (active: boolean) => void;
}

const KEY_BIND_ITEMS: { action: KeyBindAction; label: string }[] = [
  { action: 'forward', label: '前進' },
  { action: 'backward', label: '後退' },
  { action: 'left', label: '左移動' },
  { action: 'right', label: '右移動' },
  { action: 'jump', label: 'ジャンプ' },
  { action: 'sprint', label: 'ダッシュ' },
  { action: 'fire', label: '発砲' },
  { action: 'swap', label: '武器切替' },
  { action: 'heal', label: '回復キット' },
  { action: 'minimap', label: 'ミニマップ切替' },
  { action: 'pause', label: 'ポーズ / メニュー' },
];

export function formatKeyLabel(key: string): string {
  switch (key) {
    case ' ':
      return 'Space';
    case 'ArrowUp':
      return '↑';
    case 'ArrowDown':
      return '↓';
    case 'ArrowLeft':
      return '←';
    case 'ArrowRight':
      return '→';
    case 'Control':
      return 'Ctrl';
    case 'Escape':
      return 'Esc';
    default:
      return key.length === 1 ? key.toUpperCase() : key;
  }
}

export default function KeyConfigModal({
  initialBindings,
  onSave,
  onCancel,
  onCaptureChange,
}: KeyConfigModalProps) {
  const [draft, setDraft] = useState<KeyBindings>(() => ({
    ...DEFAULT_KEY_BINDINGS,
    ...(initialBindings || {}),
  }));
  const [listening, setListening] = useState<KeyBindAction | null>(null);

  useEffect(() => {
    onCaptureChange(true);
    return () => {
      onCaptureChange(false);
    };
  }, [onCaptureChange]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (!listening) {
        if (e.key === 'Escape') {
          onCancel();
        }
        return;
      }

      if (e.key === 'Escape') {
        setListening(null);
        return;
      }

      if (e.key === 'Dead' || e.key === 'Unidentified' || e.key === 'Process') {
        return;
      }

      const nextKey = e.key.length > 1 ? e.key : e.key.toLowerCase();
      setDraft((prev) => {
        const updated: KeyBindings = { ...prev };
        const previousKey = prev[listening];
        for (const item of KEY_BIND_ITEMS) {
          if (item.action !== listening && updated[item.action] === nextKey) {
            updated[item.action] = previousKey;
          }
        }
        updated[listening] = nextKey;
        return updated;
      });
      setListening(null);
    };

    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown, { capture: true });
    };
  }, [listening, onCancel]);

  const handleReset = () => {
    setListening(null);
    setDraft({ ...DEFAULT_KEY_BINDINGS });
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-[20] flex items-center justify-center bg-[#080608d9] p-4 font-sans text-[#eee]"
    >
      <div className="flex max-h-[90vh] w-full max-w-[420px] flex-col border border-[#743] bg-[#120d0df5] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#3a2220] px-4 py-3">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-[#fc8]" />
            <h2 className="text-sm font-bold tracking-wider text-[#fc8]">キーコンフィグ</h2>
          </div>
          <span className="text-[11px] text-[#bba]">
            {listening ? '割り当てるキーを押してください (Escで中止)' : '項目をクリックして変更'}
          </span>
        </div>

        <div className="flex-1 space-y-1.5 overflow-y-auto px-4 py-3">
          {KEY_BIND_ITEMS.map(({ action, label }) => {
            const isActive = listening === action;
            return (
              <div
                key={action}
                className="flex items-center justify-between gap-3 border border-[#2a1c1c] bg-[#191212] px-3 py-1.5"
              >
                <span className="text-xs font-medium text-[#e5d8c0]">{label}</span>
                <button
                  type="button"
                  onClick={() => setListening(isActive ? null : action)}
                  className={`min-w-[116px] cursor-pointer border px-3 py-1 text-center font-mono text-xs font-bold transition-colors ${
                    isActive
                      ? 'animate-pulse border-[#fc8] bg-[#6b210d] text-white'
                      : 'border-[#644] bg-[#241918] text-[#fc8] hover:border-[#fc8] hover:text-white'
                  }`}
                >
                  {isActive ? 'キーを入力...' : formatKeyLabel(draft[action])}
                </button>
              </div>
            );
          })}
          <p className="pt-1 text-[11px] leading-relaxed text-[#998]">
            ※ 数字キー 1〜7 の武器切替とマウス左クリック発砲は常時有効です。重複したキーは自動で入れ替わります。
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[#3a2220] px-4 py-3">
          <button
            type="button"
            onClick={handleReset}
            className="flex cursor-pointer items-center gap-1.5 border border-[#644] bg-[#221616] px-2.5 py-1.5 text-xs text-[#ebb] transition-colors hover:border-[#f66] hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            初期設定に戻す
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="flex cursor-pointer items-center gap-1 border border-[#655] bg-[#1a1414] px-3 py-1.5 text-xs text-[#ccc] transition-colors hover:border-[#aaa] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              戻る
            </button>
            <button
              type="button"
              onClick={() => onSave({ ...draft })}
              className="flex cursor-pointer items-center gap-1 border border-[#d21] bg-[#5a120a] px-3.5 py-1.5 text-xs font-bold text-[#fc8] transition-colors hover:bg-[#7a1a0e] hover:text-white"
            >
              <Check className="h-3.5 w-3.5" />
              保存
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
