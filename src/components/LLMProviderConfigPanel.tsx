import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Cpu,
  KeyRound,
  Loader2,
  RefreshCw,
  Server,
  ShieldCheck,
  X,
} from 'lucide-react';

export type AuditProviderId = 'gemini' | 'openai' | 'anthropic' | 'ollama';

export interface ProviderInfo {
  id: AuditProviderId;
  label: string;
  mode: string;
  requiresApiKey: boolean;
  configured: boolean;
  envHint: string;
  optionalEnvHints: string[];
  defaultModel: string;
  suggestedModels: string[];
  baseUrlHint: string;
  hasCustomBaseUrl: boolean;
  endpointWarning: string | null;
}

interface ConnectionTestResult {
  ok: boolean;
  latencyMs?: number;
  message: string;
  model?: string;
  availableModels?: string[];
  testedAt: string;
}

interface LLMProviderConfigPanelProps {
  providers: ProviderInfo[];
  selectedProvider: AuditProviderId;
  modelsByProvider: Partial<Record<AuditProviderId, string>>;
  refreshingProviders: boolean;
  onSelectProvider: (providerId: AuditProviderId) => void;
  onChangeModel: (providerId: AuditProviderId, model: string) => void;
  onRefreshProviders: () => void;
  onClose: () => void;
}

const ENV_TEMPLATE = `# Configura estas variables en Settings > Secrets (sin exponer claves en el navegador)
GEMINI_API_KEY=
OPENAI_API_KEY=
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4o-mini
ANTHROPIC_API_KEY=
ANTHROPIC_MODEL=claude-3-5-sonnet-latest
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3.1`;

export default function LLMProviderConfigPanel({
  providers,
  selectedProvider,
  modelsByProvider,
  refreshingProviders,
  onSelectProvider,
  onChangeModel,
  onRefreshProviders,
  onClose,
}: LLMProviderConfigPanelProps) {
  const [testingId, setTestingId] = useState<AuditProviderId | null>(null);
  const [testResults, setTestResults] = useState<
    Partial<Record<AuditProviderId, ConnectionTestResult>>
  >({});
  const [showEnvTemplate, setShowEnvTemplate] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);

  const handleTestProvider = async (provider: ProviderInfo) => {
    setTestingId(provider.id);
    const activeModel = (modelsByProvider[provider.id] || provider.defaultModel).trim();
    try {
      const res = await fetch('/api/audit/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: provider.id,
          model: activeModel || undefined,
        }),
      });
      const data = await res.json();
      setTestResults((prev) => ({
        ...prev,
        [provider.id]: {
          ok: Boolean(res.ok && data?.ok),
          latencyMs: typeof data?.latencyMs === 'number' ? data.latencyMs : undefined,
          message:
            data?.message ||
            data?.error ||
            (res.ok ? 'Conexión verificada.' : 'No se pudo verificar la conexión.'),
          model: typeof data?.model === 'string' ? data.model : activeModel,
          availableModels: Array.isArray(data?.availableModels)
            ? data.availableModels
            : undefined,
          testedAt: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        },
      }));
    } catch (err: unknown) {
      setTestResults((prev) => ({
        ...prev,
        [provider.id]: {
          ok: false,
          message: err instanceof Error ? err.message : 'Error de red al probar conexión.',
          testedAt: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const handleCopyEnvTemplate = async () => {
    try {
      await navigator.clipboard.writeText(ENV_TEMPLATE);
      setCopiedEnv(true);
      setTimeout(() => setCopiedEnv(false), 2000);
    } catch {
      // Clipboard may be blocked in restricted iframes; ignore silently
    }
  };

  return (
    <div className="bg-[#0B0E14] border border-cyan-900/60 rounded-lg p-3 flex flex-col gap-3">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 pb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Server className="w-4 h-4 text-cyan-400 shrink-0" />
          <div className="min-w-0">
            <h3 className="text-[11px] font-semibold text-slate-100 uppercase tracking-wider truncate">
              Conexión de Proveedores LLM Agnósticos
            </h3>
            <p className="text-[9.5px] font-mono text-slate-400 truncate">
              Selecciona proveedor, modelo por defecto y verifica disponibilidad del servidor
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onRefreshProviders}
            disabled={refreshingProviders}
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-mono bg-slate-900 border border-slate-700 text-slate-300 hover:text-cyan-300 hover:border-cyan-700 disabled:opacity-50 cursor-pointer transition-colors"
            title="Volver a consultar estado de variables en el servidor"
          >
            <RefreshCw className={`w-3 h-3 ${refreshingProviders ? 'animate-spin' : ''}`} />
            Actualizar estado
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-100 hover:border-slate-600 cursor-pointer transition-colors"
            aria-label="Cerrar panel de configuración LLM"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Security boundary notice — zero client API keys */}
      <div className="bg-emerald-950/20 border border-emerald-900/50 rounded-md px-2.5 py-2 flex items-start gap-2 text-[10.5px] text-emerald-200/90">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
        <p className="leading-snug">
          Por seguridad, las claves API y URLs privadas nunca se ingresan ni almacenan en el
          navegador. Configúralas en <strong className="text-emerald-300">Settings → Secrets</strong>{' '}
          del servidor; aquí solo se guardan tus preferencias de proveedor y modelo.
        </p>
      </div>

      {/* Provider cards grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {providers.map((provider) => {
          const isActive = selectedProvider === provider.id;
          const testResult = testResults[provider.id];
          const discoveredModels = testResult?.availableModels || [];
          const modelOptions = Array.from(
            new Set([
              provider.defaultModel,
              ...provider.suggestedModels,
              ...discoveredModels,
            ])
          ).filter(Boolean);
          const currentModel = modelsByProvider[provider.id] ?? provider.defaultModel;
          const isTesting = testingId === provider.id;

          return (
            <div
              key={provider.id}
              className={`rounded-lg p-2.5 border flex flex-col gap-2 transition-colors ${
                isActive
                  ? 'bg-cyan-950/15 border-cyan-600/70'
                  : 'bg-[#111318] border-slate-800/90 hover:border-slate-700'
              }`}
            >
              {/* Card top row */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {provider.id === 'ollama' ? (
                    <Cpu className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  ) : (
                    <Cloud className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-slate-100 truncate">
                      {provider.label}
                    </div>
                    <div className="text-[9.5px] font-mono text-slate-500 truncate">
                      {provider.mode}
                    </div>
                  </div>
                </div>

                <span
                  className={`shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-mono ${
                    provider.configured
                      ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
                      : 'bg-amber-950/50 border-amber-800/80 text-amber-300'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      provider.configured ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                  {provider.configured ? 'Configurado' : 'Requiere Secret'}
                </span>
              </div>

              {/* Endpoint & env var hints */}
              <div className="bg-slate-950/70 border border-slate-800/80 rounded px-2 py-1.5 flex flex-col gap-1 text-[9.5px] font-mono">
                <div className="flex items-center justify-between gap-2 text-slate-400">
                  <span className="inline-flex items-center gap-1 shrink-0">
                    <KeyRound className="w-2.5 h-2.5 text-slate-500" />
                    Secret requerido:
                  </span>
                  <code className="text-cyan-300 truncate">{provider.envHint}</code>
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-500">
                  <span className="shrink-0">Endpoint:</span>
                  <span className="text-slate-300 truncate" title={provider.baseUrlHint}>
                    {provider.baseUrlHint}
                  </span>
                </div>
              </div>

              {provider.endpointWarning && (
                <div className="text-[9.5px] font-mono text-amber-300 bg-amber-950/30 border border-amber-800/60 rounded px-2 py-1 flex items-start gap-1.5">
                  <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                  <span>{provider.endpointWarning}</span>
                </div>
              )}

              {/* Model selection */}
              <div className="flex flex-col gap-1">
                <label
                  htmlFor={`model-select-${provider.id}`}
                  className="text-[9.5px] font-mono text-slate-400"
                >
                  Modelo activo
                </label>
                <div className="flex gap-1.5">
                  <select
                    id={`model-select-${provider.id}`}
                    value={modelOptions.includes(currentModel) ? currentModel : '__custom__'}
                    onChange={(e) => {
                      if (e.target.value !== '__custom__') {
                        onChangeModel(provider.id, e.target.value);
                      }
                    }}
                    className="flex-1 min-w-0 bg-slate-950 border border-slate-700 text-slate-200 text-[10px] px-2 py-1 rounded font-mono focus:outline-none focus:border-cyan-500"
                  >
                    {modelOptions.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                    {provider.id !== 'gemini' && (
                      <option value="__custom__">Personalizado...</option>
                    )}
                  </select>
                </div>
                {provider.id !== 'gemini' && (
                  <input
                    type="text"
                    value={currentModel}
                    onChange={(e) => onChangeModel(provider.id, e.target.value)}
                    placeholder={provider.defaultModel}
                    maxLength={80}
                    className="w-full bg-slate-950/80 border border-slate-800 text-cyan-200 text-[10px] px-2 py-1 rounded font-mono focus:outline-none focus:border-cyan-600 placeholder:text-slate-600"
                    aria-label={`Identificador de modelo para ${provider.label}`}
                  />
                )}
              </div>

              {/* Card actions */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onSelectProvider(provider.id)}
                  className={`flex-1 px-2 py-1 rounded text-[10px] font-mono border cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-cyan-950/80 border-cyan-500 text-cyan-200 font-semibold'
                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-cyan-700 hover:text-cyan-200'
                  }`}
                >
                  {isActive ? 'Proveedor activo ✓' : 'Usar proveedor'}
                </button>

                <button
                  type="button"
                  onClick={() => handleTestProvider(provider)}
                  disabled={isTesting}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-mono bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-600 hover:text-cyan-300 disabled:opacity-50 cursor-pointer transition-colors shrink-0"
                >
                  {isTesting ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin" /> Probando
                    </>
                  ) : (
                    <>
                      <Activity className="w-3 h-3" /> Probar
                    </>
                  )}
                </button>
              </div>

              {/* Diagnostic result */}
              {testResult && (
                <div
                  className={`rounded px-2 py-1.5 border text-[9.5px] font-mono flex flex-col gap-0.5 ${
                    testResult.ok
                      ? 'bg-emerald-950/30 border-emerald-800/70 text-emerald-200'
                      : 'bg-rose-950/30 border-rose-800/70 text-rose-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      {testResult.ok ? (
                        <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3 h-3 text-rose-400 shrink-0" />
                      )}
                      {testResult.ok ? 'En línea' : 'Sin conexión'}
                    </span>
                    <span className="text-slate-400">
                      {typeof testResult.latencyMs === 'number'
                        ? `${testResult.latencyMs} ms · `
                        : ''}
                      {testResult.testedAt}
                    </span>
                  </div>
                  <p className="text-[9.5px] leading-snug break-words">{testResult.message}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Optional collapsible .env reference template */}
      <div className="border-t border-slate-800/80 pt-2 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowEnvTemplate((v) => !v)}
            className="text-[10px] font-mono text-cyan-400 hover:text-cyan-300 cursor-pointer transition-colors"
          >
            {showEnvTemplate
              ? '▾ Ocultar plantilla de variables (.env)'
              : '▸ Ver plantilla de variables de entorno para Settings → Secrets'}
          </button>

          {showEnvTemplate && (
            <button
              type="button"
              onClick={handleCopyEnvTemplate}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9.5px] font-mono bg-slate-900 border border-slate-700 text-slate-300 hover:text-cyan-300 hover:border-cyan-700 cursor-pointer transition-colors"
            >
              {copiedEnv ? (
                <>
                  <Check className="w-3 h-3 text-emerald-400" /> Copiado
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" /> Copiar plantilla
                </>
              )}
            </button>
          )}
        </div>

        {showEnvTemplate && (
          <pre className="bg-[#07090d] border border-slate-800 rounded p-2 text-[9.5px] font-mono text-slate-300 overflow-x-auto leading-relaxed">
            {ENV_TEMPLATE}
          </pre>
        )}
      </div>
    </div>
  );
}
