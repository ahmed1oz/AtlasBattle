import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { RollCheckResult } from '../game/types';

interface TacticalRollModalProps {
  check: RollCheckResult | null;
  onDismiss: () => void;
}

const TIER_STYLES: Record<RollCheckResult['tier'], { border: string; text: string; bar: string }> = {
  critical_success: {
    border: 'border-[#F2B84B]',
    text: 'text-[#F6C86B]',
    bar: 'bg-[#F2B84B]',
  },
  success: {
    border: 'border-[#5FA86D]',
    text: 'text-[#87D194]',
    bar: 'bg-[#5FA86D]',
  },
  partial: {
    border: 'border-[#7C8B94]',
    text: 'text-[#C4D0D7]',
    bar: 'bg-[#7C8B94]',
  },
  failure: {
    border: 'border-[#D97458]',
    text: 'text-[#F09278]',
    bar: 'bg-[#D97458]',
  },
  backfire: {
    border: 'border-[#E04D43]',
    text: 'text-[#FF786E]',
    bar: 'bg-[#E04D43]',
  },
};

export const TacticalRollModal: React.FC<TacticalRollModalProps> = ({ check, onDismiss }) => {
  const [displayRoll, setDisplayRoll] = useState<number>(50);
  const [locked, setLocked] = useState<boolean>(false);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  const checkRef = useRef(check);
  checkRef.current = check;
  const checkId = check?.id ?? null;

  useEffect(() => {
    if (!checkId || !checkRef.current) return;
    const targetRoll = checkRef.current.roll;
    setLocked(false);
    const start = performance.now();
    const duration = 560;
    let raf = 0;
    let cancelled = false;

    const tick = (now: number) => {
      if (cancelled) return;
      const elapsed = now - start;
      if (elapsed >= duration) {
        setDisplayRoll(targetRoll);
        setLocked(true);
        return;
      }
      setDisplayRoll(1 + Math.floor(Math.random() * 100));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const timer = window.setTimeout(() => {
      if (!cancelled) onDismissRef.current();
    }, 5200);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [checkId]);

  if (!check) return null;
  const st = TIER_STYLES[check.tier];
  const rollPct = Math.max(0, Math.min(100, displayRoll));

  return (
    <div
      onClick={onDismiss}
      role="status"
      className={`fixed top-24 right-4 z-40 w-[min(92vw,340px)] bg-[#0F1512]/97 border ${st.border} p-3.5 shadow-2xl cursor-pointer select-none`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10px] font-mono text-[#8B9689] tracking-wide truncate">
            {check.subtitle}
          </div>
          <div className="font-display text-base font-bold text-[#E8EDE5] leading-tight truncate">
            {check.title}
          </div>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDismiss();
          }}
          aria-label="Dismiss roll result"
          className="text-[#7D887C] hover:text-white cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Lucky Number Readout + Target */}
      <div className="mt-2.5 flex items-baseline justify-between font-mono">
        <div className="flex items-baseline gap-2">
          <span className={`text-3xl font-bold tabular-nums leading-none ${locked ? st.text : 'text-[#DCE2D8]'}`}>
            {String(displayRoll).padStart(2, '0')}
          </span>
          <span className="text-[11px] text-[#7D887C]">
            need ≤ {check.chance}
          </span>
        </div>
        <span className={`text-xs font-bold tracking-wider ${locked ? st.text : 'text-[#8B9689]'}`}>
          {locked ? check.tierLabel : 'ROLLING...'}
        </span>
      </div>

      {/* Probability Bar with Critical / Success / Backfire Zones */}
      <div className="mt-2 relative h-3 w-full bg-[#1F2421] border border-[#2E3830] overflow-hidden">
        {/* Backfire zone (right edge) */}
        <div
          className="absolute inset-y-0 right-0 bg-[#6B2622]/75"
          style={{ width: `${Math.max(2, 100 - check.backfireThreshold)}%` }}
        />
        {/* Success zone */}
        <div
          className="absolute inset-y-0 left-0 bg-[#2E5937]/90"
          style={{ width: `${check.chance}%` }}
        />
        {/* Critical zone */}
        <div
          className="absolute inset-y-0 left-0 bg-[#B38126]/90"
          style={{ width: `${check.critThreshold}%` }}
        />
        {/* Needle marker for rolled lucky number */}
        <div
          className={`absolute top-0 bottom-0 w-1 ${locked ? 'bg-white shadow-[0_0_8px_#fff]' : 'bg-[#FFE08C]'} transition-[left] duration-75`}
          style={{ left: `calc(${rollPct}% - 2px)` }}
        />
      </div>
      <div className="mt-1 flex justify-between text-[9px] font-mono text-[#7D887C]">
        <span>01 CRIT ≤{check.critThreshold}</span>
        <span>HIT ≤{check.chance}</span>
        <span>FAIL ≥{check.backfireThreshold}</span>
      </div>

      {/* Outcome summary */}
      {locked && (
        <div className="mt-2 text-[11px] text-[#D4DAD1] leading-snug">
          {check.outcomeText}
        </div>
      )}

      {/* Key Factor Breakdown */}
      {check.factors.length > 0 && (
        <div className="mt-2 pt-2 border-t border-[#232C25] flex flex-wrap gap-x-2.5 gap-y-1 font-mono text-[9.5px]">
          {check.factors.slice(0, 6).map((f, i) => (
            <span
              key={`${f.label}_${i}`}
              className={
                f.tone === 'good'
                  ? 'text-[#87D194]'
                  : f.tone === 'bad'
                    ? 'text-[#F09278]'
                    : 'text-[#9BA599]'
              }
            >
              {f.label} {f.tone === 'neutral' ? `${f.value}%` : f.value > 0 ? `+${f.value}%` : `${f.value}%`}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
