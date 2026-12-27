import { useEffect, useRef, useState, useMemo } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  Pause,
  Play,
  Radio,
  SlidersHorizontal,
} from 'lucide-react';
import {
  AlertSeverity,
  PGAAlertEvent,
  PGAAlertThresholds,
} from './SeismicAlertSystem';

export interface PGADataPoint {
  time: string;
  cordilleraOriental: number;
  pacificoCauca: number;
  freqCordillera: number;
  freqPacifico: number;
}

interface PGAMonitorPanelProps {
  onDataUpdate?: (records: PGADataPoint[]) => void;
  thresholds: PGAAlertThresholds;
  onThresholdsChange: (next: PGAAlertThresholds) => void;
  onAlertEvent?: (event: PGAAlertEvent) => void;
}

type ZoneFilter = 'all' | 'cordillera' | 'pacifico';

const PGA_MIN = 0.16;
const PGA_MAX = 0.22;
const MAX_POINTS = 24;
const ALERT_COOLDOWN_MS = 6000;

function clampPGA(val: number): number {
  return +Math.max(PGA_MIN, Math.min(PGA_MAX, val)).toFixed(4);
}

function getZoneSeverity(pga: number, thresholds: PGAAlertThresholds): AlertSeverity | 'normal' {
  if (pga >= thresholds.critical) return 'critical';
  if (pga >= thresholds.warning) return 'warning';
  return 'normal';
}

function generateSample(step: number, timestamp: Date): PGADataPoint {
  const time = timestamp.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  // Coupled harmonic oscillations tuned to 0.1624g - 0.2174g range
  const coWave =
    0.189 +
    Math.sin(step * 0.45) * 0.017 +
    Math.cos(step * 0.19) * 0.008 +
    (Math.random() - 0.5) * 0.007;

  const pcWave =
    0.191 +
    Math.cos(step * 0.38 + 0.9) * 0.018 +
    Math.sin(step * 0.23) * 0.007 +
    (Math.random() - 0.5) * 0.008;

  // Seismic cluster frequency band: 2.93 Hz - 17.99 Hz
  const freqCordillera = +(
    8.6 +
    Math.sin(step * 0.3) * 4.4 +
    Math.random() * 2.2
  ).toFixed(2);
  const freqPacifico = +(
    11.4 +
    Math.cos(step * 0.27) * 4.8 +
    Math.random() * 1.7
  ).toFixed(2);

  return {
    time,
    cordilleraOriental: clampPGA(coWave),
    pacificoCauca: clampPGA(pcWave),
    freqCordillera: Math.max(2.93, Math.min(17.99, freqCordillera)),
    freqPacifico: Math.max(2.93, Math.min(17.99, freqPacifico)),
  };
}

export default function PGAMonitorPanel({
  onDataUpdate,
  thresholds,
  onThresholdsChange,
  onAlertEvent,
}: PGAMonitorPanelProps) {
  const [data, setData] = useState<PGADataPoint[]>(() => {
    const now = Date.now();
    const initial: PGADataPoint[] = [];
    for (let i = MAX_POINTS - 1; i >= 0; i--) {
      initial.push(generateSample(MAX_POINTS - i, new Date(now - i * 1000)));
    }
    return initial;
  });

  const stepRef = useRef<number>(MAX_POINTS + 1);
  const isFirstMountRef = useRef<boolean>(true);
  const lastAlertRef = useRef<Record<string, { timeMs: number; severity: AlertSeverity }>>({});
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [zoneFilter, setZoneFilter] = useState<ZoneFilter>('all');
  const [showThresholdConfig, setShowThresholdConfig] = useState<boolean>(false);

  useEffect(() => {
    onDataUpdate?.(data);
  }, [data, onDataUpdate]);

  useEffect(() => {
    if (isPaused) return;

    const interval = setInterval(() => {
      stepRef.current += 1;
      const point = generateSample(stepRef.current, new Date());
      setData((prev) => [...prev.slice(-(MAX_POINTS - 1)), point]);
    }, 1000);

    return () => clearInterval(interval);
  }, [isPaused]);

  const latest = data[data.length - 1];

  // Emit early-warning alerts when zones cross configured warning/critical thresholds
  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return;
    }
    if (!onAlertEvent || isPaused) return;

    const nowMs = Date.now();
    const checks: Array<{ zone: string; pga: number; freq: number }> = [
      {
        zone: 'Cordillera Oriental',
        pga: latest.cordilleraOriental,
        freq: latest.freqCordillera,
      },
      {
        zone: 'Pacífico-Cauca',
        pga: latest.pacificoCauca,
        freq: latest.freqPacifico,
      },
    ];

    for (const item of checks) {
      const severity = getZoneSeverity(item.pga, thresholds);
      if (severity === 'normal') continue;

      const prev = lastAlertRef.current[item.zone];
      const escalated = prev && prev.severity === 'warning' && severity === 'critical';
      const cooldownPassed = !prev || nowMs - prev.timeMs >= ALERT_COOLDOWN_MS;

      if (escalated || cooldownPassed) {
        lastAlertRef.current[item.zone] = { timeMs: nowMs, severity };
        onAlertEvent({
          id: `${item.zone}-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: latest.time,
          zone: item.zone,
          pga: item.pga,
          frequencyHz: item.freq,
          severity,
          threshold: severity === 'critical' ? thresholds.critical : thresholds.warning,
          actionHint:
            severity === 'critical'
              ? 'Acción inmediata: activar protocolo de ajuste de haz y verificar estabilidad geomecánica en frentes mineros.'
              : 'Monitorear tendencia sísmica y confirmar respuesta en sensores de falla adyacentes.',
          acknowledged: false,
        });
      }
    }
  }, [latest, thresholds, onAlertEvent, isPaused]);

  const stats = useMemo(() => {
    let peakCO = PGA_MIN;
    let peakPC = PGA_MIN;
    for (const d of data) {
      if (d.cordilleraOriental > peakCO) peakCO = d.cordilleraOriental;
      if (d.pacificoCauca > peakPC) peakPC = d.pacificoCauca;
    }
    const coSeverity = getZoneSeverity(latest.cordilleraOriental, thresholds);
    const pcSeverity = getZoneSeverity(latest.pacificoCauca, thresholds);
    const activeSeverity: AlertSeverity | 'normal' =
      zoneFilter === 'cordillera'
        ? coSeverity
        : zoneFilter === 'pacifico'
          ? pcSeverity
          : coSeverity === 'critical' || pcSeverity === 'critical'
            ? 'critical'
            : coSeverity === 'warning' || pcSeverity === 'warning'
              ? 'warning'
              : 'normal';

    return {
      peakCO,
      peakPC,
      coSeverity,
      pcSeverity,
      activeSeverity,
    };
  }, [data, latest, zoneFilter, thresholds]);

  const handleWarningChange = (val: number) => {
    const nextWarning = +Math.min(val, thresholds.critical - 0.004).toFixed(3);
    onThresholdsChange({ ...thresholds, warning: Math.max(0.165, nextWarning) });
  };

  const handleCriticalChange = (val: number) => {
    const nextCritical = +Math.max(val, thresholds.warning + 0.004).toFixed(3);
    onThresholdsChange({ ...thresholds, critical: Math.min(0.219, nextCritical) });
  };

  return (
    <div
      className={`bg-[#111111] border rounded-xl p-3.5 h-full flex flex-col gap-2.5 overflow-hidden transition-colors ${
        stats.activeSeverity === 'critical'
          ? 'border-rose-700/80 shadow-[0_0_24px_rgba(244,63,94,0.12)]'
          : stats.activeSeverity === 'warning'
            ? 'border-amber-700/70'
            : 'border-slate-800'
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[11px] font-semibold tracking-widest text-slate-200 uppercase flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="truncate">PGA Subducción (0.16g–0.22g)</span>
          </h3>
          <p className="text-[10px] text-slate-500 font-mono mt-0.5 truncate">
            Acoplamiento Sísmico · 2.93–17.99 Hz
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowThresholdConfig((v) => !v)}
            title="Configurar umbrales de alerta temprana"
            className={`p-1 rounded border transition-colors cursor-pointer ${
              showThresholdConfig
                ? 'bg-cyan-950 border-cyan-600 text-cyan-300'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-cyan-400 hover:border-cyan-800'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setIsPaused((p) => !p)}
            title={isPaused ? 'Reanudar flujo en tiempo real' : 'Pausar lectura'}
            className="p-1 rounded bg-slate-900 border border-slate-800 text-slate-400 hover:text-cyan-400 hover:border-cyan-800 transition-colors cursor-pointer"
          >
            {isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
          </button>
          <span
            className={`text-[9px] font-mono px-2 py-0.5 rounded border flex items-center gap-1 ${
              stats.activeSeverity === 'critical'
                ? 'bg-rose-950/70 text-rose-300 border-rose-700/80 animate-pulse'
                : stats.activeSeverity === 'warning'
                  ? 'bg-amber-950/60 text-amber-300 border-amber-700/80'
                  : 'bg-cyan-950/50 text-cyan-400 border-cyan-800/60'
            }`}
          >
            {stats.activeSeverity === 'critical' ? (
              <>
                <AlertOctagon className="w-2.5 h-2.5" /> CRÍTICO
              </>
            ) : stats.activeSeverity === 'warning' ? (
              <>
                <AlertTriangle className="w-2.5 h-2.5" /> ALERTA
              </>
            ) : (
              <>
                <Radio className={`w-2.5 h-2.5 ${!isPaused ? 'animate-pulse' : ''}`} />
                {isPaused ? 'PAUSA' : 'VIVO'}
              </>
            )}
          </span>
        </div>
      </div>

      {/* Collapsible Threshold Sliders */}
      {showThresholdConfig && (
        <div className="bg-slate-900/85 border border-slate-800 rounded-lg p-2 grid grid-cols-2 gap-2.5 text-[9.5px] font-mono">
          <div className="flex flex-col gap-0.5">
            <div className="flex justify-between text-amber-300">
              <span>Preventivo</span>
              <span className="tabular-nums">{thresholds.warning.toFixed(3)}g</span>
            </div>
            <input
              type="range"
              min="0.165"
              max="0.215"
              step="0.001"
              value={thresholds.warning}
              onChange={(e) => handleWarningChange(Number(e.target.value))}
              className="w-full accent-amber-500 h-1 bg-slate-800 rounded appearance-none cursor-pointer"
            />
          </div>
          <div className="flex flex-col gap-0.5">
            <div className="flex justify-between text-rose-300">
              <span>Crítico</span>
              <span className="tabular-nums">{thresholds.critical.toFixed(3)}g</span>
            </div>
            <input
              type="range"
              min="0.175"
              max="0.219"
              step="0.001"
              value={thresholds.critical}
              onChange={(e) => handleCriticalChange(Number(e.target.value))}
              className="w-full accent-rose-500 h-1 bg-slate-800 rounded appearance-none cursor-pointer"
            />
          </div>
        </div>
      )}

      {/* Zone Telemetry Summary Cards */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() =>
            setZoneFilter((z) => (z === 'cordillera' ? 'all' : 'cordillera'))
          }
          className={`text-left p-2 rounded-lg border transition-colors cursor-pointer ${
            stats.coSeverity === 'critical'
              ? 'bg-rose-950/35 border-rose-600/80'
              : stats.coSeverity === 'warning'
                ? 'bg-amber-950/25 border-amber-600/70'
                : zoneFilter === 'cordillera'
                  ? 'bg-cyan-950/30 border-cyan-500/60'
                  : 'bg-slate-900/70 border-slate-800/80 hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between text-[10px] text-slate-400 mb-0.5">
            <span className="flex items-center gap-1.5 truncate">
              <span className="w-2 h-2 rounded-full bg-cyan-400 shrink-0" />
              Cordillera Oriental
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-1">
            <span
              className={`text-sm font-mono font-bold tabular-nums ${
                stats.coSeverity === 'critical'
                  ? 'text-rose-400'
                  : stats.coSeverity === 'warning'
                    ? 'text-amber-300'
                    : 'text-slate-100'
              }`}
            >
              {latest.cordilleraOriental.toFixed(4)}g
            </span>
            <span className="text-[9px] font-mono text-slate-500 tabular-nums">
              {latest.freqCordillera.toFixed(1)} Hz
            </span>
          </div>
          <div className="text-[9px] font-mono text-slate-500 mt-0.5">
            Pico: {stats.peakCO.toFixed(4)}g
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setZoneFilter((z) => (z === 'pacifico' ? 'all' : 'pacifico'))
          }
          className={`text-left p-2 rounded-lg border transition-colors cursor-pointer ${
            stats.pcSeverity === 'critical'
              ? 'bg-rose-950/35 border-rose-600/80'
              : stats.pcSeverity === 'warning'
                ? 'bg-amber-950/25 border-amber-600/70'
                : zoneFilter === 'pacifico'
                  ? 'bg-amber-950/30 border-amber-500/60'
                  : 'bg-slate-900/70 border-slate-800/80 hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between text-[10px] text-slate-400 mb-0.5">
            <span className="flex items-center gap-1.5 truncate">
              <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
              Pacífico-Cauca
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-1">
            <span
              className={`text-sm font-mono font-bold tabular-nums ${
                stats.pcSeverity === 'critical'
                  ? 'text-rose-400'
                  : stats.pcSeverity === 'warning'
                    ? 'text-amber-300'
                    : 'text-slate-100'
              }`}
            >
              {latest.pacificoCauca.toFixed(4)}g
            </span>
            <span className="text-[9px] font-mono text-slate-500 tabular-nums">
              {latest.freqPacifico.toFixed(1)} Hz
            </span>
          </div>
          <div className="text-[9px] font-mono text-slate-500 mt-0.5">
            Pico: {stats.peakPC.toFixed(4)}g
          </div>
        </button>
      </div>

      {/* Real-time Recharts Line Graph */}
      <div className="flex-1 min-h-[145px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={data}
            margin={{ top: 8, right: 10, left: -12, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis
              dataKey="time"
              stroke="#64748b"
              fontSize={9}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={30}
            />
            <YAxis
              stroke="#64748b"
              fontSize={9}
              domain={[PGA_MIN, PGA_MAX]}
              ticks={[0.16, 0.17, 0.18, 0.19, 0.20, 0.21, 0.22]}
              tickLine={false}
              tickFormatter={(v: number) => `${v.toFixed(2)}g`}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#0A0A0A',
                border: '1px solid #334155',
                borderRadius: '8px',
                fontSize: '11px',
                fontFamily: 'ui-monospace, monospace',
              }}
              labelStyle={{ color: '#94a3b8', marginBottom: '4px' }}
              formatter={(value: unknown, name: unknown) => {
                const num = typeof value === 'number' ? value : Number(value);
                const label =
                  name === 'cordilleraOriental'
                    ? 'Cordillera Oriental'
                    : 'Pacífico-Cauca';
                return [`${num.toFixed(4)}g`, label];
              }}
            />
            <ReferenceLine
              y={thresholds.warning}
              stroke="#f59e0b"
              strokeDasharray="3 3"
              strokeOpacity={0.85}
              label={{
                value: `${thresholds.warning.toFixed(3)}g`,
                position: 'insideBottomRight',
                fill: '#fbbf24',
                fontSize: 8.5,
                fontFamily: 'ui-monospace, monospace',
              }}
            />
            <ReferenceLine
              y={thresholds.critical}
              stroke="#ef4444"
              strokeDasharray="4 4"
              strokeOpacity={0.9}
              label={{
                value: `${thresholds.critical.toFixed(3)}g`,
                position: 'insideTopRight',
                fill: '#f87171',
                fontSize: 8.5,
                fontFamily: 'ui-monospace, monospace',
              }}
            />
            {(zoneFilter === 'all' || zoneFilter === 'cordillera') && (
              <Line
                type="monotone"
                dataKey="cordilleraOriental"
                name="cordilleraOriental"
                stroke="#06b6d4"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 3.5, fill: '#22d3ee', stroke: '#0A0A0A' }}
                isAnimationActive={false}
              />
            )}
            {(zoneFilter === 'all' || zoneFilter === 'pacifico') && (
              <Line
                type="monotone"
                dataKey="pacificoCauca"
                name="pacificoCauca"
                stroke="#f59e0b"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 3.5, fill: '#fbbf24', stroke: '#0A0A0A' }}
                isAnimationActive={false}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Footer Note */}
      <div className="flex items-center justify-between text-[9px] font-mono text-slate-500 border-t border-slate-800/70 pt-1.5">
        <span>
          Prev. {thresholds.warning.toFixed(3)}g · Crít. {thresholds.critical.toFixed(3)}g
        </span>
        <span className="text-slate-400">
          {zoneFilter === 'all'
            ? 'Ambas zonas'
            : zoneFilter === 'cordillera'
              ? 'Filtro: Cordillera'
              : 'Filtro: Pacífico-Cauca'}
        </span>
      </div>
    </div>
  );
}
