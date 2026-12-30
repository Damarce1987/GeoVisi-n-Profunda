import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bot,
  Calculator,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  MapPin,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface NI43101BlindSampleInput {
  id: string;
  blindCode: string;
  matrix: string;
  weightGrams: string;
  elements: string;
  method: string;
  controlType: string;
}

export interface NI43101VaultInput {
  id: string;
  fileName: string;
  sha256: string;
  workOrder: string;
  cufeRef: string;
  registeredAt: string;
}

export interface NI43101OracleContext {
  mineral: string;
  registry: string;
  region: string;
  query: string;
  lastConsultedAt?: string;
  lastSourcesCount?: number;
}

type CommodityKey = 'Au' | 'Ag' | 'Cu' | 'Li2O' | 'TREO';

interface CommodityPreset {
  label: string;
  unit: string;
  priceUnit: string;
  defaultPrice: number;
  defaultRecovery: number;
  defaultMiningCost: number;
  defaultProcessingCost: number;
  defaultGaCost: number;
  defaultRoyalty: number;
  defaultDilution: number;
  conversionNote: string;
}

interface AssaySampleRow {
  id: string;
  code: string;
  grade: string;
  lengthOrWeight: string;
  lat: string;
  lon: string;
  elevationM: string;
  sourceRef: string;
  certified: boolean;
}

interface StoredNI43101State {
  projectName: string;
  propertyId: string;
  datum: string;
  qpName: string;
  commodity: CommodityKey;
  priceUsd: number;
  miningCostUsdT: number;
  processingCostUsdT: number;
  gaCostUsdT: number;
  recoveryPct: number;
  royaltyPct: number;
  dilutionPct: number;
  tonnageEstimate: number;
  assays: AssaySampleRow[];
  externalGptUrl: string;
}

interface GerritAuditSummary {
  provider: string;
  model?: string;
  verdict: string;
  verdictLabel: string;
  riskLevel: string;
  summary: string;
  auditedAt: string;
}

interface NI43101ReportBuilderProps {
  oracleContext: NI43101OracleContext;
  samples: NI43101BlindSampleInput[];
  vault: NI43101VaultInput[];
}

const STORAGE_KEY = 'lumina_ni43101_builder_v1';

const COMMODITY_PRESETS: Record<CommodityKey, CommodityPreset> = {
  Au: {
    label: 'Oro (Au)',
    unit: 'g/t',
    priceUnit: 'USD/g',
    defaultPrice: 85, // ~$2,644/oz reference editable input
    defaultRecovery: 88,
    defaultMiningCost: 18,
    defaultProcessingCost: 24,
    defaultGaCost: 6,
    defaultRoyalty: 6,
    defaultDilution: 10,
    conversionNote: '1 oz troy = 31.1035 g. Ajusta al precio spot y recuperación metalúrgica real.',
  },
  Ag: {
    label: 'Plata (Ag)',
    unit: 'g/t',
    priceUnit: 'USD/g',
    defaultPrice: 1.0,
    defaultRecovery: 82,
    defaultMiningCost: 18,
    defaultProcessingCost: 22,
    defaultGaCost: 5,
    defaultRoyalty: 5,
    defaultDilution: 10,
    conversionNote: 'Valores de referencia editables; validar recuperación con pruebas metalúrgicas.',
  },
  Cu: {
    label: 'Cobre (Cu)',
    unit: '%',
    priceUnit: 'USD/t (eq. 100%)',
    defaultPrice: 9200,
    defaultRecovery: 86,
    defaultMiningCost: 12,
    defaultProcessingCost: 18,
    defaultGaCost: 4,
    defaultRoyalty: 7,
    defaultDilution: 8,
    conversionNote: '1% Cu = 0.01 t Cu por tonelada de mineral (10 kg Cu/t).',
  },
  Li2O: {
    label: 'Litio (Li₂O)',
    unit: '%',
    priceUnit: 'USD/t Li₂O eq.',
    defaultPrice: 12000,
    defaultRecovery: 72,
    defaultMiningCost: 20,
    defaultProcessingCost: 45,
    defaultGaCost: 8,
    defaultRoyalty: 5,
    defaultDilution: 10,
    conversionNote: 'Editable según espodumena/salmuera; confirmar ley comercial con ALS.',
  },
  TREO: {
    label: 'Tierras Raras (TREO)',
    unit: '%',
    priceUnit: 'USD/t TREO eq.',
    defaultPrice: 18000,
    defaultRecovery: 65,
    defaultMiningCost: 22,
    defaultProcessingCost: 60,
    defaultGaCost: 10,
    defaultRoyalty: 6,
    defaultDilution: 10,
    conversionNote: 'Cálculo preliminar; la canasta de óxidos (Nd/Pr/Dy/Tb) define el valor neto real.',
  },
};

const EXTERNAL_ECOSYSTEM_AUDIT = [
  {
    name: 'ANM — Portal Oficial',
    url: 'https://www.anm.gov.co',
    category: 'Autoritativo (Estado)',
    status: 'VERIFICADO · HTTP 200',
    tone: 'emerald',
    note: 'Fuente primaria oficial de títulos mineros y normativa en Colombia.',
  },
  {
    name: 'RUCOM — Registro Oficial ANM',
    url: 'https://www.anm.gov.co/registro-unico-de-comercializadores-de-minerales',
    category: 'Autoritativo (Estado)',
    status: 'VERIFICADO · HTTP 200',
    tone: 'emerald',
    note: 'Página oficial directa (reemplazó el enlace antiguo ?q=rucom).',
  },
  {
    name: 'SGC — Servicio Geológico Colombiano',
    url: 'https://www2.sgc.gov.co',
    category: 'Autoritativo (Estado)',
    status: 'VERIFICADO · HTTP 200',
    tone: 'emerald',
    note: 'Cartografía geocientífica y datos públicos de exploración.',
  },
  {
    name: 'ANLA — Autoridad Ambiental / RAEE',
    url: 'https://www.anla.gov.co',
    category: 'Autoritativo (Estado)',
    status: 'VERIFICADO · HTTP 200',
    tone: 'emerald',
    note: 'Licenciamiento ambiental y trazabilidad RAEE.',
  },
  {
    name: 'ALS Global — Laboratorios',
    url: 'https://www.alsglobal.com',
    category: 'Laboratorio externo',
    status: 'VERIFICADO · HTTP 200',
    tone: 'emerald',
    note: 'Portal oficial para consulta de servicios ISO/IEC 17025 y acceso Webtrieve™.',
  },
  {
    name: 'GitHub — @luminaofsol',
    url: 'https://github.com/luminaofsol',
    category: 'Externo / Ecosistema',
    status: 'HTTP 200 · NO CONTRACTUAL',
    tone: 'cyan',
    note: 'Perfil público externo; no usar direcciones o contratos como defaults sin auditoría.',
  },
  {
    name: 'Vercel — luminaofsol.vercel.app',
    url: 'https://luminaofsol.vercel.app',
    category: 'Espejo / Frontend externo',
    status: 'HTTP 200 · NO CONTRACTUAL',
    tone: 'cyan',
    note: 'Sitio web separado de Lumina AI Agent; requiere verificación de propiedad e integración.',
  },
  {
    name: 'GitHub — Gerrit-AI-Code-Reviewer',
    url: 'https://github.com/Damarce1987/Gerrit-AI-Code-Reviewer',
    category: 'Referencia pública',
    status: 'HTTP 200 · REFERENCIA',
    tone: 'cyan',
    note: 'Referencia arquitectónica para el módulo agnóstico Gerrit-IA.',
  },
  {
    name: 'GitBook — luminaofsol.gitbook.io',
    url: 'https://luminaofsol.gitbook.io',
    category: 'Documentación externa',
    status: 'REDIRIGE A APP.GITBOOK.COM',
    tone: 'amber',
    note: 'Redirige al editor privado app.gitbook.com; requiere publicación pública antes de usar como doc canónica.',
  },
];

const PIPELINE_AUDIT_FINDINGS = [
  {
    id: 'rag-vector',
    severity: 'ADVERTENCIA' as const,
    component: 'Arquitectura RAG (Local)',
    detail:
      'No existe base vectorial ni embeddings locales (sin pgvector/Chroma/Pinecone) en server.ts. Los datos técnicos se consultan en vivo o desde estado local.',
    action: 'Definir índice documental con fuentes verificadas y control de versión antes de llamarlo RAG.',
  },
  {
    id: 'oracle-grounding',
    severity: 'INFO' as const,
    component: 'POST /api/oracles/validate',
    detail:
      'Usa Interactions API (gemini-helium) con google_search y store: false, devolviendo citas url_citation verificadas. Sensible a cuota upstream (429).',
    action: 'Mantener fallback informativo y no fabricar números de títulos cuando la API limite cuota.',
  },
  {
    id: 'geocognitive-legacy',
    severity: 'CRITICO' as const,
    component: 'POST /api/geocognitive/analyze',
    detail:
      'Conserva llamada antigua ai.models.generateContent (gemini-3.5-flash) y genera un anonymizationLog simulado en memoria.',
    action: 'Migrar a ai.interactions.create con store: false y etiquetar trazabilidad real sin logs simulados.',
  },
  {
    id: 'gerrit-agnostic',
    severity: 'INFO' as const,
    component: 'POST /api/audit/gerrit & /test',
    detail:
      'Multi-proveedor (Gemini, OpenAI, Anthropic, Ollama) con validación HTTPS/loopback, regex de modelo, ocultamiento de tokens en errores y cero claves en UI.',
    action: 'Configurar Secrets en servidor para habilitar proveedores secundarios.',
  },
];

function safeHref(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '#';
  } catch {
    return '#';
  }
}

function csvSafeCell(value: string | number | boolean): string {
  const str = String(value ?? '');
  const trimmed = str.replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function loadInitialState(): StoredNI43101State {
  const preset = COMMODITY_PRESETS.Au;
  const fallback: StoredNI43101State = {
    projectName: 'Proyecto Lumina Oráculos — Fase Exploratoria',
    propertyId: 'PENDIENTE RMN / ANM',
    datum: 'WGS84',
    qpName: 'PENDIENTE DE DESIGNACIÓN (QP Independiente)',
    commodity: 'Au',
    priceUsd: preset.defaultPrice,
    miningCostUsdT: preset.defaultMiningCost,
    processingCostUsdT: preset.defaultProcessingCost,
    gaCostUsdT: preset.defaultGaCost,
    recoveryPct: preset.defaultRecovery,
    royaltyPct: preset.defaultRoyalty,
    dilutionPct: preset.defaultDilution,
    tonnageEstimate: 1000,
    assays: [],
    externalGptUrl: '',
  };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredNI43101State>;
    const commodity =
      parsed.commodity && parsed.commodity in COMMODITY_PRESETS
        ? parsed.commodity
        : 'Au';
    return {
      projectName: typeof parsed.projectName === 'string' ? parsed.projectName.slice(0, 140) : fallback.projectName,
      propertyId: typeof parsed.propertyId === 'string' ? parsed.propertyId.slice(0, 80) : fallback.propertyId,
      datum: typeof parsed.datum === 'string' ? parsed.datum.slice(0, 30) : 'WGS84',
      qpName: typeof parsed.qpName === 'string' ? parsed.qpName.slice(0, 120) : fallback.qpName,
      commodity,
      priceUsd: Number.isFinite(parsed.priceUsd) ? Number(parsed.priceUsd) : COMMODITY_PRESETS[commodity].defaultPrice,
      miningCostUsdT: Number.isFinite(parsed.miningCostUsdT) ? Number(parsed.miningCostUsdT) : fallback.miningCostUsdT,
      processingCostUsdT: Number.isFinite(parsed.processingCostUsdT) ? Number(parsed.processingCostUsdT) : fallback.processingCostUsdT,
      gaCostUsdT: Number.isFinite(parsed.gaCostUsdT) ? Number(parsed.gaCostUsdT) : fallback.gaCostUsdT,
      recoveryPct: Number.isFinite(parsed.recoveryPct) ? Number(parsed.recoveryPct) : fallback.recoveryPct,
      royaltyPct: Number.isFinite(parsed.royaltyPct) ? Number(parsed.royaltyPct) : fallback.royaltyPct,
      dilutionPct: Number.isFinite(parsed.dilutionPct) ? Number(parsed.dilutionPct) : fallback.dilutionPct,
      tonnageEstimate: Number.isFinite(parsed.tonnageEstimate) ? Number(parsed.tonnageEstimate) : 1000,
      assays: Array.isArray(parsed.assays) ? parsed.assays.slice(0, 100) : [],
      externalGptUrl: typeof parsed.externalGptUrl === 'string' ? parsed.externalGptUrl.slice(0, 240) : '',
    };
  } catch {
    return fallback;
  }
}

export default function NI43101ReportBuilder({
  oracleContext,
  samples,
  vault,
}: NI43101ReportBuilderProps) {
  const [section, setSection] = useState<'calc' | 'audit'>('calc');
  const [state, setState] = useState<StoredNI43101State>(() => loadInitialState());
  const [copiedReport, setCopiedReport] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [gerritLoading, setGerritLoading] = useState(false);
  const [gerritError, setGerritError] = useState<string | null>(null);
  const [gerritSummary, setGerritSummary] = useState<GerritAuditSummary | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota/privacy restrictions
    }
  }, [state]);

  const preset = COMMODITY_PRESETS[state.commodity];

  // Cut-off grade engineering calculation
  const metrics = useMemo(() => {
    const totalCostUsdT =
      Math.max(0, state.miningCostUsdT) +
      Math.max(0, state.processingCostUsdT) +
      Math.max(0, state.gaCostUsdT);
    const recFactor = Math.min(1, Math.max(0.01, state.recoveryPct / 100));
    const netPayFactor = Math.min(1, Math.max(0.01, 1 - state.royaltyPct / 100));
    const dilFactor = Math.max(1, 1 + state.dilutionPct / 100);

    // Value per 1 unit of grade (e.g. 1 g/t for Au/Ag, 1% = 0.01 t/t for Cu/Li2O/TREO)
    const unitScale = state.commodity === 'Au' || state.commodity === 'Ag' ? 1 : 0.01;
    const netValuePerGradeUnit = Math.max(
      0.0001,
      state.priceUsd * unitScale * recFactor * netPayFactor
    );

    const cutoffGradeBase = totalCostUsdT / netValuePerGradeUnit;
    const cutoffGradeDiluted = cutoffGradeBase * dilFactor;

    const validAssays = state.assays
      .map((a) => ({
        ...a,
        numGrade: Number(a.grade),
        numWeight: Math.max(0.1, Number(a.lengthOrWeight) || 1),
      }))
      .filter((a) => Number.isFinite(a.numGrade) && a.numGrade >= 0);

    const aboveCutoff = validAssays.filter((a) => a.numGrade >= cutoffGradeDiluted);
    const totalWeightAll = validAssays.reduce((acc, a) => acc + a.numWeight, 0);
    const weightedAvgAll =
      totalWeightAll > 0
        ? validAssays.reduce((acc, a) => acc + a.numGrade * a.numWeight, 0) / totalWeightAll
        : 0;

    const totalWeightAbove = aboveCutoff.reduce((acc, a) => acc + a.numWeight, 0);
    const weightedAvgAbove =
      totalWeightAbove > 0
        ? aboveCutoff.reduce((acc, a) => acc + a.numGrade * a.numWeight, 0) / totalWeightAbove
        : 0;

    const netRecoverableUsdT = weightedAvgAbove * netValuePerGradeUnit;
    const marginUsdT = aboveCutoff.length > 0 ? netRecoverableUsdT - totalCostUsdT : 0;

    return {
      totalCostUsdT,
      cutoffGradeBase,
      cutoffGradeDiluted,
      validAssaysCount: validAssays.length,
      aboveCutoffCount: aboveCutoff.length,
      weightedAvgAll,
      weightedAvgAbove,
      netRecoverableUsdT,
      marginUsdT,
      chartData: validAssays.map((a) => ({
        code: a.code || 'S/C',
        grade: Number(a.numGrade.toFixed(3)),
        above: a.numGrade >= cutoffGradeDiluted,
      })),
    };
  }, [state]);

  const handleSelectCommodity = (commodity: CommodityKey) => {
    const p = COMMODITY_PRESETS[commodity];
    setState((prev) => ({
      ...prev,
      commodity,
      priceUsd: p.defaultPrice,
      miningCostUsdT: p.defaultMiningCost,
      processingCostUsdT: p.defaultProcessingCost,
      gaCostUsdT: p.defaultGaCost,
      recoveryPct: p.defaultRecovery,
      royaltyPct: p.defaultRoyalty,
      dilutionPct: p.defaultDilution,
    }));
  };

  const handleSyncFromBlindSamples = () => {
    setState((prev) => {
      const existingCodes = new Set(prev.assays.map((a) => a.code));
      const newRows: AssaySampleRow[] = samples
        .filter((s) => s.blindCode && !existingCodes.has(s.blindCode))
        .map((s) => ({
          id: `assay-${Date.now()}-${s.id}`,
          code: s.blindCode,
          grade: '',
          lengthOrWeight: s.weightGrams || '1',
          lat: '',
          lon: '',
          elevationM: '',
          sourceRef: `${s.matrix} · ${s.method}`,
          certified: false,
        }));
      if (newRows.length === 0) return prev;
      return { ...prev, assays: [...prev.assays, ...newRows].slice(0, 100) };
    });
  };

  const handleAddAssayRow = () => {
    setState((prev) => ({
      ...prev,
      assays: [
        ...prev.assays,
        {
          id: `assay-${Date.now()}`,
          code: `LX-${String(prev.assays.length + 1).padStart(3, '0')}`,
          grade: '',
          lengthOrWeight: '1',
          lat: '',
          lon: '',
          elevationM: '',
          sourceRef: 'Pendiente ALS',
          certified: false,
        },
      ].slice(0, 100),
    }));
  };

  const updateAssay = (id: string, patch: Partial<AssaySampleRow>) => {
    setState((prev) => ({
      ...prev,
      assays: prev.assays.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    }));
  };

  const removeAssay = (id: string) => {
    setState((prev) => ({
      ...prev,
      assays: prev.assays.filter((a) => a.id !== id),
    }));
  };

  // Build standardized NI 43-101 draft report (strictly transparent, zero fabricated QP signatures)
  const buildMarkdownReport = () => {
    const now = new Date().toISOString();
    const certifiedCount = state.assays.filter((a) => a.certified).length;
    const assayLines =
      state.assays.length > 0
        ? state.assays
            .map(
              (a) =>
                `| ${a.code} | ${a.grade || 'PEND.'} ${preset.unit} | ${a.lengthOrWeight} | ${a.lat || '—'}, ${a.lon || '—'} (${state.datum}) | ${a.elevationM || '—'} m | ${a.certified ? 'Certificado' : 'Preliminar'} | ${a.sourceRef || '—'} |`
            )
            .join('\n')
        : '| (Sin muestras cargadas todavía) | — | — | — | — | — | — |';

    const vaultLines =
      vault.length > 0
        ? vault
            .map(
              (v) =>
                `- **${v.fileName}** · Orden ALS: \`${v.workOrder || 'N/A'}\` · CUFE: \`${v.cufeRef || 'N/A'}\`\n  - SHA-256: \`${v.sha256}\``
            )
            .join('\n')
        : '- Pendiente de adjuntar certificados PDF/CSV sellados en la Bóveda Privada SHA-256.';

    return `# BORRADOR TÉCNICO PRELIMINAR — FORMATO NI 43-101

> **AVISO OBLIGATORIO:** Este documento es un borrador técnico interno generado a partir de parámetros ingresados por el usuario, referencias de oráculos públicos y registros locales SHA-256. **NO constituye un informe oficial NI 43-101 ni una estimación certificada de recursos/reservas** hasta ser validado y firmado por una Persona Calificada (QP) independiente con ensayos acreditados ISO/IEC 17025.

- **Proyecto:** ${state.projectName}
- **Fecha de generación (UTC):** ${now}
- **Propiedad / Referencia RMN-ANM:** ${state.propertyId}
- **Persona Calificada (QP):** ${state.qpName}
- **Mineral / Consulta Oráculo:** ${oracleContext.mineral} (${oracleContext.registry} · ${oracleContext.region})
- **Última consulta Oráculo:** ${oracleContext.lastConsultedAt || 'Sin consulta registrada'} (${oracleContext.lastSourcesCount ?? 0} fuentes públicas)

---

## Items 1–3 · Resumen y Descargo de Responsabilidad
- **Estado de evidencia:** ${vault.length} certificado(s) con huella SHA-256 registrada; ${certifiedCount}/${state.assays.length} muestra(s) marcada(s) como certificada(s).
- **Códigos ciegos en custodia privada:** ${samples.length} registro(s) (los orígenes reales no se exponen en este reporte).

## Items 4–6 · Descripción, Ubicación y Georreferenciación
- **Región:** ${oracleContext.region}
- **Sistema de coordenadas (Datum):** ${state.datum}
- **Nota de secreto comercial:** Verifique antes de publicar si las coordenadas exactas deben mantenerse bajo reserva o anonimizadas.

## Items 11–12 · Muestreo, QA/QC y Verificación de Datos (Bóveda SHA-256)
${vaultLines}

## Item 14 · Cálculo Preliminar de Ley de Corte (${preset.label})
- **Costo total operativo (Mina + Planta + G&A):** $${metrics.totalCostUsdT.toFixed(2)} USD/t
  - Minado: $${state.miningCostUsdT.toFixed(2)} USD/t | Procesamiento: $${state.processingCostUsdT.toFixed(2)} USD/t | G&A: $${state.gaCostUsdT.toFixed(2)} USD/t
- **Precio de referencia:** $${state.priceUsd} ${preset.priceUnit}
- **Recuperación metalúrgica:** ${state.recoveryPct}%
- **Regalías / deducciones comerciales:** ${state.royaltyPct}%
- **Dilución operativa:** ${state.dilutionPct}%
- **Ley de corte base (CoG):** **${metrics.cutoffGradeBase.toFixed(3)} ${preset.unit}**
- **Ley de corte diluida (CoG dil.):** **${metrics.cutoffGradeDiluted.toFixed(3)} ${preset.unit}**
- **Muestras evaluadas / sobre CoG:** ${metrics.validAssaysCount} / **${metrics.aboveCutoffCount}**
- **Ley promedio ponderada (todas):** ${metrics.weightedAvgAll.toFixed(3)} ${preset.unit}
- **Ley promedio ponderada (≥ CoG):** ${metrics.weightedAvgAbove.toFixed(3)} ${preset.unit}
- **Valor neto recuperable estimado (≥ CoG):** $${metrics.netRecoverableUsdT.toFixed(2)} USD/t
- **Margen unitario preliminar (≥ CoG):** $${metrics.marginUsdT.toFixed(2)} USD/t
- **Tonelaje de escenario (solo sensibilidad):** ${state.tonnageEstimate.toLocaleString()} t

## Anexo Tabular · Muestras y Coordenadas Geosituadas
| Código Ciego | Ley | Peso / Long. | Coordenadas (Lat, Lon) | Elevación | Estado | Referencia |
| --- | --- | --- | --- | --- | --- | --- |
${assayLines}

## Auditoría Externa de Referencias (Separación Fase 1)
- **Portales estatales verificados:** ANM (https://www.anm.gov.co), RUCOM (https://www.anm.gov.co/registro-unico-de-comercializadores-de-minerales), SGC (https://www2.sgc.gov.co), ANLA (https://www.anla.gov.co).
- **Laboratorio de referencia:** ALS Global (https://www.alsglobal.com).
- **Enlaces de ecosistema externo (no contractuales / sin asumir defaults):**
  - GitHub @luminaofsol: https://github.com/luminaofsol
  - Vercel externo: https://luminaofsol.vercel.app
  - GitBook: https://luminaofsol.gitbook.io (redirige a editor app.gitbook.com)
  - Validadora GPT externa: ${state.externalGptUrl.trim() ? state.externalGptUrl.trim() : 'Sin URL pública verificada registrada'}
`;
  };

  const downloadBlob = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportMarkdown = () => {
    downloadBlob('borrador_NI43101_LuminaOfSol.md', buildMarkdownReport(), 'text/markdown;charset=utf-8');
  };

  const handleExportJson = () => {
    const payload = {
      schema: 'lumina.ni43101.preliminary-draft.v1',
      disclaimer:
        'Borrador preliminar interno; requiere certificación de una Persona Calificada (QP) independiente.',
      generatedAt: new Date().toISOString(),
      project: {
        name: state.projectName,
        propertyId: state.propertyId,
        datum: state.datum,
        qpName: state.qpName,
      },
      oracleContext,
      cutoffEconomics: {
        commodity: state.commodity,
        unit: preset.unit,
        priceUsd: state.priceUsd,
        priceUnit: preset.priceUnit,
        miningCostUsdT: state.miningCostUsdT,
        processingCostUsdT: state.processingCostUsdT,
        gaCostUsdT: state.gaCostUsdT,
        totalCostUsdT: metrics.totalCostUsdT,
        recoveryPct: state.recoveryPct,
        royaltyPct: state.royaltyPct,
        dilutionPct: state.dilutionPct,
        tonnageEstimate: state.tonnageEstimate,
        cutoffGradeBase: Number(metrics.cutoffGradeBase.toFixed(4)),
        cutoffGradeDiluted: Number(metrics.cutoffGradeDiluted.toFixed(4)),
        validAssaysCount: metrics.validAssaysCount,
        aboveCutoffCount: metrics.aboveCutoffCount,
        weightedAvgAll: Number(metrics.weightedAvgAll.toFixed(4)),
        weightedAvgAbove: Number(metrics.weightedAvgAbove.toFixed(4)),
        netRecoverableUsdT: Number(metrics.netRecoverableUsdT.toFixed(2)),
        marginUsdT: Number(metrics.marginUsdT.toFixed(2)),
      },
      georeferencedAssays: state.assays,
      evidenceVaultSha256: vault,
      ecosystemReferences: EXTERNAL_ECOSYSTEM_AUDIT,
      externalGptUrl: state.externalGptUrl.trim() || null,
    };
    downloadBlob(
      'borrador_NI43101_LuminaOfSol.json',
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const handleExportCsv = () => {
    const header = [
      'Codigo_Ciego',
      `Ley_${state.commodity}`,
      'Peso_o_Longitud',
      'Sobre_Ley_Corte',
      'Latitud',
      'Longitud',
      'Elevacion_m',
      'Datum',
      'Certificado',
      'Referencia',
    ];
    const rows = state.assays.map((a) => {
      const g = Number(a.grade);
      const above = Number.isFinite(g) && g >= metrics.cutoffGradeDiluted ? 'SI' : 'NO';
      return [
        a.code,
        a.grade,
        a.lengthOrWeight,
        above,
        a.lat,
        a.lon,
        a.elevationM,
        state.datum,
        a.certified ? 'SI' : 'NO',
        a.sourceRef,
      ]
        .map(csvSafeCell)
        .join(',');
    });
    downloadBlob(
      'NI43101_muestras_ley_de_corte.csv',
      `\uFEFF${header.join(',')}\n${rows.join('\n')}\n`,
      'text/csv;charset=utf-8'
    );
  };

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(buildMarkdownReport());
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2000);
    } catch {
      // Clipboard blocked in restricted iframe
    }
  };

  const handleRunGerritPipelineAudit = async () => {
    setGerritLoading(true);
    setGerritError(null);
    try {
      const res = await fetch('/api/audit/gerrit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'gemini',
          targetCluster: {
            name: state.projectName,
            faultZone: oracleContext.region,
            metalsLabel: `${preset.label} · ${oracleContext.mineral}`,
            alteration: `CoG ${metrics.cutoffGradeDiluted.toFixed(3)} ${preset.unit}`,
            depthKm: 0.5,
            thermalGradient: 0.03,
            conductivity: 120,
          },
          tveiSummary: {
            vaultCertificates: vault.length,
            blindSamples: samples.length,
            assaysEvaluated: metrics.validAssaysCount,
            aboveCutoff: metrics.aboveCutoffCount,
          },
          snippet: PIPELINE_AUDIT_FINDINGS.map(
            (f) => `[${f.severity}] ${f.component}: ${f.detail} -> ${f.action}`
          ).join('\n'),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setGerritError(data?.error || 'No se pudo ejecutar la auditoría Gerrit-IA.');
      } else {
        setGerritSummary({
          provider: data.provider,
          model: data.model,
          verdict: data.audit?.verdict ?? '0',
          verdictLabel: data.audit?.verdictLabel ?? 'Revisión completada',
          riskLevel: data.audit?.riskLevel ?? 'MEDIO',
          summary: data.audit?.summary ?? '',
          auditedAt: data.auditedAt ?? new Date().toISOString(),
        });
      }
    } catch (err: unknown) {
      setGerritError(err instanceof Error ? err.message : 'Error de red al auditar con Gerrit-IA.');
    } finally {
      setGerritLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-2.5 flex-1 min-h-0 overflow-hidden">
      {/* Sub-mode switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSection('calc')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-mono border cursor-pointer transition-colors ${
              section === 'calc'
                ? 'bg-cyan-950/80 border-cyan-500 text-cyan-200'
                : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Calculator className="w-3 h-3" /> Ley de Corte y Reporte NI 43-101
          </button>
          <button
            type="button"
            onClick={() => setSection('audit')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-mono border cursor-pointer transition-colors ${
              section === 'audit'
                ? 'bg-cyan-950/80 border-cyan-500 text-cyan-200'
                : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <ShieldAlert className="w-3 h-3" /> Auditoría RAG y Ecosistema Lumina
          </button>
        </div>

        <span className="text-[9.5px] font-mono text-amber-300/90 flex items-center gap-1">
          <AlertTriangle className="w-3 h-3" /> Borrador preliminar · Requiere firma QP
        </span>
      </div>

      {/* SECTION 1: NI 43-101 & CUT-OFF GRADE */}
      {section === 'calc' && (
        <div className="flex-1 flex flex-col gap-3 min-h-0 overflow-y-auto pr-0.5">
          {/* Disclaimer + Project Metadata */}
          <div className="bg-[#111111] border border-cyan-900/60 rounded-lg p-3 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-cyan-400" />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-100">
                  Calculadora de Ley de Corte (CoG) y Exportador NI 43-101
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowPreview((v) => !v)}
                  className="px-2 py-1 rounded text-[10px] font-mono bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-600 cursor-pointer"
                >
                  {showPreview ? 'Ocultar vista previa' : 'Vista previa .md'}
                </button>
                <button
                  type="button"
                  onClick={handleCopyReport}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-mono bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-600 cursor-pointer"
                >
                  {copiedReport ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  {copiedReport ? 'Copiado' : 'Copiar'}
                </button>
                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-mono bg-cyan-950/90 border border-cyan-600 text-cyan-200 hover:bg-cyan-900/80 cursor-pointer"
                >
                  <Download className="w-3 h-3" /> .md
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-mono bg-slate-900 border border-slate-700 text-cyan-300 hover:border-cyan-600 cursor-pointer"
                >
                  <Download className="w-3 h-3" /> .json
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-mono bg-slate-900 border border-slate-700 text-emerald-300 hover:border-emerald-600 cursor-pointer"
                >
                  <Download className="w-3 h-3" /> .csv
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
              <div className="flex flex-col gap-0.5">
                <label className="text-[9px] font-mono text-slate-400 uppercase">Proyecto</label>
                <input
                  type="text"
                  value={state.projectName}
                  onChange={(e) => setState((p) => ({ ...p, projectName: e.target.value }))}
                  className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[10.5px] font-mono text-slate-200 focus:outline-none focus:border-cyan-600"
                />
              </div>
              <div className="flex flex-col gap-0.5">
                <label className="text-[9px] font-mono text-slate-400 uppercase">Título RMN / Ref. ANM</label>
                <input
                  type="text"
                  value={state.propertyId}
                  onChange={(e) => setState((p) => ({ ...p, propertyId: e.target.value }))}
                  className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[10.5px] font-mono text-slate-200 focus:outline-none focus:border-cyan-600"
                />
              </div>
              <div className="flex flex-col gap-0.5">
                <label className="text-[9px] font-mono text-slate-400 uppercase">Persona Calificada (QP)</label>
                <input
                  type="text"
                  value={state.qpName}
                  onChange={(e) => setState((p) => ({ ...p, qpName: e.target.value }))}
                  className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[10.5px] font-mono text-slate-200 focus:outline-none focus:border-cyan-600"
                />
              </div>
              <div className="flex flex-col gap-0.5">
                <label className="text-[9px] font-mono text-slate-400 uppercase">Datum Geodésico</label>
                <select
                  value={state.datum}
                  onChange={(e) => setState((p) => ({ ...p, datum: e.target.value }))}
                  className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[10.5px] font-mono text-cyan-300 focus:outline-none focus:border-cyan-600"
                >
                  <option value="WGS84">WGS84 (EPSG:4326)</option>
                  <option value="MAGNA-SIRGAS">MAGNA-SIRGAS (Colombia)</option>
                  <option value="UTM">UTM Local</option>
                </select>
              </div>
            </div>
          </div>

          {/* Commodity Selector + Economics + KPIs */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
            <div className="xl:col-span-7 bg-[#111111] border border-slate-800 rounded-lg p-3 flex flex-col gap-2.5">
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(COMMODITY_PRESETS) as CommodityKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleSelectCommodity(key)}
                    className={`px-2.5 py-1 rounded text-[10px] font-mono border cursor-pointer transition-colors ${
                      state.commodity === key
                        ? 'bg-cyan-950/80 border-cyan-500 text-cyan-200'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {COMMODITY_PRESETS[key].label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] font-mono">
                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span>Precio ({preset.priceUnit})</span>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={state.priceUsd}
                    onChange={(e) => setState((p) => ({ ...p, priceUsd: Number(e.target.value) || 0 }))}
                    className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                </label>
                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span>Mina (USD/t)</span>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={state.miningCostUsdT}
                    onChange={(e) => setState((p) => ({ ...p, miningCostUsdT: Number(e.target.value) || 0 }))}
                    className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                </label>
                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span>Planta (USD/t)</span>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={state.processingCostUsdT}
                    onChange={(e) => setState((p) => ({ ...p, processingCostUsdT: Number(e.target.value) || 0 }))}
                    className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                </label>
                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span>G&A (USD/t)</span>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={state.gaCostUsdT}
                    onChange={(e) => setState((p) => ({ ...p, gaCostUsdT: Number(e.target.value) || 0 }))}
                    className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                </label>
                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span>Recuperación (%)</span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    step="any"
                    value={state.recoveryPct}
                    onChange={(e) => setState((p) => ({ ...p, recoveryPct: Number(e.target.value) || 1 }))}
                    className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                </label>
                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span>Regalías / Ref. (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    step="any"
                    value={state.royaltyPct}
                    onChange={(e) => setState((p) => ({ ...p, royaltyPct: Number(e.target.value) || 0 }))}
                    className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                </label>
                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span>Dilución (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    value={state.dilutionPct}
                    onChange={(e) => setState((p) => ({ ...p, dilutionPct: Number(e.target.value) || 0 }))}
                    className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                </label>
                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span>Escenario (t)</span>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={state.tonnageEstimate}
                    onChange={(e) => setState((p) => ({ ...p, tonnageEstimate: Number(e.target.value) || 0 }))}
                    className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                </label>
              </div>
              <p className="text-[9.5px] font-mono text-slate-500">{preset.conversionNote}</p>
            </div>

            {/* KPIs & Live Sensitivity Chart */}
            <div className="xl:col-span-5 bg-[#111111] border border-slate-800 rounded-lg p-3 flex flex-col gap-2">
              <div className="grid grid-cols-2 gap-2 font-mono">
                <div className="bg-cyan-950/30 border border-cyan-800/70 rounded p-2">
                  <div className="text-[9px] text-cyan-400 uppercase">Ley de Corte Diluida</div>
                  <div className="text-base font-bold text-cyan-200">
                    {metrics.cutoffGradeDiluted.toFixed(3)}{' '}
                    <span className="text-[10px] font-normal">{preset.unit}</span>
                  </div>
                  <div className="text-[9px] text-slate-400">
                    Base: {metrics.cutoffGradeBase.toFixed(3)} {preset.unit}
                  </div>
                </div>
                <div className="bg-slate-900/70 border border-slate-800 rounded p-2">
                  <div className="text-[9px] text-slate-400 uppercase">Costo Total / Margen</div>
                  <div className="text-sm font-bold text-slate-100">
                    ${metrics.totalCostUsdT.toFixed(2)} <span className="text-[9px] font-normal">USD/t</span>
                  </div>
                  <div
                    className={`text-[9px] ${
                      metrics.marginUsdT > 0 ? 'text-emerald-300' : 'text-slate-500'
                    }`}
                  >
                    Margen ≥CoG: ${metrics.marginUsdT.toFixed(2)} USD/t
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-[9.5px] font-mono text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <BarChart3 className="w-3 h-3 text-cyan-400" /> Muestras sobre CoG:
                </span>
                <span className="text-slate-200">
                  {metrics.aboveCutoffCount}/{metrics.validAssaysCount} · Prom.:{' '}
                  {metrics.weightedAvgAbove.toFixed(3)} {preset.unit}
                </span>
              </div>

              <div className="h-[110px] w-full">
                {metrics.chartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={metrics.chartData} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                      <XAxis dataKey="code" tick={{ fontSize: 9, fill: '#94a3b8' }} />
                      <YAxis tick={{ fontSize: 9, fill: '#94a3b8' }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0a0a0a',
                          borderColor: '#334155',
                          fontSize: '10px',
                          fontFamily: 'monospace',
                        }}
                      />
                      <ReferenceLine
                        y={metrics.cutoffGradeDiluted}
                        stroke="#f59e0b"
                        strokeDasharray="4 2"
                        label={{
                          value: `CoG ${metrics.cutoffGradeDiluted.toFixed(2)}`,
                          fill: '#f59e0b',
                          fontSize: 9,
                          position: 'insideTopRight',
                        }}
                      />
                      <Bar dataKey="grade" name={`Ley (${preset.unit})`} radius={[3, 3, 0, 0]}>
                        {metrics.chartData.map((entry) => (
                          <Cell
                            key={entry.code}
                            fill={entry.above ? '#22d3ee' : '#475569'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full border border-dashed border-slate-800 rounded flex items-center justify-center text-[10px] font-mono text-slate-500 text-center px-3">
                    Agrega muestras con leyes reales abajo para graficar contra la ley de corte.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Georeferenced Samples Table */}
          <div className="bg-[#111111] border border-slate-800 rounded-lg p-3 flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-cyan-400" />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-100">
                  Muestras y Coordenadas Geosituadas ({state.assays.length})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSyncFromBlindSamples}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-mono bg-slate-900 border border-slate-700 text-cyan-300 hover:border-cyan-600 cursor-pointer"
                >
                  <ShieldCheck className="w-3 h-3" /> Importar Códigos Ciegos ({samples.length})
                </button>
                <button
                  type="button"
                  onClick={handleAddAssayRow}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-mono bg-cyan-950/80 border border-cyan-600 text-cyan-200 hover:bg-cyan-900/70 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Agregar muestra
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[10px] font-mono">
                <thead className="bg-slate-900/90 border-b border-slate-800 text-slate-400 uppercase text-[9px]">
                  <tr>
                    <th className="p-1.5">Código</th>
                    <th className="p-1.5">Ley ({preset.unit})</th>
                    <th className="p-1.5">Peso/Long.</th>
                    <th className="p-1.5">Lat ({state.datum})</th>
                    <th className="p-1.5">Lon ({state.datum})</th>
                    <th className="p-1.5">Elev. (m)</th>
                    <th className="p-1.5">Cert. ALS</th>
                    <th className="p-1.5">Ref.</th>
                    <th className="p-1.5 text-right">—</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {state.assays.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-3 text-center text-slate-500">
                        Sin resultados aún. Haz clic en <strong>Importar Códigos Ciegos</strong> para traer tus muestras <code>LX-XXX</code> y completa sus leyes certificadas cuando ALS emita el informe.
                      </td>
                    </tr>
                  ) : (
                    state.assays.map((a) => (
                      <tr key={a.id} className="hover:bg-slate-900/40">
                        <td className="p-1">
                          <input
                            type="text"
                            value={a.code}
                            onChange={(e) => updateAssay(a.id, { code: e.target.value })}
                            className="w-20 bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-cyan-300"
                          />
                        </td>
                        <td className="p-1">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={a.grade}
                            onChange={(e) => updateAssay(a.id, { grade: e.target.value })}
                            placeholder="0.00"
                            className="w-20 bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-slate-100"
                          />
                        </td>
                        <td className="p-1">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={a.lengthOrWeight}
                            onChange={(e) => updateAssay(a.id, { lengthOrWeight: e.target.value })}
                            className="w-16 bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-slate-200"
                          />
                        </td>
                        <td className="p-1">
                          <input
                            type="text"
                            value={a.lat}
                            onChange={(e) => updateAssay(a.id, { lat: e.target.value })}
                            placeholder="Ej. 5.535"
                            className="w-20 bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-slate-200"
                          />
                        </td>
                        <td className="p-1">
                          <input
                            type="text"
                            value={a.lon}
                            onChange={(e) => updateAssay(a.id, { lon: e.target.value })}
                            placeholder="-73.367"
                            className="w-20 bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-slate-200"
                          />
                        </td>
                        <td className="p-1">
                          <input
                            type="text"
                            value={a.elevationM}
                            onChange={(e) => updateAssay(a.id, { elevationM: e.target.value })}
                            placeholder="m"
                            className="w-16 bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-slate-200"
                          />
                        </td>
                        <td className="p-1 text-center">
                          <input
                            type="checkbox"
                            checked={a.certified}
                            onChange={(e) => updateAssay(a.id, { certified: e.target.checked })}
                            className="accent-emerald-500"
                          />
                        </td>
                        <td className="p-1">
                          <input
                            type="text"
                            value={a.sourceRef}
                            onChange={(e) => updateAssay(a.id, { sourceRef: e.target.value })}
                            className="w-28 bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-slate-300"
                          />
                        </td>
                        <td className="p-1 text-right">
                          <button
                            type="button"
                            onClick={() => removeAssay(a.id)}
                            className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                            aria-label={`Eliminar ${a.code}`}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="text-[9.5px] font-mono text-slate-400 flex flex-wrap justify-between gap-2 pt-1 border-t border-slate-800/70">
              <span>Certificados vinculados desde Bóveda SHA-256: <strong className="text-emerald-300">{vault.length}</strong></span>
              <span>No se inventan ensayos ni coordenadas; exporta con lo que hayas registrado realmente.</span>
            </div>
          </div>

          {showPreview && (
            <pre className="bg-[#07090d] border border-slate-800 rounded-lg p-3 text-[10px] font-mono text-slate-300 overflow-x-auto max-h-64 whitespace-pre-wrap">
              {buildMarkdownReport()}
            </pre>
          )}
        </div>
      )}

      {/* SECTION 2: RAG PIPELINE AUDIT & EXTERNAL LUMINA ECOSYSTEM */}
      {section === 'audit' && (
        <div className="flex-1 flex flex-col gap-3 min-h-0 overflow-y-auto pr-0.5">
          {/* Code / RAG Pipelines Audit */}
          <div className="bg-[#111111] border border-slate-800 rounded-lg p-3 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-100 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-cyan-400" />
                  Auditoría Real de Pipelines AI / RAG en el Código
                </h4>
                <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                  Inspección directa de <code>server.ts</code> y componentes conectados a Oráculos / Gerrit-IA.
                </p>
              </div>
              <button
                type="button"
                onClick={handleRunGerritPipelineAudit}
                disabled={gerritLoading}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-[10px] font-mono bg-cyan-950/90 border border-cyan-600 text-cyan-200 hover:bg-cyan-900/80 disabled:opacity-50 cursor-pointer"
              >
                {gerritLoading ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" /> Auditando…
                  </>
                ) : (
                  <>
                    <Bot className="w-3 h-3" /> Re-auditar con Gerrit-IA
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {PIPELINE_AUDIT_FINDINGS.map((f) => (
                <div
                  key={f.id}
                  className="bg-slate-950/80 border border-slate-800 rounded-lg p-2.5 flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-mono font-semibold text-slate-100">
                      {f.component}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[8.5px] font-mono ${
                        f.severity === 'CRITICO'
                          ? 'bg-rose-950/60 border-rose-800 text-rose-300'
                          : f.severity === 'ADVERTENCIA'
                          ? 'bg-amber-950/60 border-amber-800 text-amber-300'
                          : 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
                      }`}
                    >
                      {f.severity}
                    </span>
                  </div>
                  <p className="text-[10.5px] text-slate-300 leading-snug">{f.detail}</p>
                  <p className="text-[9.5px] font-mono text-cyan-300/90">Acción: {f.action}</p>
                </div>
              ))}
            </div>

            {gerritError && (
              <div className="bg-rose-950/40 border border-rose-800/80 rounded p-2 text-[10.5px] text-rose-200">
                {gerritError}
              </div>
            )}

            {gerritSummary && (
              <div className="bg-cyan-950/20 border border-cyan-800/70 rounded-lg p-2.5 flex flex-col gap-1 text-[10.5px]">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                  <span className="text-cyan-200 font-semibold">
                    Dictamen Gerrit-IA: {gerritSummary.verdict} · {gerritSummary.verdictLabel}
                  </span>
                  <span className="text-slate-400 text-[9.5px]">
                    {gerritSummary.provider.toUpperCase()} ({gerritSummary.model}) · Riesgo{' '}
                    {gerritSummary.riskLevel}
                  </span>
                </div>
                <p className="text-slate-200">{gerritSummary.summary}</p>
              </div>
            )}
          </div>

          {/* Authoritative vs External Ecosystem Separation (Phase 1 Roadmap) */}
          <div className="bg-[#111111] border border-slate-800 rounded-lg p-3 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-100 flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-cyan-400" />
                Inventario de URLs: Autoritativas vs. Ecosistema Externo (Fase 1)
              </h4>
              <span className="text-[9px] font-mono text-slate-400">
                Verificado · sin defaults no auditados
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {EXTERNAL_ECOSYSTEM_AUDIT.map((item) => (
                <div
                  key={item.url}
                  className="bg-slate-950/70 border border-slate-800 rounded p-2 flex flex-col gap-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <a
                      href={safeHref(item.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10.5px] font-semibold text-slate-100 hover:text-cyan-300 flex items-center gap-1 min-w-0 truncate"
                    >
                      <span className="truncate">{item.name}</span>
                      <ExternalLink className="w-3 h-3 shrink-0 text-slate-500" />
                    </a>
                    <span
                      className={`shrink-0 px-1.5 py-0.5 rounded border text-[8.5px] font-mono ${
                        item.tone === 'emerald'
                          ? 'bg-emerald-950/50 border-emerald-800 text-emerald-300'
                          : item.tone === 'amber'
                          ? 'bg-amber-950/50 border-amber-800 text-amber-300'
                          : 'bg-cyan-950/50 border-cyan-800 text-cyan-300'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <div className="text-[9px] font-mono text-slate-500 truncate">{item.category} · {item.url}</div>
                  <p className="text-[9.5px] text-slate-400 leading-snug">{item.note}</p>
                </div>
              ))}
            </div>

            {/* External GPT Validator optional reference field */}
            <div className="bg-slate-950/80 border border-dashed border-amber-800/70 rounded p-2.5 flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
                <span className="text-amber-300 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Validadora externa GPT / @LuminaofSol Lumia (opcional)
                </span>
                <span className="text-slate-500 text-[9px]">
                  Sin URL pública verificada en el repositorio
                </span>
              </div>
              <input
                type="url"
                value={state.externalGptUrl}
                onChange={(e) => setState((p) => ({ ...p, externalGptUrl: e.target.value }))}
                placeholder="Pega aquí la URL oficial de tu validadora GPT / GitBook publicado (solo referencia local)"
                className="bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-[10.5px] font-mono text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500"
              />
              <p className="text-[9px] font-mono text-slate-500">
                Siguiendo la Fase 1 de la hoja de ruta de recuperación, ninguna URL externa no verificada se fija como valor predeterminado ni se conecta automáticamente al backend.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
