'use client';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Component, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpRight, CarFront, Check, ChevronDown, CircleHelp, Clock3, Eye, Gauge, Layers3, Maximize2, Pause, Play, Radio, RotateCcw, Settings2, ShieldCheck, Signal, TriangleAlert, Waves, X, Zap } from 'lucide-react';
import { initializeRapier } from '@/engine/physics/PhysicsWorld';
import { SimulationManager } from '@/engine/simulation/SimulationManager';
import { DENSITIES, DENSITY_CONFIG, type Density } from '@/config/simulation';
import type { Action } from '@/types/simulation';
import type { CameraMode } from './game/GameCanvas';
const GameCanvas = dynamic(() => import('./game/GameCanvas'), { ssr: false });
const names: Record<Action, string> = { ACCELERATE: 'Accelerate', MAINTAIN: 'Maintain speed', BRAKE: 'Brake', CHANGE_LANE_LEFT: 'Change lane left', CHANGE_LANE_RIGHT: 'Change lane right' };
const time = (seconds: number) => `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`;
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <div className="load-screen"><TriangleAlert /><h2>3D rendering is unavailable</h2><p>Enable hardware acceleration in a desktop browser, then reload.</p><button onClick={() => location.reload()}>Reload simulation</button></div> : this.props.children; }
}
export default function Simulator() {
  const [engine, setEngine] = useState<SimulationManager | null>(null), [error, setError] = useState('');
  useEffect(() => {
    let alive = true, simulation: SimulationManager | undefined;
    initializeRapier().then(() => { if (alive) { simulation = new SimulationManager(); setEngine(simulation); } }).catch(() => setError('The physics engine could not initialize. Reload in a browser with WebAssembly support.'));
    return () => { alive = false; simulation?.dispose(); };
  }, []);
  return engine ? <Dashboard engine={engine} /> : <div className="load-screen"><div className="brand-mark">j<span>·</span></div><h1>Preparing your city</h1><p>{error || 'Initializing vehicle dynamics and traffic…'}</p><div className="loading-bar" /></div>;
}
function Dashboard({ engine }: { engine: SimulationManager }) {
  const s = useSyncExternalStore(engine.subscribe, engine.getSnapshot, engine.getSnapshot);
  const [camera, setCamera] = useState<CameraMode>('chase'), [quality, setQuality] = useState<'high' | 'low'>('high'), [showHUD, setShowHUD] = useState(true), [help, setHelp] = useState(false), [settings, setSettings] = useState(false);
  const connected = s.connection === 'connected', failed = s.connection === 'disconnected' || s.connection === 'retrying';
  const status = connected ? 'Jev connected' : failed ? 'Jev disconnected' : s.connection === 'connecting' ? 'Connecting to Jev' : s.running ? 'Awaiting Jev' : 'Ready to connect';
  const latest = s.decisions[0];
  useEffect(() => {
    const pause = () => { if (document.hidden && engine.running) engine.pause(); };
    const keys = (event: KeyboardEvent) => { if (event.code === 'Space' && !(event.target instanceof HTMLInputElement) && !(event.target instanceof HTMLSelectElement) && !(event.target instanceof HTMLButtonElement)) { event.preventDefault(); if (engine.running) engine.pause(); else engine.start(); } };
    document.addEventListener('visibilitychange', pause); window.addEventListener('keydown', keys);
    return () => { document.removeEventListener('visibilitychange', pause); window.removeEventListener('keydown', keys); };
  }, [engine]);
  return <main className="app-shell">
    <header className="topbar">
      <Link className="brand" href="/" aria-label="Jev Drive home"><span className="brand-mark">j<span>·</span></span><span>jev<span className="brand-light">drive</span><small>AUTONOMOUS CITY</small></span></Link>
      <nav aria-label="Main navigation"><span className="nav-active"><span className="status-dot" /> Live simulation</span><button onClick={() => setHelp(true)}>How it works <ArrowUpRight size={13} /></button></nav>
      <div className="top-right"><span className="version">SYSTEM ONE / 01</span><a href="https://docs.typesafe.ai/introduction" target="_blank" rel="noreferrer">Powered by <b>TypeSafe</b> <ArrowUpRight size={13} /></a></div>
    </header>
    <div className="workspace">
      <section className="viewport" aria-label="Simulation viewport">
        <SceneBoundary><GameCanvas engine={engine} cameraMode={camera} quality={quality} /></SceneBoundary>
        <div className="scene-vignette" />
        <div className="scene-heading"><div className="eyebrow"><span className="live-square" /> NORTH DISTRICT <span className="divider">/</span> URBAN SANDBOX</div><h1>A city in motion.<br /><span>A mind at the wheel.</span></h1><p>One autonomous vehicle. A world of decisions.</p></div>
        <div className="scene-badges"><span className="glass-pill"><span className={`status-dot ${s.running ? '' : 'muted'}`} />{s.running ? 'SIMULATION LIVE' : s.time > 0 ? 'PAUSED' : 'READY TO DRIVE'}</span><span className="glass-pill scene-fps">{Math.round(s.fps)} FPS</span></div>
        {showHUD && <>
          <div className="location-label"><span className="location-line" /><div><b>JEV–01</b><span>Autonomous vehicle</span></div><span className="ego-chip">EGO</span></div>
          <div className="speed-hud"><div className="speed-value" data-testid="speed">{Math.round(s.speed * 3.6)}<span>km/h</span></div><div className="speed-scale">{Array.from({ length: 25 }, (_, i) => <i key={i} className={i < s.speed * 3.6 / 2.5 ? 'filled' : ''} />)}</div><div className="speed-details"><span><Gauge size={13} /> LIMIT 60</span><span>{s.acceleration > 0 ? '+' : ''}{s.acceleration.toFixed(1)} m/s²</span></div></div>
          <div className="route-card"><div className="route-title"><span><Layers3 size={14} /> LOCAL TRAFFIC</span><span>150 m</span></div><svg viewBox="0 0 140 125" aria-label="Nearby traffic map"><rect x="27" y="0" width="86" height="125" rx="4" fill="#ffffff08" /><path d="M55 0v125M84 0v125" stroke="#ffffff30" strokeDasharray="5 6" /><path d="M28 0v125M112 0v125" stroke="#d1e9e04d" />{engine.traffic.vehicles.filter(v => Math.abs(v.s - engine.physics.state.s) < 100).map(v => <rect key={v.id} x={34 + v.lane * 29} y={95 - (v.s - engine.physics.state.s) * 0.8} width="13" height={v.length * 1.5} rx="3" fill="#c3c9c7" opacity="0.65" />)}<rect x={34 + s.lane * 29} y="95" width="13" height="10" rx="3" fill="#b4efd8" /><circle cx={40 + s.lane * 29} cy="99" r="13" fill="none" stroke="#b4efd8" opacity="0.3" /></svg><div className="route-footer"><span className="status-dot" />{s.frontGap === null ? 'Clear road ahead' : `${s.frontGap.toFixed(0)} m following gap`}</div></div>
          <div className="drive-stats"><div><span>LANE</span><b>{s.lane + 1}<small> / 3</small></b></div><div><span>DISTANCE</span><b>{s.distance < 1000 ? Math.floor(s.distance) : (s.distance / 1000).toFixed(2)}<small> {s.distance < 1000 ? 'm' : 'km'}</small></b></div><div><span>ELAPSED</span><b data-testid="sim-time">{time(s.time)}</b></div><div><span>COLLISIONS</span><b className={s.collisions ? 'danger-text' : 'mint-text'}>{s.collisions.toString().padStart(2, '0')}</b></div></div>
        </>}
        <div className={`safety-banner ${failed ? 'warning' : ''}`} role="status"><ShieldCheck size={15} /><span>{s.safety ?? (s.running ? 'Safety envelope active' : 'Start the simulation to connect to Jev')}</span></div>
        <div className="view-tools"><button title="Toggle dashboard overlays" aria-label="Toggle dashboard overlays" onClick={() => setShowHUD(!showHUD)}><Eye size={16} /></button><button title="Fullscreen" aria-label="Fullscreen" onClick={() => { if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => {}); else void document.exitFullscreen(); }}><Maximize2 size={16} /></button></div>
      </section>
      <aside className="monitor" aria-label="Jev monitoring dashboard">
        <div className="monitor-title"><div><span className="eyebrow">THE DRIVER</span><h2>Jev intelligence <span className="ai-chip">AI</span></h2></div><Radio size={21} className="mint-text" /></div>
        <div className={`connection-box ${failed ? 'failed' : ''}`} data-testid="connection"><span className={`status-dot ${connected ? '' : failed ? 'error' : 'muted'}`} /><div><b>{status}</b><small>{connected ? latest?.model ?? 'TypeSafe System One' : failed ? 'Local safety is holding the vehicle' : 'Real decisions · 1 second cadence'}</small></div>{connected && <Check size={15} />}</div>
        {s.error && <div className="api-error" role="alert"><span>{s.error}</span><button onClick={() => engine.retry()}>Retry connection</button></div>}
        <div className="decision-section"><div className="panel-label">CURRENT ACTION <span>{s.running && connected ? 'LIVE' : '—'}</span></div><div className="current-action"><span className="action-icon">{s.action === 'BRAKE' ? <ArrowDown size={23} /> : s.action?.includes('LANE') ? <ArrowUpRight size={23} /> : <ArrowUp size={23} />}</span><div><h3>{s.action ? names[s.action] : 'Awaiting decision'}</h3><p>{connected ? 'Selected by Jev · checked locally' : 'Vehicle safely held until Jev responds'}</p></div></div><div className="confidence-row"><span>Model confidence</span><b>{s.confidence === null ? '—' : `${Math.round(s.confidence * 100)}%`}</b></div><div className="confidence-track"><span style={{ width: `${(s.confidence ?? 0) * 100}%` }} /></div>
          <div className="decision-metrics"><div><span>LATENCY</span><strong>{s.latencyMs ?? '—'}<small> ms</small></strong></div><div><span>DECISIONS</span><strong data-testid="decision-count">{s.decisionCount}</strong></div><div><span>REJECTED</span><strong>{s.rejectedCount}</strong></div></div>
        </div>
        <div className="history-section"><div className="panel-label">DECISION STREAM <span className="history-count">{s.decisions.length}</span></div><div className="decision-list" aria-label="Recent Jev decisions">{s.decisions.length ? s.decisions.slice(0, 9).map(d => <div className={`decision-row ${d.accepted ? '' : 'rejected'}`} key={d.id}><span className="decision-symbol">{d.accepted ? <Check size={13} /> : <X size={13} />}</span><div><b>{names[d.action]}</b><span title={d.stateSummary}>{d.accepted ? `${d.latencyMs} ms · ${Math.round(d.confidence * 100)}% confidence` : d.reason}</span></div><time>{time(d.time)}</time></div>) : <div className="empty-stream"><Signal size={26} /><p>The next move starts here.</p><span>Start driving to see real Jev decisions<br />arrive in the stream.</span></div>}</div></div>
        <div className="safety-section"><ShieldCheck size={18} /><div><b>Safety, always on.</b><p>Local braking and collision checks run at 60 Hz, independently of Jev.</p><span>{s.interventions[0] ? s.interventions[0].reason : 'No safety interventions'}</span></div></div>
        <div className="monitor-footer"><span className="status-dot" /> JEV IS THE ONLY AI DRIVER <CircleHelp size={13} /></div>
      </aside>
    </div>
    <footer className="control-bar">
      <div className="play-controls"><button className={`primary-button ${s.running ? 'is-running' : ''}`} onClick={() => s.running ? engine.pause() : engine.start()} data-testid="play-pause">{s.running ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}{s.running ? 'Pause simulation' : s.time > 0 ? 'Resume simulation' : 'Start simulation'}</button><button className="icon-button restart-button" aria-label="Restart simulation" title="Restart simulation" onClick={() => engine.restart()}><RotateCcw size={17} /></button></div>
      <span className="control-divider" />
      <label className="select-control"><span><CarFront size={13} /> TRAFFIC SCENARIO</span><div><select aria-label="Traffic scenario" value={s.density} onChange={e => engine.setDensity(e.target.value as Density)}>{DENSITIES.map(d => <option key={d} value={d}>{DENSITY_CONFIG[d].label}</option>)}</select><ChevronDown size={13} /></div></label>
      <label className="select-control camera-control"><span><Eye size={13} /> CAMERA</span><div><select aria-label="Camera mode" value={camera} onChange={e => setCamera(e.target.value as CameraMode)}><option value="chase">Chase camera</option><option value="aerial">Aerial view</option><option value="hood">Driver view</option></select><ChevronDown size={13} /></div></label>
      <div className="speed-control"><span><Clock3 size={13} /> SIM SPEED</span><div>{[0.5, 1, 2].map(v => <button key={v} className={s.simSpeed === v ? 'selected' : ''} onClick={() => engine.setSpeed(v)} aria-label={`Simulation speed ${v}x`}>{v}×</button>)}</div></div>
      <button className="wave-button" onClick={() => engine.brakeWave()} disabled={!s.running}><Waves size={16} /> Brake wave</button>
      <button className="icon-button" aria-label="Simulation settings" onClick={() => setSettings(!settings)}><Settings2 size={18} /></button>
    </footer>
    <div className="bottom-note"><span><span className="tiny-square" /> DETERMINISTIC WORLD. INTELLIGENT DRIVER.</span><span>{s.trafficCount} vehicles <i /> Seed {s.seed} <i /> Fixed 60 Hz physics</span></div>
    {settings && <div className="settings-popover"><div className="panel-label">RENDER SETTINGS<button aria-label="Close settings" onClick={() => setSettings(false)}><X size={15} /></button></div><label>Graphics quality<select aria-label="Graphics quality" value={quality} onChange={e => setQuality(e.target.value as 'high' | 'low')}><option value="high">High · shadows</option><option value="low">Performance</option></select></label><p>Traffic presets restart the seeded world. Switching tabs pauses the simulation.</p></div>}
    {help && <div className="modal-backdrop" onClick={() => setHelp(false)}><section className="help-modal" role="dialog" aria-modal="true" aria-label="How Jev Drive works" onClick={e => e.stopPropagation()}><button className="close-modal" aria-label="Close explanation" onClick={() => setHelp(false)}><X size={20} /></button><span className="eyebrow">INSIDE THE SIMULATION</span><h2>A decision every second.<br />Physics every frame.</h2><div className="explain-step"><Radio /><div><h3>Jev chooses the next move</h3><p>Compact traffic telemetry goes to TypeSafe’s real System One API. One Choice question selects acceleration, maintaining speed, braking, or a lane change.</p></div></div><div className="explain-step"><ShieldCheck /><div><h3>Safety checks the decision</h3><p>Fresh front and rear gaps, signal state, road boundaries, and response age are checked locally. Disconnection triggers a controlled stop.</p></div></div><div className="explain-step"><Zap /><div><h3>Forces make the car move</h3><p>Tire forces, steering, drag, braking, and suspension act on a Rapier rigid body. Surrounding drivers use deterministic car-following and lane-changing algorithms.</p></div></div><button className="primary-button" onClick={() => setHelp(false)}>Back to the city <ArrowUpRight size={16} /></button></section></div>}
  </main>;
}
