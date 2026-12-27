import { useMemo, useState } from 'react';
import {
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  ZAxis,
} from 'recharts';
import { Compass, Cpu, Gauge, Waves, Zap } from 'lucide-react';

export interface TVEIClusterInput {
  id: string;
  name: string;
  faultZone: string;
  metalFamily: string;
  metalsLabel: string;
  alteration: string;
  depthKm: number;
  baseTempC: number;
  thermalGradient: number;
  conductivity: number; // mS/m
  fractureDensity: number; // 0..100
  color: string;
}

export interface TVEITensorMetrics {
  rhoXY: number; // Ω·m
  rhoYX: number; // Ω·m
  rhoMean: number; // Ω·m
  anisotropyLambda: number; // sqrt(max/min)
  phaseDeg: number; // °
  strikeDeg: number; // °
  energyDensityJm3: number; // J/m³
  matrix: number[][]; // 3x3 volumetric energy & impedance tensor
}

export function computeTVEITensor(
  cluster: TVEIClusterInput,
  freqHz: number,
  pga: number
): TVEITensorMetrics {
  // Base resistivity in Ω·m derived from bulk conductivity (σ = 1/ρ)
  const baseRho = 1000 / Math.max(10, cluster.conductivity);
  const seismicDilation = Math.max(0, Math.min(1, (pga - 0.16) / 0.06));
  const freqFactor = 1 + Math.log10(Math.max(0.1, freqHz) / 10) * 0.14;

  // Fluid-filled fracture anisotropy increases with fracture density & seismic dilation
  const anisotropyRatio = 1.18 + (cluster.fractureDensity / 100) * (1.25 + seismicDilation * 0.85);
  const rhoMin = Math.max(3.5, baseRho * freqFactor * (1 - seismicDilation * 0.18));
  const rhoMax = rhoMin * anisotropyRatio;

  const strikeDeg = Math.round(
    (cluster.id.charCodeAt(0) * 19 + cluster.id.charCodeAt(3) * 13 + seismicDilation * 8) % 180
  );
  const strikeRad = (strikeDeg * Math.PI) / 180;

  const rhoXY = +(rhoMin * Math.pow(Math.cos(strikeRad), 2) + rhoMax * Math.pow(Math.sin(strikeRad), 2)).toFixed(2);
  const rhoYX = +(rhoMin * Math.pow(Math.sin(strikeRad), 2) + rhoMax * Math.pow(Math.cos(strikeRad), 2)).toFixed(2);
  const rhoMean = +Math.sqrt(rhoXY * rhoYX).toFixed(2);
  const anisotropyLambda = +Math.sqrt(rhoMax / rhoMin).toFixed(2);

  // Impedance phase shifts toward >45° in conductive hydrothermal alteration zones
  const phaseDeg = +Math.min(
    78,
    Math.max(28, 42 + (cluster.conductivity - 90) * 0.28 + seismicDilation * 6.5)
  ).toFixed(1);

  // Volumetric electromagnetic-seismic energy density proxy (J/m³)
  const energyDensityJm3 = +(
    (cluster.thermalGradient * 0.42 + seismicDilation * 0.95) *
    (cluster.conductivity / 95) *
    (1 + anisotropyLambda * 0.12)
  ).toFixed(2);

  // Symmetric 3x3 Volumetric Energy & Impedance Tensor (normalized display)
  const zxx = +(rhoXY * 0.12).toFixed(2);
  const zyy = +(rhoYX * 0.12).toFixed(2);
  const zzz = +(energyDensityJm3 * 1.45).toFixed(2);
  const zxy = +(Math.sqrt(rhoXY * rhoYX) * 0.18 * Math.sin(phaseDeg * (Math.PI / 180))).toFixed(2);
  const zxz = +(zxy * 0.31 * Math.cos(strikeRad)).toFixed(2);
  const zyz = +(zxy * 0.28 * Math.sin(strikeRad)).toFixed(2);

  return {
    rhoXY,
    rhoYX,
    rhoMean,
    anisotropyLambda,
    phaseDeg,
    strikeDeg,
    energyDensityJm3,
    matrix: [
      [zxx, zxy, zxz],
      [zxy, zyy, zyz],
      [zxz, zyz, zzz],
    ],
  };
}

interface TVEITensorAnalyzerProps {
  clusters: TVEIClusterInput[];
  selectedId: string;
  onSelectCluster: (id: string) => void;
  pgaStress: number;
  freqHz: number;
  onChangeFreqHz: (f: number) => void;
}

export default function TVEITensorAnalyzer({
  clusters,
  selectedId,
  onSelectCluster,
  pgaStress,
  freqHz,
  onChangeFreqHz,
}: TVEITensorAnalyzerProps) {
  const [showOffDiagOnly, setShowOffDiagOnly] = useState(false);

  const computed = useMemo(() => {
    return clusters.map((c) => ({
      cluster: c,
      tensor: computeTVEITensor(c, freqHz, pgaStress),
    }));
  }, [clusters, freqHz, pgaStress]);

  const active = useMemo(() => {
    return computed.find((item) => item.cluster.id === selectedId) || computed[0];
  }, [computed, selectedId]);

  const scatterData = useMemo(
    () =>
      computed.map(({ cluster, tensor }) => ({
        id: cluster.id,
        name: cluster.name,
        metals: cluster.metalsLabel,
        rhoMean: tensor.rhoMean,
        anisotropy: tensor.anisotropyLambda,
        energy: tensor.energyDensityJm3,
        color: cluster.color,
      })),
    [computed]
  );

  const maxCell = useMemo(() => {
    let m = 0.01;
    for (const row of active.tensor.matrix) {
      for (const v of row) {
        if (Math.abs(v) > m) m = Math.abs(v);
      }
    }
    return m;
  }, [active]);

  return (
    <div className="flex flex-col gap-3 flex-1 min-h-0 overflow-y-auto">
      {/* Frequency & Cluster Controls */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {clusters.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelectCluster(c.id)}
              className={`px-2 py-1 rounded text-[10px] font-mono border cursor-pointer transition-colors ${
                c.id === active.cluster.id
                  ? 'bg-cyan-950/80 border-cyan-500 text-cyan-200'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {c.metalFamily} · {c.name.split(' ')[0]}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5 min-w-[210px]">
          <span className="text-[10px] font-mono text-slate-300 flex items-center gap-1 whitespace-nowrap">
            <Waves className="w-3 h-3 text-cyan-400" /> Frec. EM:
          </span>
          <input
            type="range"
            min="0"
            max="3"
            step="0.05"
            value={Math.log10(Math.max(1, freqHz))}
            onChange={(e) => onChangeFreqHz(Math.round(Math.pow(10, Number(e.target.value)) * 10) / 10)}
            className="flex-1 accent-cyan-500 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer"
          />
          <span className="text-[10px] font-mono text-cyan-300 w-14 text-right tabular-nums">
            {freqHz.toFixed(0)} Hz
          </span>
        </div>
      </div>

      {/* Key Tensor KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="bg-[#111111] border border-slate-800 rounded-lg p-2.5">
          <div className="text-[9.5px] font-mono text-slate-400 flex items-center gap-1">
            <Zap className="w-3 h-3 text-cyan-400" /> Resistividad ρ
          </div>
          <div className="text-sm font-mono font-bold text-slate-100 mt-0.5 tabular-nums">
            {active.tensor.rhoMean} Ω·m
          </div>
          <div className="text-[9px] font-mono text-slate-500">
            XY {active.tensor.rhoXY} · YX {active.tensor.rhoYX}
          </div>
        </div>

        <div className="bg-[#111111] border border-slate-800 rounded-lg p-2.5">
          <div className="text-[9.5px] font-mono text-slate-400 flex items-center gap-1">
            <Gauge className="w-3 h-3 text-amber-400" /> Anisotropía (λ)
          </div>
          <div className="text-sm font-mono font-bold text-amber-300 mt-0.5 tabular-nums">
            {active.tensor.anisotropyLambda.toFixed(2)}
          </div>
          <div className="text-[9px] font-mono text-slate-500">
            {active.tensor.anisotropyLambda > 1.55 ? 'Alta fractura conductiva' : 'Fractura moderada'}
          </div>
        </div>

        <div className="bg-[#111111] border border-slate-800 rounded-lg p-2.5">
          <div className="text-[9.5px] font-mono text-slate-400 flex items-center gap-1">
            <Compass className="w-3 h-3 text-emerald-400" /> Azimut / Fase
          </div>
          <div className="text-sm font-mono font-bold text-emerald-300 mt-0.5 tabular-nums">
            {active.tensor.strikeDeg}° · {active.tensor.phaseDeg}°
          </div>
          <div className="text-[9px] font-mono text-slate-500">
            Strike eléctrico / φ_xy
          </div>
        </div>

        <div className="bg-[#111111] border border-slate-800 rounded-lg p-2.5">
          <div className="text-[9.5px] font-mono text-slate-400 flex items-center gap-1">
            <Cpu className="w-3 h-3 text-rose-400" /> Energía Vol. (uE)
          </div>
          <div className="text-sm font-mono font-bold text-rose-300 mt-0.5 tabular-nums">
            {active.tensor.energyDensityJm3} J/m³
          </div>
          <div className="text-[9px] font-mono text-slate-500">
            PGA activo: {pgaStress.toFixed(3)}g
          </div>
        </div>
      </div>

      {/* Main Split: 3x3 Tensor Matrix + Resistivity vs Anisotropy Scatter */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 flex-1 min-h-[210px]">
        {/* 3x3 Volumetric Tensor Matrix */}
        <div className="xl:col-span-5 bg-[#111111] border border-slate-800 rounded-lg p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h4 className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-200">
              Matriz Tensorial TVEI (3×3)
            </h4>
            <button
              type="button"
              onClick={() => setShowOffDiagOnly((v) => !v)}
              className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-cyan-300 cursor-pointer hover:border-cyan-500"
            >
              {showOffDiagOnly ? 'Ver todo' : 'Resaltar acople'}
            </button>
          </div>
          <p className="text-[9.5px] text-slate-400 font-mono">
            {active.cluster.name} · {active.cluster.alteration}
          </p>

          <div className="grid grid-cols-4 gap-1.5 font-mono text-[10px] mt-1 flex-1 content-center">
            <div />
            <div className="text-center text-slate-500">E_x</div>
            <div className="text-center text-slate-500">E_y</div>
            <div className="text-center text-slate-500">E_z</div>
            {['x', 'y', 'z'].map((axis, r) => (
              <div key={axis} className="contents">
                <div className="flex items-center justify-center text-slate-500">J_{axis}</div>
                {active.tensor.matrix[r].map((val, c) => {
                  const isOffDiag = r !== c;
                  const intensity = Math.min(1, Math.abs(val) / maxCell);
                  const dimmed = showOffDiagOnly && !isOffDiag;
                  return (
                    <div
                      key={`${r}-${c}`}
                      style={{
                        backgroundColor: isOffDiag
                          ? `rgba(6, 182, 212, ${0.12 + intensity * 0.42})`
                          : `rgba(245, 158, 11, ${0.1 + intensity * 0.3})`,
                      }}
                      className={`rounded border px-2 py-2.5 text-center tabular-nums transition-opacity ${
                        isOffDiag ? 'border-cyan-700/60 text-cyan-100' : 'border-amber-700/40 text-amber-100'
                      } ${dimmed ? 'opacity-30' : 'opacity-100'}`}
                    >
                      <div className="text-[8px] opacity-65 mb-0.5">
                        Z_{axis}
                        {['x', 'y', 'z'][c]}
                      </div>
                      <div className="font-semibold text-[11px]">{val.toFixed(2)}</div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

          <div className="text-[9px] font-mono text-slate-500 flex justify-between border-t border-slate-800/80 pt-1.5">
            <span>Diagonal: impedancia base</span>
            <span className="text-cyan-400">Off-diag: acople anisotrópico</span>
          </div>
        </div>

        {/* Correlation Scatter Plot: Resistivity vs EM Anisotropy */}
        <div className="xl:col-span-7 bg-[#111111] border border-slate-800 rounded-lg p-3 flex flex-col gap-1.5 min-h-[210px]">
          <div className="flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wider text-slate-200">
            <span>Correlación Resistividad (Ω·m) vs. Anisotropía EM (λ)</span>
            <span className="text-[9px] font-mono text-slate-500 font-normal">
              Tamaño ∝ Energía Vol.
            </span>
          </div>
          <div className="flex-1 min-h-[160px]">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 16, left: -10, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  type="number"
                  dataKey="rhoMean"
                  name="Resistividad"
                  unit=" Ω·m"
                  stroke="#64748b"
                  fontSize={9}
                  tickLine={false}
                />
                <YAxis
                  type="number"
                  dataKey="anisotropy"
                  name="Anisotropía λ"
                  stroke="#64748b"
                  fontSize={9}
                  tickLine={false}
                  domain={['auto', 'auto']}
                />
                <ZAxis type="number" dataKey="energy" range={[90, 320]} name="Energía" unit=" J/m³" />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3', stroke: '#334155' }}
                  contentStyle={{
                    backgroundColor: '#0A0A0A',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                    fontSize: '11px',
                    fontFamily: 'ui-monospace, monospace',
                  }}
                  formatter={(value: unknown, name: unknown) => {
                    const label = String(name);
                    if (label === 'Resistividad') return [`${value} Ω·m`, label];
                    if (label === 'Anisotropía λ') return [String(value), label];
                    return [`${value} J/m³`, label];
                  }}
                  labelFormatter={(_, payload) => {
                    const p = payload?.[0]?.payload;
                    return p ? `${p.name} (${p.metals})` : '';
                  }}
                />
                <Scatter
                  data={scatterData}
                  onClick={(entry) => {
                    if (entry?.id) onSelectCluster(String(entry.id));
                  }}
                  className="cursor-pointer"
                >
                  {scatterData.map((d) => (
                    <Cell
                      key={d.id}
                      fill={d.color}
                      stroke={d.id === active.cluster.id ? '#22d3ee' : '#020617'}
                      strokeWidth={d.id === active.cluster.id ? 2.5 : 1}
                    />
                  ))}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          <div className="text-[9px] font-mono text-slate-500">
            Baja resistividad (&lt;12 Ω·m) + alta anisotropía (λ &gt;1.55) sugiere vetas hidrotermales con fluidos salinos/sulfuros. Modelo conceptual de referencia.
          </div>
        </div>
      </div>
    </div>
  );
}
