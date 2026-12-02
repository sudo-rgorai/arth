import { useEffect, useMemo, useRef, useState } from 'react';
import { generateSamplePortfolio } from './data/samplePortfolio';
import { debtsAt, formatCompact, formatINR, formatPct, returnOf, totalsAt } from './data/stats';
import { debug } from './debug';
import { villagerLines } from './game/dialogue';
import { DebtInspector } from './ui/DebtInspector';
import { DialogueBox } from './ui/DialogueBox';
import { GoalInspector } from './ui/GoalInspector';
import { Inspector } from './ui/Inspector';
import { Minimap, type TravelTarget } from './ui/Minimap';
import { TableView } from './ui/TableView';
import { Timeline } from './ui/Timeline';
import { computeLayout } from './world/layout';
import { createPlayerState } from './world/Player';
import { Terrain } from './world/terrain';
import { stormFor } from './world/Weather';
import { World, type WorldMode } from './world/World';

/** Months of history the time slider plays per second. */
const PLAY_SPEED = 2.5;

type View = WorldMode | 'numbers';

export default function App() {
  const portfolio = useMemo(() => generateSamplePortfolio(), []);
  const terrain = useMemo(() => new Terrain(computeLayout(portfolio)), [portfolio]);
  const last = portfolio.months.length - 1;
  const [t, setT] = useState(last);
  const [playing, setPlaying] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [nearId, setNearId] = useState<string | null>(null);
  const [talk, setTalk] = useState<{ id: string; line: number } | null>(null);
  const [view, setView] = useState<View>('overview');
  const [mode, setMode] = useState<WorldMode>('overview');
  const [legendOpen, setLegendOpen] = useState(true);
  const [player] = useState(() => createPlayerState(terrain));
  debug.player = player;
  debug.layout = terrain.layout;
  const raf = useRef(0);

  useEffect(() => {
    if (!playing) return;
    let prev = performance.now();
    const tick = (now: number) => {
      const dt = (now - prev) / 1000;
      prev = now;
      setT((cur) => Math.min(last, cur + dt * PLAY_SPEED));
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, last]);

  useEffect(() => {
    if (playing && t >= last) setPlaying(false);
  }, [playing, t, last]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedId(null);
        setTalk(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const go = (v: View) => {
    setView(v);
    if (v !== 'numbers') {
      setMode(v);
      if (v === 'walk') setLegendOpen(false);
      else setNearId(null);
    }
  };

  const villagers = terrain.layout.villagers;
  const talkingTo = villagers.find((v) => v.id === talk?.id) ?? null;
  const talkLines = talkingTo ? villagerLines(talkingTo, portfolio, t) : [];

  /** E near something, or a click on a villager: talk to villagers, inspect everything else. */
  const interact = (id: string) => {
    const v = villagers.find((x) => x.id === id);
    if (!v) {
      setTalk(null);
      setSelectedId(id);
      return;
    }
    setSelectedId(null);
    const n = villagerLines(v, portfolio, t).length;
    setTalk((cur) => (cur?.id === id ? (cur.line + 1 < n ? { id, line: cur.line + 1 } : null) : { id, line: 0 }));
  };

  // Walking away ends the conversation.
  useEffect(() => {
    if (view === 'walk' && talk && nearId !== talk.id) setTalk(null);
  }, [nearId, talk, view]);

  const travel = (target: TravelTarget) => {
    player.teleport = target;
    go('walk');
  };

  const togglePlay = () => {
    if (!playing && t >= last) setT(0);
    setPlaying((p) => !p);
  };

  const totals = totalsAt(portfolio, t);
  const mkt = portfolio.marketReturn[Math.round(t)];
  const storm = stormFor(mkt);
  const selected = portfolio.holdings.find((h) => h.id === selectedId) ?? null;
  const selectedGoal = portfolio.goals.find((g) => g.id === selectedId) ?? null;
  const selectedDebt = portfolio.debts.find((d) => d.id === selectedId) ?? null;
  const debts = debtsAt(portfolio, t);
  const nearVillager = villagers.find((v) => v.id === nearId) ?? null;
  const nearName =
    portfolio.holdings.find((h) => h.id === nearId)?.name ??
    portfolio.goals.find((g) => g.id === nearId)?.name ??
    portfolio.debts.find((d) => d.id === nearId)?.name ??
    (nearVillager ? `${nearVillager.name}, the ${nearVillager.role}` : null);
  const inWorld = view !== 'numbers';

  return (
    <div className="app">
      <World
        portfolio={portfolio}
        terrain={terrain}
        t={t}
        mode={mode}
        interactive={inWorld}
        selectedId={selectedId}
        nearId={nearId}
        talkingTo={talk?.id ?? null}
        player={player}
        onSelect={(id) => {
          setSelectedId(id);
          if (id) setTalk(null);
        }}
        onNear={setNearId}
        onInteract={interact}
      />

      {view === 'numbers' && (
        <TableView portfolio={portfolio} t={t} onSelect={(id) => { setSelectedId(id); go(mode); }} />
      )}

      <header className="topbar">
        <div className="brand">
          <span className="glyph">अ</span>
          <span className="wordmark">Arth</span>
        </div>
        <span className="pill ghost" title="A made-up sample portfolio, so no real data is shown">
          Ghost mode · sample data
        </span>
        <span className="pill private" title="Arth has no server. Your financial data never leaves this device.">
          🔒 Stays on this device
        </span>
        <div className="spacer" />
        <div className="segmented" role="tablist" aria-label="View">
          <button role="tab" aria-selected={view === 'overview'} onClick={() => go('overview')}>Overview</button>
          <button role="tab" aria-selected={view === 'walk'} onClick={() => go('walk')}>Walk</button>
          <button role="tab" aria-selected={view === 'numbers'} onClick={() => go('numbers')}>Numbers</button>
        </div>
      </header>

      {inWorld && (
        <section className="panel summary" aria-live="polite">
          <div className="eyebrow">Net worth</div>
          <div className="hero">{formatINR(totals.value - debts)}</div>
          <div className="muted balance">
            Own {formatCompact(totals.value)} − owe <span className={debts > 0 ? 'owe' : ''}>{formatCompact(debts)}</span>
          </div>
          <div className="muted">
            Invested {formatCompact(totals.invested)} ·{' '}
            <span className={totals.value >= totals.invested ? 'up' : 'down'}>
              {formatCompact(totals.value - totals.invested)} ({formatPct(returnOf(totals))})
            </span>
          </div>
          <div className="weather">
            <span aria-hidden>{storm > 0.3 ? '⛈' : mkt > 0.02 ? '☀' : '⛅'}</span>
            Market this month {formatPct(mkt)}
            {storm > 0.3 ? ' · storm' : ''}
          </div>
        </section>
      )}

      {selected && inWorld && (
        <Inspector portfolio={portfolio} holding={selected} t={t} onClose={() => setSelectedId(null)} />
      )}
      {selectedDebt && inWorld && (
        <DebtInspector portfolio={portfolio} debt={selectedDebt} t={t} onClose={() => setSelectedId(null)} />
      )}
      {selectedGoal && inWorld && (
        <GoalInspector portfolio={portfolio} goal={selectedGoal} t={t} onClose={() => setSelectedId(null)} />
      )}

      {inWorld && (
        <aside className={`panel legend ${legendOpen ? '' : 'closed'}`}>
          <button className="legend-toggle" onClick={() => setLegendOpen((o) => !o)} aria-expanded={legendOpen}>
            How to read the world {legendOpen ? '▾' : '▸'}
          </button>
          {legendOpen && (
            <ul>
              <li><b>Mountains</b> stocks</li>
              <li><b>Groves</b> mutual funds: the big tree is the fund, each small tree one instalment</li>
              <li><b>Crop fields</b> FDs, ripening toward maturity</li>
              <li><b>Hedged field</b> bonds</li>
              <li><b>Gold pile</b> gold, by the mine</li>
              <li><b>Lake</b> bank savings</li>
              <li><b>Landmarks</b> goals: paved path = progress</li>
              <li><b>Pits</b> loans: depth = still owed, colour = interest rate</li>
              <li><b>Bramble plots</b> credit cards: fence = limit, red thorns = balance carried</li>
              <li className="sep">Height or area = value</li>
              <li><span className="swatch-ring" aria-hidden /> Gold ring = what you put in</li>
              <li><span className="swatch-scale" aria-hidden /> Colour = return (red loss → green gain)</li>
              <li>Motion = volatility · storms = market fell</li>
              <li className="muted">Grass, rocks, bushes, flowers, animals and villagers are just company, not data</li>
            </ul>
          )}
        </aside>
      )}

      {view === 'walk' && (
        <>
          <div className="walk-hint" aria-hidden>
            <kbd>W A S D</kbd> move · <kbd>Shift</kbd> run · <kbd>Space</kbd> jump · drag to look · scroll to zoom
          </div>
          {nearId && nearName && nearId !== selectedId && !talk && (
            <button className="prompt" onClick={() => interact(nearId)}>
              <kbd>E</kbd> {nearVillager ? 'Talk to' : 'Inspect'} {nearName}
            </button>
          )}
        </>
      )}
      {inWorld && talkingTo && (
        <DialogueBox
          villager={talkingTo}
          lines={talkLines}
          index={Math.min(talk!.line, talkLines.length - 1)}
          onNext={() => interact(talkingTo.id)}
          onClose={() => setTalk(null)}
        />
      )}
      {inWorld && <Minimap player={player} terrain={terrain} onTravel={travel} />}

      <Timeline portfolio={portfolio} t={t} playing={playing} onScrub={(v) => { setPlaying(false); setT(v); }} onTogglePlay={togglePlay} />
    </div>
  );
}
