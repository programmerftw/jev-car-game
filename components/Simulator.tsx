'use client';
import dynamic from 'next/dynamic';
import { Component, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import {
  Activity, ArrowDown, ArrowUp, ArrowUpLeft, ArrowUpRight, Camera, CarFront,
  ChevronDown, CircleHelp, Clock3, Eye, EyeOff, History, MapPin, Maximize,
  Minimize, MoveUp, Pause, Play, RotateCcw, Settings2, ShieldCheck, Waves, X,
} from 'lucide-react';
import { initializeRapier } from '@/engine/physics/PhysicsWorld';
import { SimulationManager } from '@/engine/simulation/SimulationManager';
import { bottleneckPosition } from '@/engine/traffic/TrafficSimulation';
import { roadCenter } from '@/engine/world/RoadNetwork';
import { DENSITIES, DENSITY_CONFIG, ROAD, type Density } from '@/config/simulation';
import type { Action, Snapshot } from '@/types/simulation';
import type { CameraMode } from './game/GameCanvas';

const GameCanvas = dynamic(() => import('./game/GameCanvas'), { ssr: false });
const actions = {
  ACCELERATE: ['Accelerate', ArrowUp], MAINTAIN: ['Maintain speed', MoveUp],
  BRAKE: ['Brake', ArrowDown], CHANGE_LANE_LEFT: ['Change lane left', ArrowUpLeft],
  CHANGE_LANE_RIGHT: ['Change lane right', ArrowUpRight],
} as const satisfies Record<Action, [string, typeof ArrowUp]>;
const time = (seconds: number) => `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`;
const pct = (fraction: number) => `${Math.round(fraction * 100)}%`;

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <div className="loading">
      <h2>3D rendering unavailable</h2><p>Enable hardware acceleration and reload the simulation.</p>
      <button onClick={() => location.reload()}>Reload</button>
    </div> : this.props.children;
  }
}

export default function Simulator() {
  const [engine, setEngine] = useState<SimulationManager | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true, simulation: SimulationManager | undefined;
    initializeRapier().then(() => {
      if (alive) { simulation = new SimulationManager(); setEngine(simulation); }
    }).catch(() => setError('Physics could not start. Reload with WebAssembly enabled.'));
    return () => { alive = false; simulation?.dispose(); };
  }, []);
  return engine ? <Dashboard engine={engine} /> : <div className="loading"><Activity />{error || 'Preparing the drive…'}</div>;
}

type LiveProps = { engine: SimulationManager; s: Snapshot };

function RoadAhead({ engine, s }: LiveProps) {
  const ego = engine.physics.state;
  const barrier = bottleneckPosition(ego.s) - ego.s;
  const closure = s.density === 'bottleneck' && barrier >= 0 && barrier < s.signalDistance;
  return <section className="road">
    <div>
      <h2>Road ahead</h2>
      <p><i className={`dot ${closure ? 'amber' : s.signal}`} />
        {closure ? 'Lane closure' : s.signal === 'red' ? 'Red light' : 'Green light'}
        <b>{Math.round(closure ? barrier : s.signalDistance)} m</b>
      </p>
      <p><CarFront size={15} />Front gap<b>{s.frontGap == null ? 'Clear' : `${Math.max(0, Math.round(s.frontGap))} m`}</b></p>
    </div>
    <svg className="map" viewBox="0 0 84 110" role="img" aria-label="Traffic within 90 metres">
      <path d="M6 0v110M78 0v110" stroke="#56606a" />
      <path d="M30 0v110M54 0v110" stroke="#77808b" strokeDasharray="5 6" />
      {s.signalDistance < 90 && <path d={`M6 ${90 - s.signalDistance}h72`} stroke={s.signal === 'red' ? '#ff846e' : '#7eeabc'} strokeWidth="2" />}
      {s.density === 'bottleneck' && <rect x="54" width="24" y={90 - barrier} height="3" fill="#ffb860" />}
      {engine.traffic.vehicles.filter(v => Math.abs(v.s - ego.s) < 90).map(v =>
        <rect key={v.id} x={37 + (v.x - roadCenter(v.s)) * 24 / ROAD.laneWidth}
          y={90 - (v.s - ego.s) - v.length} width="10" height={v.length * 2} rx="3" fill="#939fae" />)}
      <rect x={36 + (ego.x - roadCenter(ego.s)) * 24 / ROAD.laneWidth} y="81" width="12" height="17" rx="4" fill="var(--accent)" />
    </svg>
  </section>;
}

function Monitor({ engine, s }: LiveProps) {
  const latest = s.decisions[0];
  const connected = s.connection === 'connected';
  const failed = s.connection === 'disconnected' || s.connection === 'retrying';
  const waiting = s.running && s.connection === 'idle' && s.retryIn > 1;
  const status = connected ? 'Jev connected' : failed ? 'Jev disconnected' : waiting ? `Retry in ${s.retryIn}s` : s.running ? 'Connecting to Jev' : 'Standby';
  const [label, Icon] = latest ? actions[latest.action] : ['Awaiting decision', Activity] as const;
  return <aside className="monitor" aria-label="Jev monitoring dashboard">
    <section className="decision">
      <div className="section-heading"><h2>System One</h2>
        <span className="connection" data-testid="connection" title={latest?.model}>
          <i className={`dot ${connected ? 'green' : failed ? 'amber' : ''}`} />{status}
        </span>
      </div>
      {s.error && <div className="error" role="alert">{s.error}
        <button onClick={() => engine.retry()} disabled={s.retryIn > 0}>{s.retryIn ? `Retrying in ${s.retryIn}s` : 'Retry connection'}</button>
      </div>}
      <div className={`action ${latest && !latest.accepted ? 'rejected' : ''}`}>
        <span><Icon size={23} /></span>
        <div><small>{latest && !latest.accepted ? 'Decision rejected' : 'Latest decision'}</small><h3>{label}</h3></div>
      </div>
      <div className="confidence">Confidence<b>{latest ? pct(latest.confidence) : '—'}</b></div>
      <div className="track"><div style={{ width: pct(s.confidence ?? 0) }} /></div>
      <div className="metrics">
        <div>Latency<b>{s.latencyMs == null ? '—' : `${s.latencyMs} ms`}</b></div>
        <div>Decisions<b data-testid="decision-count">{s.decisionCount}</b></div>
        <div>Rejected<b>{s.rejectedCount}</b></div>
      </div>
    </section>
    <RoadAhead engine={engine} s={s} />
    <section className="history">
      <h2>Decision log</h2>
      {latest ? <ol aria-label="Recent Jev decisions">
        {s.decisions.map(d => {
          const [action, Symbol] = actions[d.action];
          return <li key={d.id} className={d.accepted ? '' : 'rejected'} title={d.stateSummary}>
            <Symbol size={16} /><div>{action}{!d.accepted && <small>{d.reason}</small>}</div>
            <span>{pct(d.confidence)}</span><time>{time(d.time)}</time>
          </li>;
        })}
      </ol> : <div className="empty"><History size={23} />
        <p>{s.running ? 'Waiting for a response from Jev…' : 'Start the simulation to see Jev’s decisions here.'}</p>
      </div>}
    </section>
    <div className="safety" role="status"><ShieldCheck size={17} />
      {s.running ? s.safety ?? 'Safety checks active' : s.time ? 'Simulation paused' : 'Safety checks ready'}
    </div>
  </aside>;
}

function Controls({ engine, s }: LiveProps) {
  return <div className="controls">
    <button className="primary" data-testid="play-pause" onClick={() => s.running ? engine.pause() : engine.start()}>
      {s.running ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
      {s.running ? 'Pause' : s.time > 0 ? 'Resume' : 'Start'} simulation
    </button>
    <button className="icon" aria-label="Restart simulation" title="Restart simulation" onClick={() => engine.restart()}><RotateCcw size={18} /></button>
    <label className="select scenario"><CarFront size={17} />
      <select aria-label="Traffic scenario" value={s.density} onChange={e => engine.setDensity(e.target.value as Density)}>
        {DENSITIES.map(d => <option key={d} value={d}>{DENSITY_CONFIG[d].label}</option>)}
      </select><ChevronDown size={14} />
    </label>
    <div className="rates" role="group" aria-label="Simulation speed">
      {[0.5, 1, 2].map(v => <button key={v} aria-pressed={s.simSpeed === v} onClick={() => engine.setSpeed(v)} aria-label={`Simulation speed ${v}x`}>{v}×</button>)}
    </div>
    <button className="wave" onClick={() => engine.brakeWave()} disabled={!s.running} title="Slow traffic ahead for 10 simulated seconds" aria-label="Brake wave">
      <Waves size={17} /><span>Brake wave</span>
    </button>
  </div>;
}

function Dashboard({ engine }: { engine: SimulationManager }) {
  const s = useSyncExternalStore(engine.subscribe, engine.getSnapshot, engine.getSnapshot);
  const [camera, setCamera] = useState<CameraMode>('chase');
  const [quality, setQuality] = useState<'high' | 'low'>('high');
  const [hud, showHud] = useState(true);
  const [full, setFull] = useState(false);
  const help = useRef<HTMLDialogElement>(null), settings = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const pause = () => { if (document.hidden && engine.running) engine.pause(); };
    const fullscreen = () => setFull(!!document.fullscreenElement);
    const keys = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat || help.current?.open || settings.current?.open ||
        (event.target instanceof HTMLElement && event.target.closest('input,button,select,a'))) return;
      event.preventDefault();
      if (engine.running) engine.pause(); else engine.start();
    };
    document.addEventListener('visibilitychange', pause);
    document.addEventListener('fullscreenchange', fullscreen);
    window.addEventListener('keydown', keys);
    return () => {
      document.removeEventListener('visibilitychange', pause);
      document.removeEventListener('fullscreenchange', fullscreen);
      window.removeEventListener('keydown', keys);
    };
  }, [engine]);
  return <main className={full ? 'fullscreen' : ''}>
    <header>
      <h1><svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="var(--accent)" /><path d="M5 24 13 8h2L12 24zm22 0L19 8h-2l3 16z" fill="#14171b" /></svg>Jev Drive</h1>
      <span className="subhead">Autonomous simulator</span>
      <button className="help" aria-label="How it works" onClick={() => help.current?.showModal()}><CircleHelp size={17} /><span>How it works</span></button>
      <button className="icon" aria-label="Simulation settings" title="Simulation settings" onClick={() => settings.current?.showModal()}><Settings2 size={19} /></button>
    </header>
    <div className="workspace">
      <section className="viewport" aria-label="Simulation viewport">
        <SceneBoundary><GameCanvas engine={engine} cameraMode={camera} quality={quality} /></SceneBoundary>
        {hud && <>
          <div className="place glass"><MapPin size={15} /><span>Marina Boulevard</span><time data-testid="sim-time"><Clock3 size={13} />{time(s.time)}</time></div>
          <div className="speed">
            <div data-testid="speed">{Math.round(s.speed * 3.6)}<span>km/h</span></div>
            <div className="ticks">{Array.from({ length: 24 }, (_, i) => <i key={i} className={i < s.speed * 3.6 / 2.5 ? 'lit' : ''} />)}</div>
          </div>
          <div className="trip"><div>Distance<b>{s.distance < 1000 ? `${Math.floor(s.distance)} m` : `${(s.distance / 1000).toFixed(2)} km`}</b></div>
            <div>Lane<b>{s.lane + 1} <span>/ 3</span></b></div></div>
        </>}
        <div className="tools glass">
          <label className="select"><Camera size={16} />
            <select aria-label="Camera mode" value={camera} onChange={e => setCamera(e.target.value as CameraMode)}>
              <option value="chase">Chase</option><option value="aerial">Aerial</option><option value="hood">Driver</option>
            </select><ChevronDown size={13} />
          </label>
          <button aria-label="Toggle dashboard overlays" aria-pressed={hud} title="Toggle overlays" onClick={() => showHud(!hud)}>{hud ? <Eye size={16} /> : <EyeOff size={16} />}</button>
          <button aria-label="Fullscreen" title="Fullscreen" onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen();
            else if (document.fullscreenEnabled) void document.documentElement.requestFullscreen();
            else setFull(!full);
          }}>{full ? <Minimize size={16} /> : <Maximize size={16} />}</button>
        </div>
      </section>
      <Controls engine={engine} s={s} />
      <Monitor engine={engine} s={s} />
    </div>
    <dialog ref={settings} aria-label="Simulation settings">
      <button className="close icon" aria-label="Close settings" onClick={() => settings.current?.close()}><X size={18} /></button>
      <h2>Simulation settings</h2>
      <label>Graphics quality<select aria-label="Graphics quality" value={quality} onChange={e => setQuality(e.target.value as 'high' | 'low')}>
        <option value="high">High · shadows</option><option value="low">Performance</option>
      </select></label>
      <p>{s.trafficCount} vehicles · Seed {s.seed} · {Math.round(s.fps)} FPS</p>
      <p>Collisions: {s.collisions} · Acceleration: {s.acceleration.toFixed(1)} m/s²</p>
      <p>Last safety check: {s.interventions[0]?.reason ?? 'No interventions'}</p>
    </dialog>
    <dialog ref={help} aria-label="How Jev Drive works">
      <button className="close icon" aria-label="Close explanation" onClick={() => help.current?.close()}><X size={18} /></button>
      <h2>How Jev Drive works</h2>
      <p>Jev’s <a href="https://docs.typesafe.ai/introduction" target="_blank" rel="noreferrer">System One</a> chooses whether to accelerate, hold speed, brake or change lanes. The log shows its choices, including any rejected by local safety checks.</p>
      <p>Physics runs at 60 Hz in simulation time. The car checks gaps and stop lines between decisions, limits speed to 60 km/h and stops if the connection drops.</p>
      <p>Press Space to play or pause. Changing traffic restarts the route. Brake wave slows vehicles ahead for 10 simulated seconds.</p>
    </dialog>
  </main>;
}
