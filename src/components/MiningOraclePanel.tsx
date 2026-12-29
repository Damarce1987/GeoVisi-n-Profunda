import { useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  GitBranch,
  Globe,
  History,
  Loader2,
  Scale,
  Search,
  ShieldCheck,
} from 'lucide-react';
import OracleDecisionPipeline from './OracleDecisionPipeline';

interface OracleSource {
  title: string;
  url: string;
}

interface OfficialPortal {
  name: string;
  url: string;
}

interface OracleResult {
  mineral: string;
  registry: string;
  region: string;
  query: string;
  consultedAt: string;
  report: string;
  sources: OracleSource[];
  officialPortals: OfficialPortal[];
}

const MINERAL_PRESETS = [
  { label: 'Litio (Li)', registry: 'ANM', note: 'Mineral estratégico · SGC/ANM' },
  { label: 'Oro Carlin (Au)', registry: 'RUCOM', note: 'Diseminado · control RUCOM' },
  { label: 'Esmeraldas (Berilo)', registry: 'RUCOM', note: 'Cordillera Oriental · ANM/RUCOM' },
  { label: 'Cobre / Molibdeno (Cu-Mo)', registry: 'ANM', note: 'Pórfidos / vetas hidrotermales' },
  { label: 'Tierras Raras (REE)', registry: 'ANM', note: 'Minerales tecnológicos estratégicos' },
  { label: 'Metales RAEE (Minería Urbana)', registry: 'ANLA/RAEE', note: 'Au, Ag, Cu, Li, Co, tierras raras' },
];

const REGISTRY_OPTIONS = ['TODOS', 'ANM', 'RUCOM', 'SGC', 'ANLA/RAEE'];

const REGION_OPTIONS = [
  'Colombia (Nacional)',
  'Cordillera Oriental / Boyacá',
  'Pacífico-Cauca',
  'Antioquia',
  'Chocó',
  'Norte de Santander',
  'Tolima / Huila',
];

const DEFAULT_PORTALS: OfficialPortal[] = [
  { name: 'ANM — Portal Oficial', url: 'https://www.anm.gov.co' },
  { name: 'ANM — AnnA Minería', url: 'https://annamineria.anm.gov.co' },
  {
    name: 'RUCOM — Comercializadores (ANM)',
    url: 'https://www.anm.gov.co/registro-unico-de-comercializadores-de-minerales',
  },
  { name: 'SGC — Servicio Geológico', url: 'https://www2.sgc.gov.co' },
  { name: 'ANLA — Gestión RAEE', url: 'https://www.anla.gov.co' },
  { name: 'ALS Global — Laboratorios', url: 'https://www.alsglobal.com' },
];

function safeHref(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '#';
  } catch {
    return '#';
  }
}

export default function MiningOraclePanel() {
  const [activeTab, setActiveTab] = useState<'oracle' | 'pipeline'>('oracle');
  const [mineral, setMineral] = useState<string>('Litio (Li)');
  const [registry, setRegistry] = useState<string>('TODOS');
  const [region, setRegion] = useState<string>('Colombia (Nacional)');
  const [query, setQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OracleResult | null>(null);
  const [history, setHistory] = useState<OracleResult[]>([]);

  const handleConsult = async (override?: {
    mineral?: string;
    registry?: string;
    query?: string;
  }) => {
    const m = override?.mineral ?? mineral;
    const r = override?.registry ?? registry;
    const q = override?.query ?? query;

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/oracles/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mineral: m, registry: r, region, query: q }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'No se pudo consultar el oráculo geominero.');
        setResult(null);
      } else {
        const oracleData = data as OracleResult;
        setResult(oracleData);
        setHistory((prev) => [oracleData, ...prev].slice(0, 5));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error de red al consultar el oráculo.');
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const applyPreset = (presetMineral: string, presetRegistry: string) => {
    setMineral(presetMineral);
    setRegistry(presetRegistry);
  };

  const portals = result?.officialPortals ?? DEFAULT_PORTALS;

  return (
    <div className="bg-slate-950 rounded-xl border border-slate-800 p-3.5 h-full flex flex-col gap-3 overflow-y-auto">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2 shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-semibold tracking-wide text-slate-100 uppercase">
              Oráculos Geomineros · Validación ANM / RUCOM / RAEE
            </h3>
          </div>
          <p className="text-[10.5px] text-slate-400 font-mono mt-0.5">
            Consulta en tiempo real con búsqueda web verificada (ANM, RUCOM, SGC, ANLA/MinAmbiente)
          </p>
        </div>
        <span className="text-[9.5px] font-mono px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-800/70 text-emerald-300 flex items-center gap-1">
          <Globe className="w-3 h-3" /> EN VIVO · GROUNDING
        </span>
      </div>

      {/* Sub-tab Switcher */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800/90 pb-2 shrink-0">
        <button
          type="button"
          onClick={() => setActiveTab('oracle')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-[10.5px] font-mono border cursor-pointer transition-colors ${
            activeTab === 'oracle'
              ? 'bg-cyan-950/80 border-cyan-500 text-cyan-200'
              : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
          }`}
        >
          <Search className="w-3.5 h-3.5" /> Consulta en Vivo (ANM / RUCOM)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('pipeline')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-[10.5px] font-mono border cursor-pointer transition-colors ${
            activeTab === 'pipeline'
              ? 'bg-cyan-950/80 border-cyan-500 text-cyan-200'
              : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
          }`}
        >
          <GitBranch className="w-3.5 h-3.5" /> Secuencia ALS y Trámites
        </button>
      </div>

      {activeTab === 'pipeline' ? (
        <OracleDecisionPipeline
          oracleContext={{
            mineral,
            registry,
            region,
            query,
            lastConsultedAt: result?.consultedAt,
            lastSourcesCount: result?.sources.length,
          }}
          onSyncOracle={(preset) => {
            setMineral(preset.mineral);
            setRegistry(preset.registry);
            setQuery(preset.query);
            setActiveTab('oracle');
          }}
        />
      ) : (
        <>

      {/* Quick Mineral Presets */}
      <div className="flex flex-wrap gap-1.5 shrink-0">
        {MINERAL_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => applyPreset(preset.label, preset.registry)}
            title={preset.note}
            className={`px-2.5 py-1 rounded text-[10px] font-mono border cursor-pointer transition-colors ${
              mineral === preset.label
                ? 'bg-cyan-950/80 border-cyan-500 text-cyan-200'
                : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
            }`}
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* Query Form */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-lg p-3 grid grid-cols-1 md:grid-cols-12 gap-2.5 shrink-0">
        <div className="md:col-span-3 flex flex-col gap-1">
          <label className="text-[9.5px] font-mono text-slate-400 uppercase">Mineral / Material</label>
          <input
            type="text"
            value={mineral}
            onChange={(e) => setMineral(e.target.value)}
            placeholder="Ej. Litio, Oro Carlin"
            className="bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100 font-mono focus:outline-none focus:border-cyan-500"
          />
        </div>

        <div className="md:col-span-2 flex flex-col gap-1">
          <label className="text-[9.5px] font-mono text-slate-400 uppercase">Registro</label>
          <select
            value={registry}
            onChange={(e) => setRegistry(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-xs text-cyan-300 font-mono focus:outline-none focus:border-cyan-500"
          >
            {REGISTRY_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex flex-col gap-1">
          <label className="text-[9.5px] font-mono text-slate-400 uppercase">Región / Depto.</label>
          <select
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200 font-mono focus:outline-none focus:border-cyan-500"
          >
            {REGION_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-4 flex flex-col gap-1">
          <label className="text-[9.5px] font-mono text-slate-400 uppercase">
            Título / Municipio / Empresa (opcional)
          </label>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !loading) handleConsult();
              }}
              placeholder="Ej. código título o municipio"
              className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100 font-mono focus:outline-none focus:border-cyan-500"
            />
            <button
              type="button"
              onClick={() => handleConsult()}
              disabled={loading || !mineral.trim()}
              className="px-3 py-1.5 rounded bg-cyan-950/90 border border-cyan-600/80 text-cyan-200 hover:bg-cyan-900/80 disabled:opacity-50 text-xs font-mono flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
              {loading ? 'Validando…' : 'Validar'}
            </button>
          </div>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-rose-950/40 border border-rose-800/80 rounded-lg p-3 text-xs text-rose-200 flex items-start gap-2 shrink-0">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Results Area */}
      <div className="flex-1 grid grid-cols-1 xl:grid-cols-12 gap-3 min-h-[180px]">
        {/* Report */}
        <div className="xl:col-span-8 bg-[#111111] border border-slate-800 rounded-lg p-3 flex flex-col gap-2.5 overflow-y-auto">
          {result ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span className="text-xs font-semibold text-slate-100">
                    {result.mineral} · {result.registry} ({result.region})
                  </span>
                </div>
                <span className="text-[9.5px] font-mono text-slate-500">
                  {new Date(result.consultedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              </div>

              <div className="text-xs text-slate-200 leading-relaxed whitespace-pre-line">
                {result.report}
              </div>

              {result.sources.length > 0 && (
                <div className="pt-2 border-t border-slate-800/80 flex flex-col gap-1.5">
                  <div className="text-[10px] font-mono uppercase text-cyan-400">
                    Fuentes Públicas Verificadas ({result.sources.length})
                  </div>
                  <div className="flex flex-col gap-1">
                    {result.sources.map((src) => (
                      <a
                        key={src.url}
                        href={safeHref(src.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-mono text-slate-300 hover:text-cyan-300 flex items-center gap-1.5 truncate"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0 text-cyan-500" />
                        <span className="truncate">{src.title}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-4 text-xs text-slate-400 gap-2">
              <Search className="w-6 h-6 text-slate-600" />
              <p className="max-w-md">
                Selecciona un mineral (<strong className="text-cyan-300">Litio</strong>,{' '}
                <strong className="text-cyan-300">Oro Carlin</strong>,{' '}
                <strong className="text-cyan-300">Esmeraldas</strong> o{' '}
                <strong className="text-cyan-300">RAEE</strong>) y presiona{' '}
                <strong className="text-cyan-300">Validar</strong> para consultar en tiempo real
                normativa, títulos públicos y registros oficiales mediante búsqueda web verificada.
              </p>
              <p className="text-[10px] font-mono text-slate-500">
                No se simulan licencias ni códigos privados: toda verificación definitiva se confirma en los portales oficiales.
              </p>
            </div>
          )}
        </div>

        {/* Right Sidebar: Official Portals + Recent History */}
        <div className="xl:col-span-4 flex flex-col gap-3">
          <div className="bg-[#111111] border border-slate-800 rounded-lg p-3 flex flex-col gap-2">
            <h4 className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-300">
              Portales Oficiales Directos
            </h4>
            <div className="flex flex-col gap-1.5">
              {portals.map((portal) => (
                <a
                  key={portal.url}
                  href={safeHref(portal.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between px-2.5 py-1.5 rounded bg-slate-900/70 border border-slate-800 hover:border-cyan-700 text-[11px] font-mono text-slate-200 hover:text-cyan-300 transition-colors"
                >
                  <span className="truncate">{portal.name}</span>
                  <ExternalLink className="w-3 h-3 text-slate-500 shrink-0" />
                </a>
              ))}
            </div>
          </div>

          {history.length > 0 && (
            <div className="bg-[#111111] border border-slate-800 rounded-lg p-3 flex flex-col gap-2">
              <h4 className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <History className="w-3 h-3 text-cyan-400" /> Consultas Recientes
              </h4>
              <div className="flex flex-col gap-1">
                {history.map((item, idx) => (
                  <button
                    key={`${item.consultedAt}-${idx}`}
                    type="button"
                    onClick={() => setResult(item)}
                    className="text-left px-2 py-1.5 rounded bg-slate-900/60 border border-slate-800/80 hover:border-cyan-700 text-[10px] font-mono text-slate-300 cursor-pointer truncate"
                  >
                    {item.mineral} · {item.registry}
                    {item.query ? ` · ${item.query}` : ''}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
        </>
      )}
    </div>
  );
}
