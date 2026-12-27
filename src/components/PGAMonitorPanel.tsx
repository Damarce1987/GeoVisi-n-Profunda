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
import { Activity, AlertTriangle, Pause, Play, Radio } from 'lucide-react';

export interface PGADataPoint {
  time: string;
  cordilleraOriental: number;
  pacificoCauca: number;
  freqCordillera: number;
  freqPacifico: number;
}

interface PGAMonitorPanelProps {
  onDataUpdate?: (records: PGADataPoint[]) => void;
}

type ZoneFilter = 'all' | 'cordillera' | 'pacifico';

const PGA_MIN = 0.16;
const PGA_MAX = 0.22;
const BEAM_STEERING_THRESHOLD = 0.20;
const MAX_POINTS = 24;

function clampPGA(val: number): number {
  return +Math.max(PGA_MIN, Math.min(PGA_MAX, val)).toFixed(4);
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

export default function PGAMonitorPanel({ onDataUpdate }: PGAMonitorPanelProps) {
  const [data, setData] = useState<PGADataPoint[]>(() => {
    const now = Date.now();
    const initial: PGADataPoint[] = [];
    for (let i = MAX_POINTS - 1; i >= 0; i--) {
      initial.push(generateSample(MAX_POINTS - i, new Date(now - i * 1000)));
    }
    return initial;
  });

  const stepRef = useRef<number>(MAX_POINTS + 1);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [zoneFilter, setZoneFilter] = useState<ZoneFilter>('all');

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

  const stats = useMemo(() => {
    let peakCO = PGA_MIN;
    let peakPC = PGA_MIN;
    for (const d of data) {
      if (d.cordilleraOriental > peakCO) peakCO = d.cordilleraOriental;
      if (d.pacificoCauca > peakPC) peakPC = d.pacificoCauca;
    }
    const activePeak =
      zoneFilter === 'cordillera'
        ? latest.cordilleraOriental
        : zoneFilter === 'pacifico'
          ? latest.pacificoCauca
          : Math.max(latest.cordilleraOriental, latest.pacificoCauca);

    return {
      peakCO,
      peakPC,
      activePeak,
      isAlert: activePeak > BEAM_STEERING_THRESHOLD,
    };
  }, [data, latest, zoneFilter]);

  return (
    <div className="bg-[#111111] border border-slate-800 rounded-xl p-3.5 h-full flex flex-col gap-2.5 overflow-hidden">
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
            onClick={() => setIsPaused((p) => !p)}
            title={isPaused ? 'Reanudar flujo en tiempo real' : 'Pausar lectura'}
            className="p-1 rounded bg-slate-900 border border-slate-800 text-slate-400 hover:text-cyan-400 hover:border-cyan-800 transition-colors"
          >
            {isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
          </button>
          <span
            className={`text-[9px] font-mono px-2 py-0.5 rounded border flex items-center gap-1 ${
              stats.isAlert
                ? 'bg-red-950/60 text-red-400 border-red-800/70'
                : 'bg-cyan-950/50 text-cyan-400 border-cyan-800/60'
            }`}
          >
            {stats.isAlert ? (
              <>
                <AlertTriangle className="w-2.5 h-2.5" /> &gt;0.20g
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

      {/* Zone Telemetry Summary Cards */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() =>
            setZoneFilter((z) => (z === 'cordillera' ? 'all' : 'cordillera'))
          }
          className={`text-left p-2 rounded-lg border transition-colors ${
            zoneFilter === 'cordillera'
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
                latest.cordilleraOriental > BEAM_STEERING_THRESHOLD
                  ? 'text-red-400'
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
          className={`text-left p-2 rounded-lg border transition-colors ${
            zoneFilter === 'pacifico'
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
                latest.pacificoCauca > BEAM_STEERING_THRESHOLD
                  ? 'text-red-400'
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
      <div className="flex-1 min-h-[150px]">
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
              y={BEAM_STEERING_THRESHOLD}
              stroke="#ef4444"
              strokeDasharray="4 4"
              strokeOpacity={0.85}
              label={{
                value: '0.20g',
                position: 'insideTopRight',
                fill: '#f87171',
                fontSize: 9,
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
        <span>Umbral ajuste haz (1200 Hz): 0.20g</span>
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
