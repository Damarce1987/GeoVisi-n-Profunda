import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  FlaskConical,
  GitBranch,
  Lock,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';

export type StageStatus = 'pendiente' | 'en_curso' | 'completado' | 'bloqueado';

interface PipelineStageDef {
  id: string;
  order: number;
  timeframe: string;
  title: string;
  owner: string;
  description: string;
  decisionGate: string;
  checklist: string[];
  oraclePreset?: {
    mineral: string;
    registry: string;
    query: string;
  };
}

interface StageState {
  status: StageStatus;
  note: string;
  checks: Record<string, boolean>;
  updatedAt?: string;
}

interface BlindSample {
  id: string;
  blindCode: string;
  privateOrigin: string; // NEVER exported to ALS
  matrix: 'Roca' | 'Pulpa' | 'Concentrado' | 'RAEE / Electrónico';
  weightGrams: string;
  elements: string;
  method: string;
  sealNumber: string;
  controlType: 'Muestra' | 'Blanco' | 'Duplicado' | 'CRM';
}

interface VaultRecord {
  id: string;
  fileName: string;
  fileSizeBytes: number;
  sha256: string;
  cufeRef: string;
  workOrder: string;
  registeredAt: string;
}

interface StoredPipeline {
  stages: Record<string, StageState>;
  includeOracleContext: boolean;
  includePilotTerms: boolean;
  nitRef: string;
  sgsQuoteRef: string;
  budgetCapCop: string;
  decisionNote: string;
  samples: BlindSample[];
  vault: VaultRecord[];
}

interface OracleContextSummary {
  mineral: string;
  registry: string;
  region: string;
  query: string;
  lastConsultedAt?: string;
  lastSourcesCount?: number;
}

interface OracleDecisionPipelineProps {
  oracleContext: OracleContextSummary;
  onSyncOracle: (preset: { mineral: string; registry: string; query: string }) => void;
}

const STORAGE_KEY = 'lumina_oracle_pipeline_v2';

const PIPELINE_STAGES: PipelineStageDef[] = [
  {
    id: 'prep_interna',
    order: 1,
    timeframe: 'Semana 1',
    title: 'Preparación interna, códigos ciegos y validación ANM/SGC',
    owner: 'LuminaOfSol',
    description:
      'Elegir lote piloto (3–5 muestras representativas), asignar códigos ciegos (LX-001…), usar bolsas nuevas con precinto numerado y foto con fecha, verificar RUT y fijar tope de presupuesto.',
    decisionGate: '¿Muestras codificadas sin coordenadas ni fórmulas expuestas y área validada?',
    checklist: [
      'Lote piloto definido (3–5 muestras)',
      'Códigos ciegos asignados (sin nombre de proyecto)',
      'Fotos con fecha de bolsas y precintos numerados',
      'RUT actualizado y tope de presupuesto propio fijado',
    ],
    oraclePreset: {
      mineral: 'Litio / Tierras Raras / Cobre / Oro',
      registry: 'ANM',
      query: 'minerales estratégicos requisitos exploración SGC AnnA Minería',
    },
  },
  {
    id: 'apertura_cotizacion',
    order: 2,
    timeframe: 'Semanas 1–2',
    title: 'Apertura, cotización ALS y referencia SGS Colombia',
    owner: 'Cumplimiento / Presupuesto',
    description:
      'Enviar solicitud formal a ALS Colombia; revisar Fee Schedule, Sample Submittal Form, tarifa administrativa, PREP-31, IVA (19%), custodia de pulpas y pago. Pedir referencia a SGS Colombia.',
    decisionGate: '¿Tarifas competitivas, over-limits bajo aprobación escrita y origen legal RMN/RUCOM listo?',
    checklist: [
      'Correo enviado a ALS (ISO/IEC 17025)',
      'Autorización escrita previa para over-limits solicitada',
      'Tiempo de custodia y devolución de pulpas/rechazos confirmado',
      'Cotización de referencia SGS Colombia solicitada',
    ],
    oraclePreset: {
      mineral: 'Oro Carlin / Metales RAEE',
      registry: 'RUCOM',
      query: 'requisitos trazabilidad muestras laboratorio comercialización Colombia',
    },
  },
  {
    id: 'despacho_coc',
    order: 3,
    timeframe: 'Días 1–4 de despacho',
    title: 'Envío asegurado con Cadena de Custodia (CoC)',
    owner: 'Operaciones',
    description:
      'Despachar hacia La Estrella (Antioquia) por transportadora certificada con guía asegurada, solo datos técnicos indispensables y orden de trabajo firmada. Conservar comprobante.',
    decisionGate: '¿Guía asegurada, precintos íntegros y CoC firmada?',
    checklist: [
      'CSV limpio exportado (solo códigos ciegos y parámetros)',
      'Envío asegurado por transportadora certificada',
      'Orden de trabajo / CoC firmada y archivada',
    ],
  },
  {
    id: 'seguimiento_webtrieve',
    order: 4,
    timeframe: 'Semanas 4–6',
    title: 'Seguimiento en Webtrieve™ y control QA/QC',
    owner: 'Investigación / TVEI',
    description:
      'Monitorear cada etapa en línea en Webtrieve™ y autorizar por escrito únicamente los reensayos (over-limits) que aporten valor técnico real. En fase NI 43-101 insertar blancos, duplicados y CRM.',
    decisionGate: '¿Sin sobrecostos no autorizados y resultados QA/QC consistentes?',
    checklist: [
      'Seguimiento de lote activo en Webtrieve™',
      'Reensayos/over-limits revisados antes de aprobar',
      'Controles ciegos (blancos/duplicados/CRM) planificados para NI 43-101',
    ],
  },
  {
    id: 'cierre_boveda',
    order: 5,
    timeframe: 'Cierre',
    title: 'Bóveda Privada (SHA-256), Factura CUFE y evaluación QP',
    owner: 'Dirección LuminaOfSol',
    description:
      'Descargar PDF original y tabla oficial de ALS, calcular y registrar su huella SHA-256 en la Bóveda Privada, archivar factura electrónica DIAN con CUFE y evaluar Persona Calificada (QP) independiente.',
    decisionGate: '¿Evidencia certificada, huella SHA-256 y soporte contable verificables?',
    checklist: [
      'PDF y datos tabulares originales de ALS descargados',
      'Huella SHA-256 registrada en la pestaña Bóveda',
      'Factura electrónica DIAN con CUFE archivada',
      'Evaluación de Persona Calificada (QP) para siguiente paso ante ANM',
    ],
  },
];

const DEFAULT_EMAIL_SUBJECT =
  'Solicitud de información sobre análisis y caracterización de materias primas minerales';

const DEFAULT_EMAIL_BODY = `Estimado equipo de ALS:

Mi nombre es LuminaOfSol y me encuentro desarrollando un proyecto de investigación tecnológica enfocado en la identificación, caracterización y evaluación de materias primas minerales de interés estratégico.

Estamos interesados en conocer sus servicios de laboratorio y análisis especializados para minerales como litio, cobre, oro, tierras raras y otros metales tecnológicos.

Agradecería información sobre:

- Servicios de análisis químico y caracterización mineralógica.
- Requisitos para la recepción y evaluación de muestras.
- Métodos analíticos disponibles y certificaciones aplicables (ISO/IEC 17025).
- Costes aproximados y tiempos de entrega.
- Posibilidades de colaboración técnica para proyectos de investigación.

Nuestro objetivo es desarrollar procesos de investigación respaldados por resultados verificables y documentación técnica.

Agradezco su atención y quedo atenta a su respuesta.

Atentamente,
LuminaOfSol
Fundadora | Proyecto Lumina Oráculos
Colombia`;

const STATUS_META: Record<
  StageStatus,
  { label: string; className: string; dotClass: string }
> = {
  pendiente: {
    label: 'Pendiente',
    className: 'bg-slate-900 border-slate-700 text-slate-300',
    dotClass: 'bg-slate-500',
  },
  en_curso: {
    label: 'En curso',
    className: 'bg-cyan-950/70 border-cyan-700 text-cyan-300',
    dotClass: 'bg-cyan-400',
  },
  completado: {
    label: 'Completado',
    className: 'bg-emerald-950/70 border-emerald-700 text-emerald-300',
    dotClass: 'bg-emerald-400',
  },
  bloqueado: {
    label: 'Bloqueado',
    className: 'bg-rose-950/70 border-rose-700 text-rose-300',
    dotClass: 'bg-rose-400',
  },
};

function csvSafeCell(value: string): string {
  const str = String(value ?? '');
  const trimmed = str.replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function createInitialStages(): Record<string, StageState> {
  const map: Record<string, StageState> = {};
  for (const stage of PIPELINE_STAGES) {
    map[stage.id] = { status: 'pendiente', note: '', checks: {} };
  }
  map.apertura_cotizacion = {
    status: 'en_curso',
    note: 'Borrador de solicitud ALS listo para revisión y envío.',
    checks: {},
  };
  return map;
}

function createDefaultSamples(): BlindSample[] {
  return [
    {
      id: 'sample-1',
      blindCode: 'LX-001',
      privateOrigin: '',
      matrix: 'Roca',
      weightGrams: '500',
      elements: 'Li, Cu, Au, REE',
      method: 'PREP-31 / ICP-MS',
      sealNumber: '',
      controlType: 'Muestra',
    },
    {
      id: 'sample-2',
      blindCode: 'LX-002',
      privateOrigin: '',
      matrix: 'Roca',
      weightGrams: '500',
      elements: 'Au, Ag, As, Sb',
      method: 'Ensayo al fuego + ICP',
      sealNumber: '',
      controlType: 'Muestra',
    },
    {
      id: 'sample-3',
      blindCode: 'LX-003',
      privateOrigin: '',
      matrix: 'Pulpa',
      weightGrams: '250',
      elements: 'Li, Co, Ni, REE',
      method: 'ICP-AES / ICP-MS',
      sealNumber: '',
      controlType: 'Blanco',
    },
  ];
}

function loadStoredPipeline(): StoredPipeline {
  const defaults: StoredPipeline = {
    stages: createInitialStages(),
    includeOracleContext: false,
    includePilotTerms: true,
    nitRef: '',
    sgsQuoteRef: '',
    budgetCapCop: '',
    decisionNote: '',
    samples: createDefaultSamples(),
    vault: [],
  };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<StoredPipeline>;
    const mergedStages = createInitialStages();
    if (parsed.stages && typeof parsed.stages === 'object') {
      for (const stage of PIPELINE_STAGES) {
        const entry = parsed.stages[stage.id];
        if (entry && entry.status in STATUS_META && typeof entry.note === 'string') {
          mergedStages[stage.id] = {
            status: entry.status,
            note: entry.note.slice(0, 600),
            checks:
              entry.checks && typeof entry.checks === 'object' ? entry.checks : {},
            updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : undefined,
          };
        }
      }
    }
    return {
      stages: mergedStages,
      includeOracleContext: Boolean(parsed.includeOracleContext),
      includePilotTerms:
        typeof parsed.includePilotTerms === 'boolean' ? parsed.includePilotTerms : true,
      nitRef: typeof parsed.nitRef === 'string' ? parsed.nitRef.slice(0, 40) : '',
      sgsQuoteRef: typeof parsed.sgsQuoteRef === 'string' ? parsed.sgsQuoteRef.slice(0, 120) : '',
      budgetCapCop: typeof parsed.budgetCapCop === 'string' ? parsed.budgetCapCop.slice(0, 40) : '',
      decisionNote: typeof parsed.decisionNote === 'string' ? parsed.decisionNote.slice(0, 600) : '',
      samples: Array.isArray(parsed.samples) ? parsed.samples.slice(0, 100) : createDefaultSamples(),
      vault: Array.isArray(parsed.vault) ? parsed.vault.slice(0, 100) : [],
    };
  } catch {
    return defaults;
  }
}

async function computeFileSha256(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await window.crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(digest));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export default function OracleDecisionPipeline({
  oracleContext,
  onSyncOracle,
}: OracleDecisionPipelineProps) {
  const [subView, setSubView] = useState<'plan' | 'blind' | 'vault'>('plan');
  const [pipeline, setPipeline] = useState<StoredPipeline>(() => loadStoredPipeline());
  const [subject, setSubject] = useState<string>(DEFAULT_EMAIL_SUBJECT);
  const [body, setBody] = useState<string>(DEFAULT_EMAIL_BODY);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState<boolean>(false);
  const [showPrivateOrigins, setShowPrivateOrigins] = useState<boolean>(false);

  // Vault SHA-256 form state
  const [vaultWorkOrder, setVaultWorkOrder] = useState<string>('');
  const [vaultCufe, setVaultCufe] = useState<string>('');
  const [hashingFile, setHashingFile] = useState<boolean>(false);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(pipeline));
    } catch {
      // Ignore storage quota / privacy restrictions
    }
  }, [pipeline]);

  const composedBody = useMemo(() => {
    const parts: string[] = [body.trim()];

    if (pipeline.includePilotTerms) {
      parts.push(
        [
          '',
          '--- Condiciones del lote piloto y facturación ---',
          '- Inicio con lote piloto pequeño (3–5 muestras codificadas LX-XXX).',
          '- Detallar tarifa fija administrativa, preparación física (ej. PREP-31), tiempos de entrega, IVA (19%) y política de pago.',
          '- Solicito consulta y aprobación escrita previa antes de ejecutar cualquier reensayo adicional (over-limit).',
          '- Informar tiempo de custodia y costo de devolución de pulpas y rechazos sobrantes.',
          '- Confirmar emisión de factura electrónica con CUFE verificable (recepción en La Estrella, Antioquia).',
          pipeline.nitRef.trim() ? `- Referencia de facturación (NIT): ${pipeline.nitRef.trim()}` : null,
        ]
          .filter(Boolean)
          .join('\n')
      );
    }

    if (pipeline.includeOracleContext) {
      parts.push(
        [
          '',
          '--- Referencia técnica actual (Proyecto Lumina Oráculos) ---',
          `Mineral / Material de interés: ${oracleContext.mineral}`,
          `Registro de referencia: ${oracleContext.registry}`,
          `Región / Departamento: ${oracleContext.region}`,
          oracleContext.query ? `Referencia / Consulta: ${oracleContext.query}` : null,
          oracleContext.lastConsultedAt
            ? `Última consulta en oráculo: ${new Date(oracleContext.lastConsultedAt).toLocaleString()} (${oracleContext.lastSourcesCount ?? 0} fuentes públicas)`
            : null,
        ]
          .filter(Boolean)
          .join('\n')
      );
    }

    return parts.join('\n');
  }, [body, pipeline.includePilotTerms, pipeline.includeOracleContext, pipeline.nitRef, oracleContext]);

  const completedCount = PIPELINE_STAGES.filter(
    (s) => pipeline.stages[s.id]?.status === 'completado'
  ).length;
  const blockedStage = PIPELINE_STAGES.find(
    (s) => pipeline.stages[s.id]?.status === 'bloqueado'
  );
  const nextPendingStage = PIPELINE_STAGES.find(
    (s) => pipeline.stages[s.id]?.status !== 'completado'
  );
  const progressPct = Math.round((completedCount / PIPELINE_STAGES.length) * 100);

  const recommendedDecision = useMemo(() => {
    if (blockedStage) {
      return {
        tone: 'border-rose-800/80 bg-rose-950/25 text-rose-200',
        title: `Acción requerida: resolver bloqueo en Paso ${blockedStage.order} (${blockedStage.timeframe})`,
        detail: `No despachar ni autorizar sobrecostos hasta desbloquear "${blockedStage.title}".`,
      };
    }
    if (completedCount === PIPELINE_STAGES.length) {
      return {
        tone: 'border-emerald-800/80 bg-emerald-950/25 text-emerald-200',
        title: 'Plan de 5 pasos completado — listo para validación QP / ANM',
        detail: `Bóveda con ${pipeline.vault.length} documento(s) SHA-256 registrado(s).`,
      };
    }
    if (nextPendingStage) {
      return {
        tone: 'border-cyan-900/70 bg-cyan-950/20 text-cyan-100',
        title: `Siguiente paso: ${nextPendingStage.timeframe} · ${nextPendingStage.title}`,
        detail: nextPendingStage.decisionGate,
      };
    }
    return {
      tone: 'border-slate-800 bg-slate-900/40 text-slate-200',
      title: 'Secuencia lista para iniciar',
      detail: 'Comienza con el lote piloto de 3–5 muestras codificadas.',
    };
  }, [blockedStage, completedCount, nextPendingStage, pipeline.vault.length]);

  const updateStage = (id: string, patch: Partial<StageState>) => {
    setPipeline((prev) => ({
      ...prev,
      stages: {
        ...prev.stages,
        [id]: {
          ...prev.stages[id],
          ...patch,
          updatedAt: new Date().toISOString(),
        },
      },
    }));
  };

  const toggleCheck = (stageId: string, label: string) => {
    setPipeline((prev) => {
      const stage = prev.stages[stageId] ?? { status: 'pendiente', note: '', checks: {} };
      return {
        ...prev,
        stages: {
          ...prev.stages,
          [stageId]: {
            ...stage,
            checks: {
              ...stage.checks,
              [label]: !stage.checks[label],
            },
            updatedAt: new Date().toISOString(),
          },
        },
      };
    });
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Clipboard may be blocked inside restricted iframe
    }
  };

  const handleDownloadTxt = () => {
    const fullText = `Asunto: ${subject}\n\n${composedBody}\n`;
    const blob = new Blob([fullText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'solicitud_ALS_LuminaOfSol.txt';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2000);
  };

  // Blind sample helpers
  const addBlindSample = () => {
    const nextIdx = pipeline.samples.length + 1;
    const padded = String(nextIdx).padStart(3, '0');
    const newSample: BlindSample = {
      id: `sample-${Date.now()}`,
      blindCode: `LX-${padded}`,
      privateOrigin: '',
      matrix: 'Roca',
      weightGrams: '500',
      elements: 'Li, Cu, Au, REE',
      method: 'PREP-31 / ICP-MS',
      sealNumber: '',
      controlType: 'Muestra',
    };
    setPipeline((prev) => ({ ...prev, samples: [...prev.samples, newSample] }));
  };

  const updateBlindSample = (id: string, patch: Partial<BlindSample>) => {
    setPipeline((prev) => ({
      ...prev,
      samples: prev.samples.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const removeBlindSample = (id: string) => {
    setPipeline((prev) => ({
      ...prev,
      samples: prev.samples.filter((s) => s.id !== id),
    }));
  };

  const handleExportSanitizedAlsCsv = () => {
    // STRICTLY EXCLUDES privateOrigin and controlType (so CRM/blanks stay blind!)
    const header = ['Codigo_Ciego', 'Matriz', 'Peso_g', 'Elementos_Solicitados', 'Metodo_Sugerido', 'Precinto'];
    const rows = pipeline.samples.map((s) =>
      [s.blindCode, s.matrix, s.weightGrams, s.elements, s.method, s.sealNumber]
        .map(csvSafeCell)
        .join(',')
    );
    const csv = `\uFEFF${header.join(',')}\n${rows.join('\n')}\n`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ALS_lista_muestras_ciegas.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Vault SHA-256 handler (100% browser-local)
  const handleHashFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setVaultError(null);
    setHashingFile(true);
    try {
      const sha256 = await computeFileSha256(file);
      const record: VaultRecord = {
        id: `vault-${Date.now()}`,
        fileName: file.name,
        fileSizeBytes: file.size,
        sha256,
        cufeRef: vaultCufe.trim().slice(0, 120),
        workOrder: vaultWorkOrder.trim().slice(0, 80),
        registeredAt: new Date().toISOString(),
      };
      setPipeline((prev) => ({ ...prev, vault: [record, ...prev.vault].slice(0, 100) }));
      setVaultCufe('');
      setVaultWorkOrder('');
    } catch (err: unknown) {
      setVaultError(
        err instanceof Error
          ? err.message
          : 'No se pudo calcular la huella SHA-256 en este navegador.'
      );
    } finally {
      setHashingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExportVaultJson = () => {
    const payload = {
      project: 'LuminaOfSol · Lumina Oráculos',
      standard: 'ISO/IEC 17025 / NI 43-101 Evidence Index',
      exportedAt: new Date().toISOString(),
      records: pipeline.vault,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'boveda_sha256_ALS_NI43101.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-2.5 flex-1 min-h-0 overflow-hidden">
      {/* Compact Internal Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubView('plan')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-mono border cursor-pointer transition-colors ${
              subView === 'plan'
                ? 'bg-cyan-950/80 border-cyan-500 text-cyan-200'
                : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <GitBranch className="w-3 h-3" /> Plan 5 Pasos y Carta ALS
          </button>
          <button
            type="button"
            onClick={() => setSubView('blind')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-mono border cursor-pointer transition-colors ${
              subView === 'blind'
                ? 'bg-cyan-950/80 border-cyan-500 text-cyan-200'
                : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <ShieldCheck className="w-3 h-3" /> Códigos Ciegos ({pipeline.samples.length})
          </button>
          <button
            type="button"
            onClick={() => setSubView('vault')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-mono border cursor-pointer transition-colors ${
              subView === 'vault'
                ? 'bg-cyan-950/80 border-cyan-500 text-cyan-200'
                : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Lock className="w-3 h-3" /> Bóveda SHA-256 ({pipeline.vault.length})
          </button>
        </div>

        <span className="text-[9.5px] font-mono text-emerald-300/90 flex items-center gap-1">
          <Lock className="w-3 h-3" /> Custodia 100% local en navegador
        </span>
      </div>

      {/* VIEW 1: 5-STEP PLAN + LETTER */}
      {subView === 'plan' && (
        <div className="flex-1 grid grid-cols-1 xl:grid-cols-12 gap-3 min-h-0 overflow-y-auto pr-0.5">
          <div className="xl:col-span-7 flex flex-col gap-2.5">
            {/* Progress & Financial Controls Summary */}
            <div className="bg-[#111111] border border-slate-800 rounded-lg p-3 flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-cyan-400" />
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-100">
                    Plan Operativo ALS (ISO/IEC 17025 · NI 43-101)
                  </span>
                </div>
                <span className="text-[10px] font-mono text-cyan-300">
                  {completedCount}/{PIPELINE_STAGES.length} pasos ({progressPct}%)
                </span>
              </div>

              <div className="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                <div
                  className="h-full bg-cyan-500 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className={`rounded-md border px-2.5 py-2 flex items-start gap-2 text-[11px] ${recommendedDecision.tone}`}>
                {blockedStage ? (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                ) : completedCount === PIPELINE_STAGES.length ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-semibold">{recommendedDecision.title}</div>
                  <div className="text-[10px] opacity-85 mt-0.5">{recommendedDecision.detail}</div>
                </div>
              </div>

              {/* Financial & Benchmarking Strip (zero hardcoded personal data) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                <div className="flex flex-col gap-0.5">
                  <label className="text-[9px] font-mono text-slate-400 uppercase">
                    Tope presupuesto piloto (COP)
                  </label>
                  <input
                    type="text"
                    value={pipeline.budgetCapCop}
                    onChange={(e) =>
                      setPipeline((prev) => ({
                        ...prev,
                        budgetCapCop: e.target.value.slice(0, 40),
                      }))
                    }
                    placeholder="Ej. Sin deuda · tope fijo"
                    className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[10px] font-mono text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyan-600"
                  />
                </div>
                <div className="flex flex-col gap-0.5">
                  <label className="text-[9px] font-mono text-slate-400 uppercase">
                    NIT para Factura DIAN / CUFE
                  </label>
                  <input
                    type="text"
                    value={pipeline.nitRef}
                    onChange={(e) =>
                      setPipeline((prev) => ({
                        ...prev,
                        nitRef: e.target.value.slice(0, 40),
                      }))
                    }
                    placeholder="Tu NIT local (opcional)"
                    className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[10px] font-mono text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyan-600"
                  />
                </div>
                <div className="flex flex-col gap-0.5">
                  <label className="text-[9px] font-mono text-slate-400 uppercase">
                    Ref. cotización SGS Colombia
                  </label>
                  <input
                    type="text"
                    value={pipeline.sgsQuoteRef}
                    onChange={(e) =>
                      setPipeline((prev) => ({
                        ...prev,
                        sgsQuoteRef: e.target.value.slice(0, 120),
                      }))
                    }
                    placeholder="Tarifa / plazo comparativo"
                    className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[10px] font-mono text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyan-600"
                  />
                </div>
              </div>
            </div>

            {/* 5 Operational Stages */}
            <div className="flex flex-col gap-2">
              {PIPELINE_STAGES.map((stage) => {
                const state = pipeline.stages[stage.id] ?? { status: 'pendiente', note: '', checks: {} };
                const meta = STATUS_META[state.status];

                return (
                  <div
                    key={stage.id}
                    className="bg-[#111111] border border-slate-800/90 rounded-lg p-2.5 flex flex-col gap-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="w-5 h-5 rounded bg-slate-900 border border-slate-700 text-[10px] font-mono text-cyan-300 flex items-center justify-center shrink-0">
                            {stage.order}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[9px] font-mono text-cyan-300 shrink-0">
                            {stage.timeframe}
                          </span>
                          <span className="text-[11.5px] font-semibold text-slate-100 leading-tight">
                            {stage.title}
                          </span>
                        </div>
                        <p className="text-[10.5px] text-slate-400 mt-1 leading-snug">
                          {stage.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-mono ${meta.className}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                          {meta.label}
                        </span>
                        <select
                          value={state.status}
                          onChange={(e) =>
                            updateStage(stage.id, { status: e.target.value as StageStatus })
                          }
                          aria-label={`Estado de ${stage.title}`}
                          className="bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-[10px] font-mono text-slate-200 focus:outline-none focus:border-cyan-500"
                        >
                          <option value="pendiente">Pendiente</option>
                          <option value="en_curso">En curso</option>
                          <option value="completado">Completado</option>
                          <option value="bloqueado">Bloqueado</option>
                        </select>
                      </div>
                    </div>

                    {/* Stage QA/QC Checklist */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 bg-slate-950/60 border border-slate-800/70 rounded p-2">
                      {stage.checklist.map((item) => (
                        <label
                          key={item}
                          className="flex items-start gap-1.5 text-[10px] text-slate-300 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(state.checks?.[item])}
                            onChange={() => toggleCheck(stage.id, item)}
                            className="mt-0.5 accent-cyan-500 shrink-0"
                          />
                          <span
                            className={
                              state.checks?.[item] ? 'line-through text-slate-500' : ''
                            }
                          >
                            {item}
                          </span>
                        </label>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[9.5px] font-mono text-slate-500">
                      <span>Criterio: {stage.decisionGate}</span>
                      <span className="text-slate-400 shrink-0">Resp.: {stage.owner}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={state.note}
                        onChange={(e) => updateStage(stage.id, { note: e.target.value })}
                        placeholder="Nota / guía CoC / radicado Webtrieve™ / fecha..."
                        maxLength={600}
                        className="flex-1 min-w-[200px] bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[10.5px] font-mono text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyan-600"
                      />
                      {stage.oraclePreset && (
                        <button
                          type="button"
                          onClick={() => onSyncOracle(stage.oraclePreset!)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-mono bg-cyan-950/70 border border-cyan-700/80 text-cyan-200 hover:bg-cyan-900/70 cursor-pointer transition-colors shrink-0"
                        >
                          <Search className="w-3 h-3" /> Consultar Oráculo
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Executive Decision Note */}
            <div className="bg-[#111111] border border-slate-800 rounded-lg p-2.5 flex flex-col gap-1.5">
              <label
                htmlFor="lumina-decision-note"
                className="text-[10px] font-mono uppercase text-slate-400 flex items-center gap-1.5"
              >
                <ClipboardCheck className="w-3.5 h-3.5 text-cyan-400" />
                Registro de Decisión Estratégica / QP Independiente
              </label>
              <textarea
                id="lumina-decision-note"
                rows={2}
                value={pipeline.decisionNote}
                onChange={(e) =>
                  setPipeline((prev) => ({
                    ...prev,
                    decisionNote: e.target.value.slice(0, 600),
                  }))
                }
                placeholder="Ej. Aprobar lote piloto tras comparar cotizaciones ALS vs. SGS; definir si se requiere QP para fase ANM."
                className="w-full bg-[#07090d] border border-slate-800 rounded p-2 text-[11px] font-mono text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyan-600 resize-y"
              />
            </div>
          </div>

          {/* Right: Formal ALS Request Letter */}
          <div className="xl:col-span-5 flex flex-col gap-2.5">
            <div className="bg-[#111111] border border-cyan-900/60 rounded-lg p-3 flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FlaskConical className="w-4 h-4 text-cyan-400 shrink-0" />
                  <div className="min-w-0">
                    <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-100 truncate">
                      Solicitud Formal · ALS Colombia
                    </h4>
                    <p className="text-[9.5px] font-mono text-slate-400 truncate">
                      La Estrella, Antioquia · ISO/IEC 17025
                    </p>
                  </div>
                </div>
                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
                  Sin datos sensibles
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="als-subject"
                  className="text-[9.5px] font-mono uppercase text-slate-400"
                >
                  Asunto
                </label>
                <input
                  id="als-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-[11px] text-slate-100 font-mono focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="als-body"
                  className="text-[9.5px] font-mono uppercase text-slate-400 flex items-center justify-between"
                >
                  <span>Cuerpo base del mensaje</span>
                  <span className="text-slate-500 normal-case">
                    Total final: {composedBody.length} chars
                  </span>
                </label>
                <textarea
                  id="als-body"
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={11}
                  className="w-full bg-[#07090d] border border-slate-800 rounded p-2.5 text-[11px] text-slate-200 leading-relaxed focus:outline-none focus:border-cyan-600 resize-y"
                />
              </div>

              {/* Toggles */}
              <div className="flex flex-col gap-1.5">
                <label className="flex items-start gap-2 text-[10.5px] text-slate-300 bg-slate-900/60 border border-slate-800 rounded px-2.5 py-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pipeline.includePilotTerms}
                    onChange={(e) =>
                      setPipeline((prev) => ({
                        ...prev,
                        includePilotTerms: e.target.checked,
                      }))
                    }
                    className="mt-0.5 accent-cyan-500"
                  />
                  <span>
                    Anexar cláusulas de control (lote piloto 3–5, PREP-31, autorización escrita de{' '}
                    <span className="font-mono text-cyan-300">over-limits</span>, custodia de pulpas y
                    factura con CUFE)
                  </span>
                </label>

                <label className="flex items-start gap-2 text-[10.5px] text-slate-300 bg-slate-900/60 border border-slate-800 rounded px-2.5 py-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pipeline.includeOracleContext}
                    onChange={(e) =>
                      setPipeline((prev) => ({
                        ...prev,
                        includeOracleContext: e.target.checked,
                      }))
                    }
                    className="mt-0.5 accent-cyan-500"
                  />
                  <span>
                    Anexar referencia actual del oráculo (
                    <span className="text-cyan-300 font-mono">
                      {oracleContext.mineral} · {oracleContext.registry}
                    </span>
                    )
                  </span>
                </label>
              </div>

              {(pipeline.includePilotTerms || pipeline.includeOracleContext) && (
                <div className="bg-slate-950/80 border border-slate-800 rounded p-2 text-[9.5px] font-mono text-slate-400 whitespace-pre-line max-h-32 overflow-y-auto">
                  <div className="text-cyan-400 mb-1 flex items-center gap-1">
                    <FileText className="w-3 h-3" /> Anexos incluidos al copiar/descargar:
                  </div>
                  {composedBody.slice(body.trim().length).trim()}
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => copyText('letter', `Asunto: ${subject}\n\n${composedBody}`)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded text-[11px] font-mono bg-cyan-950/90 border border-cyan-600/80 text-cyan-200 hover:bg-cyan-900/80 cursor-pointer transition-colors"
                >
                  {copiedKey === 'letter' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" /> Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Copiar correo
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleDownloadTxt}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-[11px] font-mono bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-600 hover:text-cyan-200 cursor-pointer transition-colors"
                >
                  {downloaded ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" /> Descargado
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5" /> .txt
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSubject(DEFAULT_EMAIL_SUBJECT);
                    setBody(DEFAULT_EMAIL_BODY);
                  }}
                  title="Restablecer redacción original"
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded text-[10.5px] font-mono bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: BLIND SAMPLE CUSTODY MANAGER */}
      {subView === 'blind' && (
        <div className="flex-1 flex flex-col gap-2.5 min-h-0 overflow-y-auto pr-0.5">
          <div className="bg-[#111111] border border-cyan-900/60 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-100 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-cyan-400" />
                Tabla de Códigos Ciegos (Secreto Comercial)
              </h4>
              <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                Al exportar CSV para ALS, se excluyen automáticamente la columna privada de origen y el tipo de control (CRM / Blanco / Duplicado).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowPrivateOrigins((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-mono bg-slate-900 border border-slate-700 text-slate-300 hover:text-cyan-200 cursor-pointer"
              >
                {showPrivateOrigins ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                {showPrivateOrigins ? 'Ocultar origen privado' : 'Mostrar origen privado'}
              </button>
              <button
                type="button"
                onClick={addBlindSample}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-mono bg-slate-900 border border-slate-700 text-cyan-300 hover:border-cyan-600 cursor-pointer"
              >
                <Plus className="w-3 h-3" /> Agregar muestra
              </button>
              <button
                type="button"
                onClick={handleExportSanitizedAlsCsv}
                disabled={pipeline.samples.length === 0}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-mono bg-cyan-950/90 border border-cyan-600 text-cyan-200 hover:bg-cyan-900/80 disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-3 h-3" /> Exportar CSV para ALS
              </button>
            </div>
          </div>

          <div className="bg-[#111111] border border-slate-800 rounded-lg overflow-x-auto">
            <table className="w-full text-left border-collapse text-[10.5px] font-mono">
              <thead className="bg-slate-900/90 border-b border-slate-800 text-slate-400 uppercase text-[9.5px]">
                <tr>
                  <th className="p-2">Código ciego</th>
                  <th className="p-2 text-amber-300/90">Origen privado (solo tuyo)</th>
                  <th className="p-2 text-amber-300/90">Control QA/QC</th>
                  <th className="p-2">Matriz</th>
                  <th className="p-2">Peso (g)</th>
                  <th className="p-2">Elementos</th>
                  <th className="p-2">Método</th>
                  <th className="p-2">Precinto</th>
                  <th className="p-2 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {pipeline.samples.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-900/40">
                    <td className="p-1.5">
                      <input
                        type="text"
                        value={s.blindCode}
                        onChange={(e) => updateBlindSample(s.id, { blindCode: e.target.value })}
                        className="w-20 bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-cyan-300 focus:outline-none focus:border-cyan-600"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type={showPrivateOrigins ? 'text' : 'password'}
                        value={s.privateOrigin}
                        onChange={(e) =>
                          updateBlindSample(s.id, { privateOrigin: e.target.value })
                        }
                        placeholder="No se exporta"
                        className="w-36 bg-slate-950 border border-amber-900/50 rounded px-1.5 py-1 text-amber-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-500"
                      />
                    </td>
                    <td className="p-1.5">
                      <select
                        value={s.controlType}
                        onChange={(e) =>
                          updateBlindSample(s.id, {
                            controlType: e.target.value as BlindSample['controlType'],
                          })
                        }
                        className="bg-slate-950 border border-amber-900/50 rounded px-1.5 py-1 text-amber-200 focus:outline-none focus:border-amber-500"
                      >
                        <option value="Muestra">Muestra</option>
                        <option value="Blanco">Blanco</option>
                        <option value="Duplicado">Duplicado</option>
                        <option value="CRM">CRM</option>
                      </select>
                    </td>
                    <td className="p-1.5">
                      <select
                        value={s.matrix}
                        onChange={(e) =>
                          updateBlindSample(s.id, {
                            matrix: e.target.value as BlindSample['matrix'],
                          })
                        }
                        className="bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-slate-200 focus:outline-none focus:border-cyan-600"
                      >
                        <option value="Roca">Roca</option>
                        <option value="Pulpa">Pulpa</option>
                        <option value="Concentrado">Concentrado</option>
                        <option value="RAEE / Electrónico">RAEE / Electrónico</option>
                      </select>
                    </td>
                    <td className="p-1.5">
                      <input
                        type="text"
                        value={s.weightGrams}
                        onChange={(e) => updateBlindSample(s.id, { weightGrams: e.target.value })}
                        className="w-16 bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-slate-200 focus:outline-none focus:border-cyan-600"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="text"
                        value={s.elements}
                        onChange={(e) => updateBlindSample(s.id, { elements: e.target.value })}
                        className="w-32 bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-slate-200 focus:outline-none focus:border-cyan-600"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="text"
                        value={s.method}
                        onChange={(e) => updateBlindSample(s.id, { method: e.target.value })}
                        className="w-32 bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-slate-200 focus:outline-none focus:border-cyan-600"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="text"
                        value={s.sealNumber}
                        onChange={(e) => updateBlindSample(s.id, { sealNumber: e.target.value })}
                        placeholder="Nº precinto"
                        className="w-24 bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyan-600"
                      />
                    </td>
                    <td className="p-1.5 text-right">
                      <button
                        type="button"
                        onClick={() => removeBlindSample(s.id)}
                        aria-label={`Eliminar ${s.blindCode}`}
                        className="p-1 rounded text-slate-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[9.5px] font-mono text-slate-500">
            Recuerda: las columnas en ámbar (<strong className="text-amber-300/80">Origen privado</strong> y{' '}
            <strong className="text-amber-300/80">Control QA/QC</strong>) se guardan solo en tu navegador y jamás se incluyen en el CSV enviado a ALS.
          </p>
        </div>
      )}

      {/* VIEW 3: PRIVATE SHA-256 VAULT */}
      {subView === 'vault' && (
        <div className="flex-1 flex flex-col gap-2.5 min-h-0 overflow-y-auto pr-0.5">
          <div className="bg-[#111111] border border-cyan-900/60 rounded-lg p-3 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-100 flex items-center gap-1.5">
                  <FileCheck2 className="w-4 h-4 text-cyan-400" />
                  Bóveda Privada SHA-256 (Evidencia NI 43-101 / DIAN)
                </h4>
                <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                  Calcula la huella criptográfica SHA-256 real directamente en tu navegador sin subir archivos a ningún servidor externo.
                </p>
              </div>
              {pipeline.vault.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportVaultJson}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-mono bg-slate-900 border border-slate-700 text-cyan-300 hover:border-cyan-600 cursor-pointer"
                >
                  <Download className="w-3 h-3" /> Exportar índice JSON
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={vaultWorkOrder}
                onChange={(e) => setVaultWorkOrder(e.target.value)}
                placeholder="Orden Webtrieve™ (ej. ME26001234)"
                maxLength={80}
                className="bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-[10.5px] font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500"
              />
              <input
                type="text"
                value={vaultCufe}
                onChange={(e) => setVaultCufe(e.target.value)}
                placeholder="CUFE factura electrónica DIAN (opcional)"
                maxLength={120}
                className="bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-[10.5px] font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500"
              />
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.csv,.xlsx,.xls,.json,.txt"
                  onChange={handleHashFile}
                  className="hidden"
                  id="vault-sha256-input"
                />
                <label
                  htmlFor="vault-sha256-input"
                  className="w-full h-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded text-[10.5px] font-mono bg-cyan-950/90 border border-cyan-600 text-cyan-200 hover:bg-cyan-900/80 cursor-pointer transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {hashingFile ? 'Calculando SHA-256…' : 'Sellar PDF / CSV local'}
                </label>
              </div>
            </div>

            {vaultError && (
              <div className="bg-rose-950/40 border border-rose-800/80 rounded px-2.5 py-1.5 text-[10.5px] text-rose-200">
                {vaultError}
              </div>
            )}
          </div>

          {pipeline.vault.length === 0 ? (
            <div className="bg-[#111111] border border-dashed border-slate-800 rounded-lg p-6 text-center text-xs text-slate-400">
              Aún no hay certificados sellados. Cuando descargues tu informe PDF/CSV oficial de{' '}
              <strong className="text-cyan-300">Webtrieve™</strong>, selecciónalo arriba para
              registrar su huella <code className="text-cyan-300">SHA-256</code> y su referencia
              CUFE.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {pipeline.vault.map((rec) => (
                <div
                  key={rec.id}
                  className="bg-[#111111] border border-slate-800 rounded-lg p-2.5 flex flex-col gap-1.5 font-mono text-[10px]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-100 font-semibold truncate">{rec.fileName}</span>
                    <div className="flex items-center gap-2 shrink-0 text-slate-500">
                      <span>{(rec.fileSizeBytes / 1024).toFixed(1)} KB</span>
                      <span>{new Date(rec.registeredAt).toLocaleString()}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setPipeline((prev) => ({
                            ...prev,
                            vault: prev.vault.filter((v) => v.id !== rec.id),
                          }))
                        }
                        aria-label={`Eliminar registro ${rec.fileName}`}
                        className="text-slate-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950 border border-slate-800 rounded px-2 py-1">
                    <code className="text-emerald-300 break-all">SHA-256: {rec.sha256}</code>
                    <button
                      type="button"
                      onClick={() => copyText(rec.id, rec.sha256)}
                      className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 cursor-pointer shrink-0"
                    >
                      {copiedKey === rec.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" /> Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" /> Copiar
                        </>
                      )}
                    </button>
                  </div>
                  {(rec.workOrder || rec.cufeRef) && (
                    <div className="flex flex-wrap gap-3 text-slate-400 text-[9.5px]">
                      {rec.workOrder && <span>Orden ALS: {rec.workOrder}</span>}
                      {rec.cufeRef && <span>CUFE DIAN: {rec.cufeRef}</span>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
