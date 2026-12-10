/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Smartphone,
  Volume2,
  VolumeX,
} from 'lucide-react';
import HudLayoutEditor from './components/HudLayoutEditor';
import KeyConfigModal, { formatKeyLabel } from './components/KeyConfigModal';
import {
  CustomTouchLayout,
  DEFAULT_KEY_BINDINGS,
  DEFAULT_SETTINGS,
  GameSettings,
  KeyBindings,
  OverlaySummary,
} from './game/types';
import { HellboundEngine } from './game/engine';
import { checkVisitorBanned, fetchClientIp, getPersistentDeviceId } from './lib/ipUtils';
import { logClearRecord, logPageAccess } from './lib/statsTracker';

const SLIDERS: {
  key: Exclude<keyof GameSettings, 'inv' | 'rb' | 'touchControls' | 'keyBinds' | 'hudLayout'>;
  label: string;
  min: number;
  max: number;
  step: number;
}[] = [
  { key: 'bob', label: '視点の揺れ', min: 0, max: 2, step: 0.05 },
  { key: 'fov', label: '視野角', min: 60, max: 110, step: 1 },
  { key: 'sens', label: '操作感度', min: 0.3, max: 2.5, step: 0.05 },
  { key: 'bgm', label: 'BGM音量', min: 0, max: 1, step: 0.05 },
  { key: 'sfx', label: '効果音量', min: 0, max: 1, step: 0.05 },
  { key: 'q', label: '画質', min: 0.5, max: 1.5, step: 0.25 },
];

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const hudRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<HellboundEngine | null>(null);
  const winRecordedForRunRef = useRef(false);
  const ipBannedRef = useRef(false);

  const [ipBanned, setIpBanned] = useState(false);
  const [overlay, setOverlay] = useState<OverlaySummary | null>({
    phase: 'title',
    kills: 0,
    totalEnemies: 0,
    score: 0,
    timeSec: 0,
    treasures: 0,
    totalTreasures: 0,
  });
  const [muted, setMuted] = useState(false);
  const [touchEnabled, setTouchEnabled] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [layoutEditorOpen, setLayoutEditorOpen] = useState(false);
  const [keyConfigOpen, setKeyConfigOpen] = useState(false);
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    let active = true;
    let initialTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    try {
      const saved = JSON.parse(localStorage.getItem('hb_st') || '{}') as Partial<GameSettings>;
      if (typeof saved.touchControls === 'boolean') {
        initialTouch = saved.touchControls;
      }
    } catch {}
    void logPageAccess(initialTouch).catch(() => {});

    void (async () => {
      const deviceId = getPersistentDeviceId();
      const ip = await fetchClientIp();
      const banned = await checkVisitorBanned(ip, deviceId);
      if (active && banned) {
        ipBannedRef.current = true;
        setIpBanned(true);
        if (engineRef.current) {
          engineRef.current.dispose();
          engineRef.current = null;
        }
      }
    })();

    const mount = mountRef.current;
    const hud = hudRef.current;
    if (!mount || !hud) {
      return () => {
        active = false;
      };
    }

    const engine = new HellboundEngine(mount, hud, (summary) => {
      if (ipBannedRef.current) return;
      setOverlay(summary);
      if (engineRef.current) {
        setTouchEnabled(engineRef.current.getTouchEnabled());
      }
      if (!summary) {
        winRecordedForRunRef.current = false;
        setSettingsOpen(false);
        setLayoutEditorOpen(false);
        setKeyConfigOpen(false);
      } else {
        if (summary.phase === 'win' && !winRecordedForRunRef.current) {
          winRecordedForRunRef.current = true;
          const currentEngine = engineRef.current;
          const currentSettings = currentEngine?.getSettings();
          void logClearRecord({
            timeSec: summary.timeSec,
            score: summary.score,
            kills: summary.kills,
            totalEnemies: summary.totalEnemies,
            treasures: summary.treasures,
            totalTreasures: summary.totalTreasures,
            touchEnabled: currentEngine ? currentEngine.getTouchEnabled() : false,
            rbMode: Boolean(currentSettings?.rb),
          }).catch(() => {});
        }
        if (summary.openSettings) {
          setSettingsOpen(true);
        }
      }
    });
    if (ipBannedRef.current) {
      engine.dispose();
      return () => {
        active = false;
      };
    }
    engineRef.current = engine;
    const initSettings = engine.getSettings();
    const initTouch = engine.getTouchEnabled();
    setSettings(initSettings);
    setTouchEnabled(initTouch);

    return () => {
      active = false;
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = () => {
    if (ipBannedRef.current) return;
    engineRef.current?.startOrResume();
  };

  const handleRestart = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (ipBannedRef.current) return;
    engineRef.current?.restart();
  };

  const handleToggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!engineRef.current) return;
    setMuted(engineRef.current.toggleMute());
  };

  const handleToggleSettings = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSettingsOpen((prev) => !prev);
  };

  const handleSettingChange = <K extends keyof GameSettings>(
    key: K,
    value: GameSettings[K]
  ) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    engineRef.current?.updateSetting(key, value);
  };

  const handleToggleTouchControls = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = !touchEnabled;
    setTouchEnabled(next);
    handleSettingChange('touchControls', next);
  };

  const handleKeyCaptureChange = useCallback((active: boolean) => {
    engineRef.current?.setKeyCaptureActive(active);
  }, []);

  const kb: KeyBindings = {
    ...DEFAULT_KEY_BINDINGS,
    ...(settings.keyBinds || {}),
  };

  const titleText =
    overlay?.phase === 'dead'
      ? 'YOU DIED'
      : overlay?.phase === 'win'
        ? 'CLEARED'
        : 'DopadopaWarriors';

  const titleColor = overlay?.phase === 'win' ? '#4d4' : '#d21';
  const buttonLabel =
    overlay?.phase === 'title'
      ? 'START'
      : overlay?.phase === 'pause'
        ? 'RESUME'
        : 'RETRY';

  if (ipBanned) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#080405] px-6 text-center text-zinc-100">
        <div className="max-w-md border border-red-900/80 bg-zinc-950/95 p-8 shadow-2xl">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-red-500">
            ACCESS RESTRICTED
          </p>
          <h1 className="mt-3 text-2xl font-bold tracking-wide text-white">
            アクセスが制限されています
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400">
            現在の接続元からは管理者によってアクセスが制限されているため、このゲームを利用できません。
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full touch-none select-none overflow-hidden bg-black text-[#eee]">
      <div ref={mountRef} className="fixed inset-0 h-full w-full" />

      <canvas
        ref={hudRef}
        className="pointer-events-none fixed inset-0 z-[2] h-full w-full"
      />

      {overlay && (
        <div
          role="button"
          tabIndex={0}
          onPointerDown={() => engineRef.current?.unlockAudio()}
          onClick={handleStart}
          onKeyDown={(e) => {
            if (keyConfigOpen || layoutEditorOpen) return;
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleStart();
            }
          }}
          style={{
            background: 'radial-gradient(circle, rgba(68,0,0,0.53), rgba(0,0,0,0.93))',
          }}
          className="fixed inset-0 z-[5] flex cursor-pointer flex-col items-center justify-center overflow-y-auto p-4 text-center outline-none"
        >
          <h1
            className="hellbound-title m-0 leading-none tracking-[0.04em]"
            style={{
              fontSize:
                overlay?.phase === 'dead' || overlay?.phase === 'win'
                  ? 'min(14vw, 102px)'
                  : 'clamp(30px, 8.2vw, 92px)',
              color: titleColor,
            }}
          >
            {titleText}
          </h1>

          {overlay.phase === 'title' && (
            <p className="my-2.5 max-w-[580px] font-sans text-[14px] leading-[1.65] text-[#ccb]">
              赤・青の鍵でボス部屋の扉を開け、司令官を倒せ。行き止まりの部屋に武器が眠っている（
              {formatKeyLabel(kb.heal)}で回復キット使用）。
              <br />
              PC: {formatKeyLabel(kb.forward)}
              {formatKeyLabel(kb.left)}
              {formatKeyLabel(kb.backward)}
              {formatKeyLabel(kb.right)}移動 / マウス視点 / クリック・{formatKeyLabel(kb.fire)} 発砲 /{' '}
              {formatKeyLabel(kb.jump)} ジャンプ / {formatKeyLabel(kb.sprint)} ダッシュ / 1-7・
              {formatKeyLabel(kb.swap)} 武器切替 / {formatKeyLabel(kb.heal)} 回復 /{' '}
              {formatKeyLabel(kb.minimap)} ミニマップ
              <br />
              スマホ: 左スティック移動 / 右ドラッグ視点 / 発砲・ジャンプ・武器切替・回復ボタン
            </p>
          )}

          {overlay.phase === 'pause' && (
            <p className="my-2 max-w-[540px] font-sans text-[15px] leading-[1.7] text-[#ccb]">
              ポーズ中
            </p>
          )}

          {overlay.phase === 'dead' && (
            <p className="my-2 max-w-[540px] font-sans text-[15px] leading-[1.7] text-[#ccb]">
              兵士たちに撃ち倒された…
              <br />
              撃破 {overlay.kills} / {overlay.totalEnemies}　SCORE {overlay.score}
            </p>
          )}

          {overlay.phase === 'win' && (
            <p className="my-2 max-w-[540px] font-sans text-[15px] leading-[1.7] text-[#ccb]">
              ボス撃破！ミッション完了
              <br />
              撃破 {overlay.kills}/{overlay.totalEnemies}　クリアタイム{' '}
              {overlay.timeSec.toFixed(1)} 秒
              <br />
              SCORE {overlay.score}　宝 {overlay.treasures}個
            </p>
          )}

          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-3">
            <div className="hellbound-btn border-2 border-[#d21] px-9 py-2.5 text-[24px] tracking-[0.2em] text-[#fc8]">
              {buttonLabel}
            </div>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2.5">
            {overlay.phase === 'pause' && (
              <button
                type="button"
                onClick={handleRestart}
                className="flex cursor-pointer items-center gap-2 border border-[#844] bg-[#1a0a0a] px-3.5 py-2 font-sans text-xs font-semibold tracking-wider text-[#e8c8b0] transition-colors hover:border-[#d21] hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                最初からやり直す
              </button>
            )}
            <button
              type="button"
              onClick={handleToggleTouchControls}
              className={`flex cursor-pointer items-center gap-1.5 border px-3.5 py-2 font-sans text-xs font-semibold tracking-wider transition-colors ${
                touchEnabled
                  ? 'border-[#fc8] bg-[#3a1a0e] text-[#ffe0a8] hover:bg-[#4e2312] hover:text-white'
                  : 'border-[#655] bg-[#141010] text-[#bba] hover:border-[#fc8] hover:text-white'
              }`}
            >
              <Smartphone className={`h-3.5 w-3.5 ${touchEnabled ? 'text-[#fc8]' : 'text-[#888]'}`} />
              {touchEnabled ? 'スマホ操作 ON' : 'スマホ操作 OFF'}
            </button>
            <button
              type="button"
              onClick={handleToggleSettings}
              className="flex cursor-pointer items-center gap-1.5 border border-[#776] bg-[#161212] px-4 py-2 font-sans text-xs font-semibold tracking-wider text-[#e5dcc8] transition-colors hover:border-[#fc8] hover:text-white"
            >
              <Settings className="h-3.5 w-3.5 text-[#fc8]" />
              SETTINGS
            </button>
            <button
              type="button"
              onClick={handleToggleMute}
              className="flex cursor-pointer items-center gap-1.5 border border-[#655] bg-[#141010] px-3.5 py-2 font-sans text-xs font-semibold tracking-wider text-[#ccb] transition-colors hover:border-[#fc8] hover:text-white"
            >
              {muted ? (
                <>
                  <VolumeX className="h-3.5 w-3.5 text-[#f66]" />
                  SOUND OFF
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5 text-[#fc8]" />
                  SOUND ON
                </>
              )}
            </button>
          </div>

          {settingsOpen && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="mt-3 w-full max-w-[330px] cursor-default border border-[#633] bg-[#000000cc] px-4 py-3 text-left font-sans text-[13px] text-[#ddd]"
            >
              {SLIDERS.map((s) => (
                <label
                  key={s.key}
                  className="my-1.5 flex items-center justify-between gap-2.5"
                >
                  <span className="min-w-[78px] text-[#e5d8c0]">{s.label}</span>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    step={s.step}
                    value={settings[s.key]}
                    onChange={(e) => handleSettingChange(s.key, Number(e.target.value))}
                    className="w-[140px] accent-[#d21]"
                  />
                  <span className="w-[36px] text-right font-mono text-xs text-[#fc8]">
                    {settings[s.key]}
                  </span>
                </label>
              ))}
              <label className="mt-2 flex cursor-pointer items-center justify-between gap-2.5 border-t border-[#322] pt-2">
                <span className="text-[#e5d8c0]">Y軸反転</span>
                <input
                  type="checkbox"
                  checked={Boolean(settings.inv)}
                  onChange={(e) => handleSettingChange('inv', e.target.checked ? 1 : 0)}
                  className="h-4 w-4 accent-[#d21]"
                />
              </label>
              <label className="mt-2 flex cursor-pointer items-center justify-between gap-2.5 border-t border-[#322] pt-2">
                <span className="text-[#e5d8c0]">虹色の血 (ドパガキモード)</span>
                <input
                  type="checkbox"
                  checked={Boolean(settings.rb)}
                  onChange={(e) => handleSettingChange('rb', e.target.checked ? 1 : 0)}
                  className="h-4 w-4 accent-[#d21]"
                />
              </label>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setKeyConfigOpen(true);
                }}
                className="mt-2.5 flex w-full cursor-pointer items-center justify-center gap-1.5 border border-[#854] bg-[#221210] px-3 py-1.5 text-xs font-semibold tracking-wide text-[#fc8] transition-colors hover:border-[#fc8] hover:bg-[#341a16] hover:text-white"
              >
                <Keyboard className="h-3.5 w-3.5" />
                キーコンフィグ (PC操作設定)
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLayoutEditorOpen(true);
                }}
                className="mt-2 flex w-full cursor-pointer items-center justify-center gap-1.5 border border-[#854] bg-[#221210] px-3 py-1.5 text-xs font-semibold tracking-wide text-[#fc8] transition-colors hover:border-[#fc8] hover:bg-[#341a16] hover:text-white"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                ボタン配置・サイズ編集
              </button>
            </div>
          )}
        </div>
      )}

      {layoutEditorOpen && (
        <HudLayoutEditor
          initialLayout={settings.hudLayout}
          onCancel={() => setLayoutEditorOpen(false)}
          onSave={(nextLayout: CustomTouchLayout) => {
            handleSettingChange('hudLayout', nextLayout);
            setLayoutEditorOpen(false);
          }}
        />
      )}

      {keyConfigOpen && (
        <KeyConfigModal
          initialBindings={settings.keyBinds}
          onCaptureChange={handleKeyCaptureChange}
          onCancel={() => setKeyConfigOpen(false)}
          onSave={(nextBinds: KeyBindings) => {
            handleSettingChange('keyBinds', nextBinds);
            setKeyConfigOpen(false);
          }}
        />
      )}
    </div>
  );
}
