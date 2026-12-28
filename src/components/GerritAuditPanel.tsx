import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  GitPullRequest,
  Info,
  Loader2,
  Play,
  Settings2,
  ShieldAlert,
} from 'lucide-react';
import { TVEIClusterInput, TVEITensorMetrics } from './TVEITensorAnalyzer';
import LLMProviderConfigPanel, {
  AuditProviderId,
  ProviderInfo,
} from './LLMProviderConfigPanel';

interface AuditFinding {
  severity: 'CRITICO' | 'ADVERTENCIA' | 'INFO';
  lineOrParam: string;
  message: string;
  recommendation: string;
}

interface AuditResponse {
  provider: string;
  model?: string;
  auditedAt: string;
  audit: {
    verdict: '+2' | '+1' | '0' | '-1';
    verdictLabel: string;
    riskLevel: 'BAJO' | 'MEDIO' | 'ALTO';
    summary: string;
    tveiCorrelationNote: string;
    findings: AuditFinding[];
  };
}

interface GerritAuditPanelProps {
  cluster: TVEIClusterInput;
  tensor: TVEITensorMetrics;
  pgaStress: number;
  freqHz: number;
}

interface StoredLLMPrefs {
  selectedProvider?: AuditProviderId;
  modelsByProvider?: Partial<Record<AuditProviderId, string>>;
}

const PREFS_STORAGE_KEY = 'geovision_gerrit_llm_prefs';
const VALID_PROVIDER_IDS: AuditProviderId[] = ['gemini', 'openai', 'anthropic', 'ollama'];

const FALLBACK_PROVIDERS: ProviderInfo[] = [
  {
    id: 'gemini',
    label: 'Gemini',
    mode: 'Nube',
    requiresApiKey: true,
    configured: true,
    envHint: 'GEMINI_API_KEY',
    optionalEnvHints: ['GEMINI_MODEL'],
    defaultModel: 'gemini-helium',
    suggestedModels: ['gemini-helium', 'gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.5-pro'],
    baseUrlHint: 'API oficial Gemini (Google GenAI)',
    hasCustomBaseUrl: false,
    endpointWarning: null,
  },
  {
    id: 'openai',
    label: 'OpenAI / Compatible',
    mode: 'Nube / API',
    requiresApiKey: true,
    configured: false,
    envHint: 'OPENAI_API_KEY',
    optionalEnvHints: ['OPENAI_BASE_URL', 'OPENAI_MODEL'],
    defaultModel: 'gpt-4o-mini',
    suggestedModels: ['gpt-4o-mini', 'gpt-4o', 'o3-mini'],
    baseUrlHint: 'https://api.openai.com/v1',
    hasCustomBaseUrl: false,
    endpointWarning: null,
  },
  {
    id: 'anthropic',
    label: 'Anthropic Claude',
    mode: 'Nube',
    requiresApiKey: true,
    configured: false,
    envHint: 'ANTHROPIC_API_KEY',
    optionalEnvHints: ['ANTHROPIC_MODEL'],
    defaultModel: 'claude-3-5-sonnet-latest',
    suggestedModels: ['claude-3-5-sonnet-latest', 'claude-3-5-haiku-latest', 'claude-3-7-sonnet-latest'],
    baseUrlHint: 'https://api.anthropic.com/v1',
    hasCustomBaseUrl: false,
    endpointWarning: null,
  },
  {
    id: 'ollama',
    label: 'Ollama / Local',
    mode: 'Local / Autohospedado',
    requiresApiKey: false,
    configured: false,
    envHint: 'OLLAMA_BASE_URL',
    optionalEnvHints: ['OLLAMA_MODEL'],
    defaultModel: 'llama3.1',
    suggestedModels: ['llama3.1', 'qwen2.5-coder:7b', 'deepseek-r1:8b', 'mistral'],
    baseUrlHint: 'Definir en Secrets (OLLAMA_BASE_URL)',
    hasCustomBaseUrl: false,
    endpointWarning: null,
  },
];

function loadStoredPrefs(): StoredLLMPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as StoredLLMPrefs;
    const result: StoredLLMPrefs = {};
    if (parsed.selectedProvider && VALID_PROVIDER_IDS.includes(parsed.selectedProvider)) {
      result.selectedProvider = parsed.selectedProvider;
    }
    if (parsed.modelsByProvider && typeof parsed.modelsByProvider === 'object') {
      const cleanModels: Partial<Record<AuditProviderId, string>> = {};
      for (const id of VALID_PROVIDER_IDS) {
        const value = parsed.modelsByProvider[id];
        if (typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 80) {
          cleanModels[id] = value.trim();
        }
      }
      result.modelsByProvider = cleanModels;
    }
    return result;
  } catch {
    return {};
  }
}

export default function GerritAuditPanel({
  cluster,
  tensor,
  pgaStress,
  freqHz,
}: GerritAuditPanelProps) {
  const [providers, setProviders] = useState<ProviderInfo[]>(FALLBACK_PROVIDERS);
  const [refreshingProviders, setRefreshingProviders] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<AuditProviderId>(() => {
    return loadStoredPrefs().selectedProvider || 'gemini';
  });
  const [modelsByProvider, setModelsByProvider] = useState<Partial<Record<AuditProviderId, string>>>(() => {
    return loadStoredPrefs().modelsByProvider || {};
  });
  const [configOpen, setConfigOpen] = useState(false);
  const [snippet, setSnippet] = useState<string>(
    `// Parámetros de evaluación TVEI / Válvula de Falla\nconst thresholdPGA = 0.20; // g\nconst faultConductivity = ${cluster.conductivity}; // mS/m\nconst rhoMean = ${tensor.rhoMean}; // Ohm-m\nconst anisotropyLambda = ${tensor.anisotropyLambda};`
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [result, setResult] = useState<AuditResponse | null>(null);

  const fetchProviders = useCallback(async () => {
    setRefreshingProviders(true);
    try {
      const res = await fetch('/api/audit/providers');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.providers) && data.providers.length > 0) {
        setProviders(data.providers as ProviderInfo[]);
      }
    } catch {
      // Retain existing list if offline; explicit error surfaces on submit/test
    } finally {
      setRefreshingProviders(false);
    }
  }, []);

  useEffect(() => {
    fetchProviders();
  }, [fetchProviders]);

  useEffect(() => {
    try {
      const prefs: StoredLLMPrefs = {
        selectedProvider,
        modelsByProvider,
      };
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota/privacy restrictions
    }
  }, [selectedProvider, modelsByProvider]);

  useEffect(() => {
    setSnippet(
      `// Clúster: ${cluster.name} (${cluster.faultZone})\nconst pga = ${pgaStress.toFixed(3)}; // umbral 0.200g\nconst freqEM = ${freqHz.toFixed(1)}; // Hz\nconst rhoMean = ${tensor.rhoMean}; // Ohm-m\nconst anisotropyLambda = ${tensor.anisotropyLambda};\nconst energyJm3 = ${tensor.energyDensityJm3};`
    );
  }, [cluster.id, cluster.name, cluster.faultZone, pgaStress, freqHz, tensor.rhoMean, tensor.anisotropyLambda, tensor.energyDensityJm3]);

  const activeProviderInfo =
    providers.find((p) => p.id === selectedProvider) || providers[0];
  const activeModel =
    (modelsByProvider[selectedProvider] || activeProviderInfo?.defaultModel || '').trim();

  const handleChangeModel = (providerId: AuditProviderId, model: string) => {
    setModelsByProvider((prev) => ({
      ...prev,
      [providerId]: model,
    }));
  };

  const handleRunAudit = async () => {
    setLoading(true);
    setError(null);
    setErrorStatus(null);
    try {
      const res = await fetch('/api/audit/gerrit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: selectedProvider,
          model: activeModel || undefined,
          targetCluster: cluster,
          tveiSummary: {
            pgaStress,
            freqHz,
            ...tensor,
          },
          snippet,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorStatus(res.status);
        setError(data?.error || 'No se pudo completar la auditoría Gerrit-IA.');
        setResult(null);
      } else {
        setResult(data as AuditResponse);
      }
    } catch (err: unknown) {
      setErrorStatus(null);
      setError(err instanceof Error ? err.message : 'Error de red al consultar Gerrit-IA.');
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const verdictBadgeClass = (verdict: string) => {
    if (verdict === '+2') return 'bg-emerald-950/70 border-emerald-700 text-emerald-300';
    if (verdict === '+1') return 'bg-cyan-950/70 border-cyan-700 text-cyan-300';
    if (verdict === '-1') return 'bg-rose-950/70 border-rose-700 text-rose-300';
    return 'bg-amber-950/70 border-amber-700 text-amber-300';
  };

  const severityBadge = (sev: AuditFinding['severity']) => {
    if (sev === 'CRITICO') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-950/70 border border-rose-800 text-rose-300 text-[9px] font-mono">
          <ShieldAlert className="w-2.5 h-2.5" /> CRÍTICO
        </span>
      );
    }
    if (sev === 'ADVERTENCIA') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-950/70 border border-amber-800 text-amber-300 text-[9px] font-mono">
          <AlertTriangle className="w-2.5 h-2.5" /> AVISO
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-950/70 border border-cyan-800 text-cyan-300 text-[9px] font-mono">
        <Info className="w-2.5 h-2.5" /> INFO
      </span>
    );
  };

  return (
    <div className="flex flex-col gap-3 flex-1 min-h-0 overflow-y-auto">
      {/* Provider Agnostic Control Bar */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <GitPullRequest className="w-4 h-4 text-cyan-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-slate-100 uppercase tracking-wider truncate">
              Auditoría Gerrit-IA (Multi-Proveedor)
            </div>
            <div className="text-[9.5px] font-mono text-slate-400 truncate">
              {cluster.name} · ρ {tensor.rhoMean} Ω·m · λ {tensor.anisotropyLambda} ·{' '}
              <span className="text-cyan-300">{activeModel}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={selectedProvider}
            onChange={(e) => setSelectedProvider(e.target.value as AuditProviderId)}
            className="bg-slate-950 border border-slate-700 text-cyan-300 text-[10.5px] px-2.5 py-1.5 rounded font-mono focus:outline-none focus:border-cyan-500"
            aria-label="Seleccionar proveedor LLM para Gerrit-IA"
          >
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} {p.configured ? '✓' : `(${p.envHint})`}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setConfigOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-[11px] font-mono border cursor-pointer transition-colors ${
              configOpen
                ? 'bg-cyan-950/70 border-cyan-500 text-cyan-200'
                : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-cyan-600 hover:text-cyan-200'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" />
            Configurar LLM
          </button>

          <button
            type="button"
            onClick={handleRunAudit}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono bg-cyan-950/80 border border-cyan-600/80 text-cyan-200 hover:bg-cyan-900/70 disabled:opacity-50 cursor-pointer transition-colors"
          >
            {loading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Auditando...
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" /> Auditar Falla / TVEI
              </>
            )}
          </button>
        </div>
      </div>

      {/* Collapsible Provider-Agnostic LLM Config Panel */}
      {configOpen && (
        <LLMProviderConfigPanel
          providers={providers}
          selectedProvider={selectedProvider}
          modelsByProvider={modelsByProvider}
          refreshingProviders={refreshingProviders}
          onSelectProvider={(id) => {
            setSelectedProvider(id);
            setError(null);
            setErrorStatus(null);
          }}
          onChangeModel={handleChangeModel}
          onRefreshProviders={fetchProviders}
          onClose={() => setConfigOpen(false)}
        />
      )}

      {/* Snippet Editor */}
      <div className="bg-[#111111] border border-slate-800 rounded-lg p-2.5 flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
          <span>Snippet / Log / Parámetros a auditar (máx. 4000 caracteres)</span>
          <span className="text-slate-500">{snippet.length} chars</span>
        </div>
        <textarea
          value={snippet}
          onChange={(e) => setSnippet(e.target.value)}
          rows={4}
          className="w-full bg-[#07090d] border border-slate-800 rounded p-2 text-[11px] font-mono text-slate-200 focus:outline-none focus:border-cyan-600 resize-y"
        />
      </div>

      {/* Error Message */}
      {error && (
        <div className="bg-rose-950/40 border border-rose-800/80 rounded-lg p-3 text-xs text-rose-200 flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          {errorStatus === 501 && !configOpen && (
            <button
              type="button"
              onClick={() => setConfigOpen(true)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-mono bg-rose-900/50 border border-rose-700 text-rose-100 hover:bg-rose-900/80 cursor-pointer transition-colors shrink-0"
            >
              <Settings2 className="w-3 h-3" /> Abrir configuración LLM
            </button>
          )}
        </div>
      )}

      {/* Audit Result */}
      {result ? (
        <div className="bg-[#111111] border border-slate-800 rounded-lg p-3 flex flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 pb-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className={`px-2 py-0.5 rounded border text-xs font-mono font-bold ${verdictBadgeClass(
                    result.audit.verdict
                  )}`}
                >
                  {result.audit.verdict}
                </span>
                <span className="text-sm font-semibold text-slate-100">
                  {result.audit.verdictLabel}
                </span>
              </div>
              <div className="text-[10px] font-mono text-slate-400 mt-1 flex flex-wrap items-center gap-1.5">
                <Bot className="w-3 h-3 text-cyan-400" />
                Proveedor: <span className="text-cyan-300 uppercase">{result.provider}</span>
                {result.model && (
                  <>
                    · Modelo: <span className="text-slate-200">{result.model}</span>
                  </>
                )}{' '}
                · Riesgo: <span className="text-slate-200">{result.audit.riskLevel}</span>
              </div>
            </div>
            <span className="text-[9.5px] font-mono text-slate-500">
              {new Date(result.auditedAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </span>
          </div>

          <p className="text-[11.5px] text-slate-200 leading-relaxed">{result.audit.summary}</p>

          <div className="bg-cyan-950/25 border border-cyan-900/60 rounded-lg p-2.5 text-[11px] text-cyan-100/90">
            <div className="text-[9.5px] font-mono uppercase text-cyan-400 mb-1">
              Correlación TVEI (Resistividad / Anisotropía EM)
            </div>
            {result.audit.tveiCorrelationNote}
          </div>

          <div className="flex flex-col gap-2">
            <div className="text-[10px] font-mono uppercase text-slate-400">
              Hallazgos y Recomendaciones ({result.audit.findings.length})
            </div>
            {result.audit.findings.map((f, idx) => (
              <div
                key={`${f.lineOrParam}-${idx}`}
                className="bg-slate-900/70 border border-slate-800 rounded-lg p-2.5 flex flex-col gap-1"
              >
                <div className="flex items-center justify-between gap-2">
                  {severityBadge(f.severity)}
                  <span className="text-[10px] font-mono text-slate-400 truncate">
                    {f.lineOrParam}
                  </span>
                </div>
                <p className="text-[11px] text-slate-200">{f.message}</p>
                <p className="text-[10.5px] text-emerald-300/90 flex items-start gap-1">
                  <CheckCircle2 className="w-3 h-3 shrink-0 mt-0.5" />
                  <span>{f.recommendation}</span>
                </p>
              </div>
            ))}
          </div>
        </div>
      ) : (
        !loading &&
        !error && (
          <div className="bg-[#111111] border border-dashed border-slate-800 rounded-lg p-4 text-center text-xs text-slate-400">
            Ejecuta <strong className="text-cyan-300">Auditar Falla / TVEI</strong> para obtener un
            dictamen estructurado estilo Gerrit (<code className="text-cyan-300">+2 / +1 / -1</code>)
            sobre el clúster, la correlación electromagnética TVEI y los parámetros ingresados.
            Usa <strong className="text-cyan-300">Configurar LLM</strong> para gestionar Gemini,
            OpenAI, Anthropic y Ollama.
          </div>
        )
      )}
    </div>
  );
}
