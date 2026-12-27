import { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  CartesianGrid,
} from 'recharts';
import {
  Activity,
  Cpu,
  Flame,
  GitPullRequest,
  Layers,
  MapPin,
  SlidersHorizontal,
  Sparkles,
  Thermometer,
  Zap,
} from 'lucide-react';
import TVEITensorAnalyzer, { computeTVEITensor } from './TVEITensorAnalyzer';
import GerritAuditPanel from './GerritAuditPanel';

export type MetalFamily = 'all' | 'Au-Ag' | 'Cu-Mo' | 'Pb-Zn' | 'Li-Fe';
type ExplorerSubTab = 'section' | 'tensor' | 'audit';

interface VeinCluster {
  id: string;
  name: string;
  faultZone: string;
  metalFamily: Exclude<MetalFamily, 'all'>;
  metalsLabel: string;
  alteration: string;
  depthKm: number;
  baseTempC: number;
  thermalGradient: number; // °C/m
  conductivity: number; // mS/m
  fractureDensity: number; // 0..100
  x: number; // SVG coords 0..640
  y: number; // SVG coords 0..270
  color: string;
  mechanism: string;
}

const VEIN_CLUSTERS: VeinCluster[] = [
  {
    id: 'co-01',
    name: 'Nudo Aurífero Oriental',
    faultZone: 'Cordillera Oriental (Inversa)',
    metalFamily: 'Au-Ag',
    metalsLabel: 'Au · Ag · As',
    alteration: 'Fílica (Cuarzo-Sericita)',
    depthKm: 1.4,
    baseTempC: 268,
    thermalGradient: 2.1,
    conductivity: 118,
    fractureDensity: 84,
    x: 162,
    y: 120,
    color: '#fbbf24',
    mechanism: 'Caída brusca de presión (ebullición) en splay tensional durante pulsos sísmicos.',
  },
  {
    id: 'pc-02',
    name: 'Pull-Apart Pacífico-Cauca',
    faultZone: 'Zona Extensional Pacífico-Cauca',
    metalFamily: 'Au-Ag',
    metalsLabel: 'Au · Ag · Te',
    alteration: 'Argílica Avanzada',
    depthKm: 0.9,
    baseTempC: 235,
    thermalGradient: 2.3,
    conductivity: 132,
    fractureDensity: 93,
    x: 344,
    y: 96,
    color: '#f59e0b',
    mechanism: 'Dilatación en escalón extensional (jog) que succiona fluidos ricos en sílice y oro.',
  },
  {
    id: 'b4-03',
    name: 'Anomalía Bloque 4',
    faultZone: 'Falla Transversal Bloque 4',
    metalFamily: 'Li-Fe',
    metalsLabel: 'Li · Fe (Hematita)',
    alteration: 'Silicificación / Óxidos Fe',
    depthKm: 1.8,
    baseTempC: 312,
    thermalGradient: 2.4,
    conductivity: 140,
    fractureDensity: 88,
    x: 474,
    y: 132,
    color: '#22d3ee',
    mechanism: 'Calentamiento óhmico y ascenso de salmueras/fluidos profundos con alta conductividad.',
  },
  {
    id: 'gl-04',
    name: 'Stockwork Profundo',
    faultZone: 'Intersección Gondwana-Lemuria',
    metalFamily: 'Cu-Mo',
    metalsLabel: 'Cu · Mo · Au',
    alteration: 'Potásica (Feldespato-K / Biotita)',
    depthKm: 2.6,
    baseTempC: 384,
    thermalGradient: 2.5,
    conductivity: 146,
    fractureDensity: 79,
    x: 300,
    y: 198,
    color: '#fb923c',
    mechanism: 'Intersección estructural profunda sobre cámara magmática alimentando enjambre de vetillas.',
  },
  {
    id: 'co-05',
    name: 'Borde Polimetálico Norte',
    faultZone: 'Cordillera Oriental (Cabalgamiento)',
    metalFamily: 'Pb-Zn',
    metalsLabel: 'Pb · Zn · Ag',
    alteration: 'Propilítica (Clorita-Epidota)',
    depthKm: 1.1,
    baseTempC: 215,
    thermalGradient: 1.7,
    conductivity: 94,
    fractureDensity: 67,
    x: 112,
    y: 162,
    color: '#a78bfa',
    mechanism: 'Precipitación periférica por enfriamiento y mezcla con aguas meteóricas en fracturas.',
  },
  {
    id: 'pc-06',
    name: 'Brecha Hidrotermal Sur',
    faultZone: 'Falla de Cizalla Pacífico-Cauca',
    metalFamily: 'Cu-Mo',
    metalsLabel: 'Cu · FeS₂ · Zn',
    alteration: 'Fílica-Propilítica',
    depthKm: 2.2,
    baseTempC: 342,
    thermalGradient: 2.2,
    conductivity: 128,
    fractureDensity: 81,
    x: 422,
    y: 190,
    color: '#f97316',
    mechanism: 'Válvula de falla (Sibson): sellado mineral cíclico seguido de hidrofracturamiento.',
  },
];

function computeTVEI(cluster: VeinCluster, pga: number) {
  // Normalize physical inputs to 0-100 scale
  const normThermal = Math.min(100, (cluster.thermalGradient / 2.6) * 100);
  const normCond = Math.min(100, (cluster.conductivity / 150) * 100);
  // PGA range 0.16g - 0.22g drives seismic dilation factor
  const seismicBoost = Math.max(0, Math.min(1, (pga - 0.16) / 0.06));
  const normSeismic = 45 + seismicBoost * 55;
  const normFracture = Math.min(100, cluster.fractureDensity * (0.85 + seismicBoost * 0.22));

  const score = Math.round(
    0.3 * normThermal + 0.25 * normCond + 0.25 * normSeismic + 0.2 * normFracture
  );

  return {
    score: Math.max(0, Math.min(100, score)),
    normThermal: Math.round(normThermal),
    normCond: Math.round(normCond),
    normSeismic: Math.round(normSeismic),
    normFracture: Math.round(normFracture),
  };
}

export default function FaultVeinExplorer() {
  const [subTab, setSubTab] = useState<ExplorerSubTab>('section');
  const [metalFilter, setMetalFilter] = useState<MetalFamily>('all');
  const [selectedId, setSelectedId] = useState<string>('b4-03');
  const [pgaStress, setPgaStress] = useState<number>(0.195);
  const [freqHz, setFreqHz] = useState<number>(18);
  const [showFaults, setShowFaults] = useState<boolean>(true);
  const [showFluidFlow, setShowFluidFlow] = useState<boolean>(true);
  const [showAlteration, setShowAlteration] = useState<boolean>(true);

  const enrichedClusters = useMemo(() => {
    return VEIN_CLUSTERS.map((c) => {
      const tvei = computeTVEI(c, pgaStress);
      return { ...c, tvei };
    }).sort((a, b) => b.tvei.score - a.tvei.score);
  }, [pgaStress]);

  const visibleClusters = useMemo(() => {
    if (metalFilter === 'all') return enrichedClusters;
    return enrichedClusters.filter((c) => c.metalFamily === metalFilter);
  }, [enrichedClusters, metalFilter]);

  const selectedCluster = useMemo(() => {
    return (
      enrichedClusters.find((c) => c.id === selectedId) ||
      visibleClusters[0] ||
      enrichedClusters[0]
    );
  }, [enrichedClusters, visibleClusters, selectedId]);

  const selectedTensor = useMemo(
    () => computeTVEITensor(selectedCluster, freqHz, pgaStress),
    [selectedCluster, freqHz, pgaStress]
  );

  const dilationFactor = (pgaStress - 0.16) / 0.06; // 0..1
  const animDuration = `${(3.8 - dilationFactor * 1.9).toFixed(2)}s`;

  const chartData = useMemo(
    () =>
      visibleClusters.map((c) => ({
        id: c.id,
        name: c.name.split(' ')[0] + ' ' + (c.name.split(' ')[1]?.slice(0, 4) || ''),
        fullName: c.name,
        tvei: c.tvei.score,
        color: c.color,
      })),
    [visibleClusters]
  );

  return (
    <div className="bg-slate-950 rounded-xl border border-slate-800 p-3.5 h-full flex flex-col gap-3 overflow-y-auto">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2 shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-semibold tracking-wide text-slate-100 uppercase">
              Fallas, Vetas y Tensor Volumétrico de Energía e Impedancia (TVEI)
            </h3>
          </div>
          <p className="text-[10.5px] text-slate-400 font-mono mt-0.5">
            Válvula de Falla (Sibson) · Resistividad / Anisotropía EM · Auditoría Gerrit-IA
          </p>
        </div>
        <div className="flex items-center gap-1 bg-slate-900/90 border border-slate-800 rounded-lg p-0.5">
          <button
            type="button"
            onClick={() => setSubTab('section')}
            className={`px-2 py-1 rounded text-[10px] font-mono cursor-pointer transition-colors ${
              subTab === 'section'
                ? 'bg-cyan-950 text-cyan-300 border border-cyan-700/70'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            Sección y Clústeres
          </button>
          <button
            type="button"
            onClick={() => setSubTab('tensor')}
            className={`flex items-center gap-1 px-2 py-1 rounded text-[10px] font-mono cursor-pointer transition-colors ${
              subTab === 'tensor'
                ? 'bg-cyan-950 text-cyan-300 border border-cyan-700/70'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <Cpu className="w-3 h-3" /> Tensor TVEI
          </button>
          <button
            type="button"
            onClick={() => setSubTab('audit')}
            className={`flex items-center gap-1 px-2 py-1 rounded text-[10px] font-mono cursor-pointer transition-colors ${
              subTab === 'audit'
                ? 'bg-cyan-950 text-cyan-300 border border-cyan-700/70'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <GitPullRequest className="w-3 h-3" /> Gerrit-IA
          </button>
        </div>
      </div>

      {subTab === 'tensor' && (
        <TVEITensorAnalyzer
          clusters={enrichedClusters}
          selectedId={selectedCluster.id}
          onSelectCluster={setSelectedId}
          pgaStress={pgaStress}
          freqHz={freqHz}
          onChangeFreqHz={setFreqHz}
        />
      )}

      {subTab === 'audit' && (
        <GerritAuditPanel
          cluster={selectedCluster}
          tensor={selectedTensor}
          pgaStress={pgaStress}
          freqHz={freqHz}
        />
      )}

      {subTab === 'section' && (
      <>

      {/* Interactive Controls Bar */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-2.5 bg-slate-900/60 border border-slate-800/80 rounded-lg p-2.5 shrink-0">
        {/* Metal filter */}
        <div className="xl:col-span-5 flex flex-wrap items-center gap-1.5">
          {(['all', 'Au-Ag', 'Cu-Mo', 'Pb-Zn', 'Li-Fe'] as MetalFamily[]).map((fam) => (
            <button
              key={fam}
              type="button"
              onClick={() => setMetalFilter(fam)}
              className={`px-2 py-1 rounded text-[10px] font-mono border transition-colors cursor-pointer ${
                metalFilter === fam
                  ? 'bg-cyan-950/80 border-cyan-500 text-cyan-200'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
              }`}
            >
              {fam === 'all' ? 'Todos' : fam}
            </button>
          ))}
        </div>

        {/* Layer toggles */}
        <div className="xl:col-span-3 flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setShowFaults((v) => !v)}
            className={`px-2 py-1 rounded text-[10px] font-mono border cursor-pointer transition-colors ${
              showFaults
                ? 'bg-rose-950/50 border-rose-700/80 text-rose-300'
                : 'bg-slate-950 border-slate-800 text-slate-500'
            }`}
          >
            Fallas
          </button>
          <button
            type="button"
            onClick={() => setShowFluidFlow((v) => !v)}
            className={`px-2 py-1 rounded text-[10px] font-mono border cursor-pointer transition-colors ${
              showFluidFlow
                ? 'bg-cyan-950/50 border-cyan-700/80 text-cyan-300'
                : 'bg-slate-950 border-slate-800 text-slate-500'
            }`}
          >
            Flujo
          </button>
          <button
            type="button"
            onClick={() => setShowAlteration((v) => !v)}
            className={`px-2 py-1 rounded text-[10px] font-mono border cursor-pointer transition-colors ${
              showAlteration
                ? 'bg-amber-950/50 border-amber-700/80 text-amber-300'
                : 'bg-slate-950 border-slate-800 text-slate-500'
            }`}
          >
            Alteración
          </button>
        </div>

        {/* PGA stress slider */}
        <div className="xl:col-span-4 flex flex-col justify-center gap-0.5">
          <div className="flex justify-between text-[10px] font-mono text-slate-300">
            <span className="flex items-center gap-1">
              <SlidersHorizontal className="w-3 h-3 text-cyan-400" /> Estrés Sísmico (PGA)
            </span>
            <span className={pgaStress > 0.2 ? 'text-red-400 font-semibold' : 'text-cyan-400'}>
              {pgaStress.toFixed(3)}g
            </span>
          </div>
          <input
            type="range"
            min="0.16"
            max="0.22"
            step="0.002"
            value={pgaStress}
            onChange={(e) => setPgaStress(Number(e.target.value))}
            className="w-full accent-cyan-500 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer"
          />
        </div>
      </div>

      {/* Structural Cross-Section SVG Map */}
      <div className="relative rounded-lg border border-slate-800 bg-[#07090d] overflow-hidden min-h-[230px] shrink-0">
        <svg viewBox="0 0 640 270" className="w-full h-[250px] block">
          <defs>
            <linearGradient id="crustGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0f172a" />
              <stop offset="35%" stopColor="#111827" />
              <stop offset="72%" stopColor="#1c1917" />
              <stop offset="100%" stopColor="#291210" />
            </linearGradient>
            <radialGradient id="magmaGlow" cx="50%" cy="100%" r="55%">
              <stop offset="0%" stopColor="rgba(249, 115, 22, 0.55)" />
              <stop offset="55%" stopColor="rgba(234, 88, 12, 0.18)" />
              <stop offset="100%" stopColor="rgba(15, 23, 42, 0)" />
            </radialGradient>
            <radialGradient id="altHaloCyan" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(34, 211, 238, 0.35)" />
              <stop offset="100%" stopColor="rgba(34, 211, 238, 0)" />
            </radialGradient>
            <radialGradient id="altHaloAmber" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(245, 158, 11, 0.35)" />
              <stop offset="100%" stopColor="rgba(245, 158, 11, 0)" />
            </radialGradient>
            <radialGradient id="altHaloViolet" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(167, 139, 250, 0.32)" />
              <stop offset="100%" stopColor="rgba(167, 139, 250, 0)" />
            </radialGradient>
          </defs>

          {/* Lithological layers */}
          <rect x="0" y="0" width="640" height="270" fill="url(#crustGrad)" />
          <path d="M0 44 Q180 34 320 42 T640 38 L640 270 L0 270 Z" fill="rgba(15,23,42,0.75)" />
          <path d="M0 98 Q210 88 380 102 T640 94" stroke="#1e293b" strokeWidth="1" fill="none" strokeDasharray="4 4" />
          <path d="M0 162 Q190 152 360 166 T640 158" stroke="#1e293b" strokeWidth="1" fill="none" strokeDasharray="4 4" />
          <path d="M0 218 Q260 208 420 222 T640 214" stroke="#334155" strokeWidth="1" fill="none" />

          {/* Magmatic heat source */}
          <ellipse cx="340" cy="272" rx={220 + dilationFactor * 35} ry="74" fill="url(#magmaGlow)" />
          <text x="268" y="259" fill="#fdba74" fontSize="9" fontFamily="ui-monospace, monospace" opacity="0.85">
            Fuente Magmática / Fluido Profundo (&gt;380°C)
          </text>

          {/* Depth scale */}
          <g fill="#64748b" fontSize="8.5" fontFamily="ui-monospace, monospace">
            <text x="10" y="48">0.0 km</text>
            <text x="10" y="102">1.0 km</text>
            <text x="10" y="164">2.0 km</text>
            <text x="10" y="220">3.0 km</text>
          </g>

          {/* Hydrothermal alteration halos */}
          {showAlteration &&
            visibleClusters.map((c) => (
              <circle
                key={`halo-${c.id}`}
                cx={c.x}
                cy={c.y}
                r={36 + dilationFactor * 16}
                fill={
                  c.metalFamily === 'Li-Fe'
                    ? 'url(#altHaloCyan)'
                    : c.metalFamily === 'Pb-Zn'
                      ? 'url(#altHaloViolet)'
                      : 'url(#altHaloAmber)'
                }
              />
            ))}

          {/* Fault network */}
          {showFaults && (
            <g strokeLinecap="round" fill="none">
              {/* Cordillera Oriental fault */}
              <path
                d="M90 250 L112 162 L162 120 L218 42"
                stroke="#f43f5e"
                strokeWidth={2.2 + dilationFactor * 1.4}
                opacity="0.8"
              />
              {/* Secondary splay */}
              <path
                d="M162 120 L132 42"
                stroke="#fb7185"
                strokeWidth={1.3 + dilationFactor * 0.8}
                strokeDasharray="5 3"
                opacity="0.7"
              />
              {/* Gondwana-Lemuria deep conduit */}
              <path
                d="M312 252 L300 198 L344 96 L388 40"
                stroke="#f43f5e"
                strokeWidth={2.5 + dilationFactor * 1.8}
                opacity="0.85"
              />
              {/* Pacífico-Cauca pull-apart jog */}
              <path
                d="M286 96 L344 96 L372 40"
                stroke="#f59e0b"
                strokeWidth={1.6 + dilationFactor * 1.1}
                opacity="0.8"
              />
              {/* Bloque 4 transversal fault */}
              <path
                d="M422 252 L422 190 L474 132 L528 38"
                stroke="#06b6d4"
                strokeWidth={2.2 + dilationFactor * 1.4}
                opacity="0.85"
              />
              {/* Connecting transfer fault */}
              <path
                d="M300 198 L422 190"
                stroke="#fb923c"
                strokeWidth={1.5 + dilationFactor}
                strokeDasharray="6 3"
                opacity="0.7"
              />
            </g>
          )}

          {/* Animated hydrothermal fluid migration vectors */}
          {showFluidFlow && (
            <g fill="none" strokeLinecap="round">
              <path
                d="M90 250 L112 162 L162 120 L218 42"
                stroke="#fde047"
                strokeWidth="1.5"
                strokeDasharray="6 18"
                opacity="0.9"
              >
                <animate
                  attributeName="stroke-dashoffset"
                  from="0"
                  to="-96"
                  dur={animDuration}
                  repeatCount="indefinite"
                />
              </path>
              <path
                d="M312 252 L300 198 L344 96 L388 40"
                stroke="#22d3ee"
                strokeWidth="2"
                strokeDasharray="8 16"
                opacity="0.95"
              >
                <animate
                  attributeName="stroke-dashoffset"
                  from="0"
                  to="-96"
                  dur={animDuration}
                  repeatCount="indefinite"
                />
              </path>
              <path
                d="M422 252 L422 190 L474 132 L528 38"
                stroke="#67e8f9"
                strokeWidth="1.8"
                strokeDasharray="7 17"
                opacity="0.95"
              >
                <animate
                  attributeName="stroke-dashoffset"
                  from="0"
                  to="-96"
                  dur={animDuration}
                  repeatCount="indefinite"
                />
              </path>
            </g>
          )}

          {/* Zone Labels */}
          <g fill="#94a3b8" fontSize="9" fontFamily="ui-monospace, monospace">
            <text x="115" y="28">Cordillera Oriental</text>
            <text x="298" y="28">Pacífico-Cauca</text>
            <text x="478" y="28">Bloque 4 (Li/Fe)</text>
          </g>

          {/* Interactive Hydrothermal Vein Cluster Nodes */}
          {visibleClusters.map((c) => {
            const isSelected = selectedCluster?.id === c.id;
            const r = 7 + (c.tvei.score / 100) * 5;
            return (
              <g
                key={c.id}
                onClick={() => setSelectedId(c.id)}
                className="cursor-pointer"
              >
                {isSelected && (
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={r + 6}
                    fill="none"
                    stroke="#22d3ee"
                    strokeWidth="1.5"
                    strokeDasharray="3 2"
                  />
                )}
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={r}
                  fill={c.color}
                  fillOpacity="0.9"
                  stroke="#020617"
                  strokeWidth="2"
                />
                <text
                  x={c.x}
                  y={c.y + 3}
                  textAnchor="middle"
                  fill="#020617"
                  fontSize="8"
                  fontWeight="bold"
                  fontFamily="ui-monospace, monospace"
                >
                  {c.tvei.score}
                </text>
                <text
                  x={c.x}
                  y={c.y - r - 5}
                  textAnchor="middle"
                  fill="#e2e8f0"
                  fontSize="8.5"
                  fontFamily="ui-monospace, monospace"
                >
                  {c.metalFamily}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Legend overlay */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-t border-slate-800/80 bg-slate-950/90 text-[9.5px] font-mono text-slate-400">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-0.5 bg-rose-500 inline-block" /> Falla sísmica
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-0.5 bg-cyan-400 inline-block" /> Flujo hidrotermal
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-400 inline-block" /> Au-Ag
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-orange-400 inline-block" /> Cu-Mo
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-cyan-400 inline-block" /> Li-Fe
            </span>
          </div>
          <span className="text-slate-500">Clic en un clúster para inspeccionar</span>
        </div>
      </div>

      {/* Bottom Split: Selected Cluster Inspector + TVEI Bar Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 flex-1 min-h-[160px]">
        {/* Selected Cluster Detail Card */}
        <div className="xl:col-span-6 bg-[#111111] border border-slate-800 rounded-lg p-3 flex flex-col justify-between gap-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] font-mono text-cyan-400 uppercase">
                <MapPin className="w-3 h-3 shrink-0" />
                <span className="truncate">{selectedCluster.faultZone}</span>
              </div>
              <h4 className="text-sm font-semibold text-slate-100 truncate">
                {selectedCluster.name}
              </h4>
              <p className="text-[10.5px] text-slate-400 font-mono">
                {selectedCluster.metalsLabel} · Alteración: {selectedCluster.alteration}
              </p>
            </div>
            <div className="text-right shrink-0 bg-cyan-950/50 border border-cyan-800/80 px-2.5 py-1 rounded">
              <div className="text-[9px] font-mono text-cyan-300">TVEI</div>
              <div className="text-base font-mono font-bold text-cyan-300 leading-none">
                {selectedCluster.tvei.score}
              </div>
            </div>
          </div>

          <p className="text-[10.5px] text-slate-300 leading-snug">
            {selectedCluster.mechanism}
          </p>

          {/* Compact TVEI sub-indicators */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[9.5px] font-mono">
            <div className="bg-slate-900/80 border border-slate-800 rounded px-2 py-1">
              <div className="text-slate-400 flex items-center gap-1">
                <Thermometer className="w-2.5 h-2.5 text-orange-400" /> Grad. Térm.
              </div>
              <div className="text-slate-100 font-semibold">+{selectedCluster.thermalGradient} °C/m</div>
            </div>
            <div className="bg-slate-900/80 border border-slate-800 rounded px-2 py-1">
              <div className="text-slate-400 flex items-center gap-1">
                <Zap className="w-2.5 h-2.5 text-cyan-400" /> Conduct.
              </div>
              <div className="text-slate-100 font-semibold">{selectedCluster.conductivity} mS/m</div>
            </div>
            <div className="bg-slate-900/80 border border-slate-800 rounded px-2 py-1">
              <div className="text-slate-400 flex items-center gap-1">
                <Layers className="w-2.5 h-2.5 text-slate-300" /> Prof.
              </div>
              <div className="text-slate-100 font-semibold">{selectedCluster.depthKm} km</div>
            </div>
            <div className="bg-slate-900/80 border border-slate-800 rounded px-2 py-1">
              <div className="text-slate-400 flex items-center gap-1">
                <Flame className="w-2.5 h-2.5 text-rose-400" /> Temp.
              </div>
              <div className="text-slate-100 font-semibold">{selectedCluster.baseTempC} °C</div>
            </div>
          </div>
        </div>

        {/* TVEI Ranking Bar Chart */}
        <div className="xl:col-span-6 bg-[#111111] border border-slate-800 rounded-lg p-3 flex flex-col gap-1.5 min-h-[155px]">
          <div className="flex items-center justify-between text-[10.5px] font-semibold tracking-wider text-slate-300 uppercase">
            <span className="flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-cyan-400" /> Ranking TVEI por Clúster (0–100)
            </span>
            <span className="text-[9px] font-mono text-slate-500 font-normal">
              30% T · 25% C · 25% PGA · 20% Frac.
            </span>
          </div>
          <div className="flex-1 min-h-[115px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 6, right: 8, left: -22, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                <XAxis dataKey="name" stroke="#64748b" fontSize={9} tickLine={false} />
                <YAxis stroke="#64748b" fontSize={9} domain={[0, 100]} tickLine={false} />
                <Tooltip
                  cursor={{ fill: 'rgba(148,163,184,0.08)' }}
                  contentStyle={{
                    backgroundColor: '#0A0A0A',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                    fontSize: '11px',
                    fontFamily: 'ui-monospace, monospace',
                  }}
                  formatter={(value: unknown) => [`${value} / 100`, 'TVEI']}
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.fullName || ''
                  }
                />
                <Bar
                  dataKey="tvei"
                  radius={[4, 4, 0, 0]}
                  onClick={(entry) => {
                    if (entry?.id) setSelectedId(String(entry.id));
                  }}
                  className="cursor-pointer"
                >
                  {chartData.map((entry) => (
                    <Cell
                      key={`cell-${entry.id}`}
                      fill={entry.color}
                      fillOpacity={selectedCluster?.id === entry.id ? 1 : 0.6}
                      stroke={selectedCluster?.id === entry.id ? '#22d3ee' : 'none'}
                      strokeWidth={selectedCluster?.id === entry.id ? 1.5 : 0}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      </>
      )}
    </div>
  );
}
