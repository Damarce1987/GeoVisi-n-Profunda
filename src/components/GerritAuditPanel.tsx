import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  GitPullRequest,
  Info,
  Loader2,
  Play,
  ShieldAlert,
} from 'lucide-react';
import { TVEIClusterInput, TVEITensorMetrics } from './TVEITensorAnalyzer';

interface ProviderInfo {
  id: 'gemini' | 'openai' | 'anthropic' | 'ollama';
  label: string;
  configured: boolean;
  envHint: string;
}

interface AuditFinding {
  severity: 'CRITICO' | 'ADVERTENCIA' | 'INFO';
  lineOrParam: string;
  message: string;
  recommendation: string;
}

interface AuditResponse {
  provider: string;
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

export default function GerritAuditPanel({
  cluster,
  tensor,
  pgaStress,
  freqHz,
}: GerritAuditPanelProps) {
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<ProviderInfo['id']>('gemini');
  const [snippet, setSnippet] = useState<string>(
    `// Parámetros de evaluación TVEI / Válvula de Falla\nconst thresholdPGA = 0.20; // g\nconst faultConductivity = ${cluster.conductivity}; // mS/m\nconst rhoMean = ${tensor.rhoMean}; // Ohm-m\nconst anisotropyLambda = ${tensor.anisotropyLambda};`
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AuditResponse | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/audit/providers')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.providers) return;
        setProviders(data.providers);
      })
      .catch(() => {
        // Fallback silently; server error surfaces on submit
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setSnippet(
      `// Clúster: ${cluster.name} (${cluster.faultZone})\nconst pga = ${pgaStress.toFixed(3)}; // umbral 0.200g\nconst freqEM = ${freqHz.toFixed(1)}; // Hz\nconst rhoMean = ${tensor.rhoMean}; // Ohm-m\nconst anisotropyLambda = ${tensor.anisotropyLambda};\nconst energyJm3 = ${tensor.energyDensityJm3};`
    );
  }, [cluster.id, cluster.name, cluster.faultZone, pgaStress, freqHz, tensor.rhoMean, tensor.anisotropyLambda, tensor.energyDensityJm3]);

  const handleRunAudit = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/audit/gerrit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: selectedProvider,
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
        setError(data?.error || 'No se pudo completar la auditoría Gerrit-IA.');
        setResult(null);
      } else {
        setResult(data as AuditResponse);
      }
    } catch (err: unknown) {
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
              Objetivo: {cluster.name} · ρ {tensor.rhoMean} Ω·m · λ {tensor.anisotropyLambda}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={selectedProvider}
            onChange={(e) => setSelectedProvider(e.target.value as ProviderInfo['id'])}
            className="bg-slate-950 border border-slate-700 text-cyan-300 text-[10.5px] px-2.5 py-1.5 rounded font-mono focus:outline-none focus:border-cyan-500"
          >
            {(providers.length > 0
              ? providers
              : [{ id: 'gemini', label: 'Gemini (gemini-helium)', configured: true, envHint: 'GEMINI_API_KEY' }]
            ).map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} {p.configured ? '✓' : `(${p.envHint})`}
              </option>
            ))}
          </select>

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
        <div className="bg-rose-950/40 border border-rose-800/80 rounded-lg p-3 text-xs text-rose-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{error}</span>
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
              <div className="text-[10px] font-mono text-slate-400 mt-1 flex items-center gap-1.5">
                <Bot className="w-3 h-3 text-cyan-400" />
                Proveedor: <span className="text-cyan-300 uppercase">{result.provider}</span> · Riesgo:{' '}
                <span className="text-slate-200">{result.audit.riskLevel}</span>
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
            Configuración agnóstica gestionada mediante variables de entorno del servidor.
          </div>
        )
      )}
    </div>
  );
}
