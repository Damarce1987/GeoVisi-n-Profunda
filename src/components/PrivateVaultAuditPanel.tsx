import { useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  FileCheck2,
  FolderGit2,
  Layers,
  Lock,
  Scale,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';

export type VaultLabProvider = 'ALS Global' | 'SGS Colombia' | 'Otro acreditado';
export type VaultAuditStatus =
  | 'pendiente_revision'
  | 'verificado_interno'
  | 'observacion_qaqc'
  | 'rechazado';

export interface VaultAuditRecord {
  id: string;
  fileName: string;
  fileSizeBytes: number;
  sha256: string;
  cufeRef: string;
  workOrder: string;
  registeredAt: string;
  laboratory?: VaultLabProvider;
  iso17025Ref?: string;
  auditStatus?: VaultAuditStatus;
  auditNote?: string;
  verifiedBy?: string;
  verifiedAt?: string;
}

interface PrivateVaultAuditPanelProps {
  vault: VaultAuditRecord[];
  anmLocalStatus: string;
  onChangeAnmLocalStatus: (val: string) => void;
  onAddRecord: (record: VaultAuditRecord) => void;
  onUpdateRecord: (id: string, patch: Partial<VaultAuditRecord>) => void;
  onDeleteRecord: (id: string) => void;
}

const AUDIT_STATUS_META: Record<
  VaultAuditStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  pendiente_revision: {
    label: 'Pendiente revisión',
    badgeClass: 'bg-slate-900 border-slate-700 text-slate-300',
    dotClass: 'bg-slate-400',
  },
  verificado_interno: {
    label: 'Verificado interno',
    badgeClass: 'bg-emerald-950/60 border-emerald-700 text-emerald-300',
    dotClass: 'bg-emerald-400',
  },
  observacion_qaqc: {
    label: 'Observación QA/QC',
    badgeClass: 'bg-amber-950/60 border-amber-700 text-amber-300',
    dotClass: 'bg-amber-400',
  },
  rechazado: {
    label: 'Rechazado',
    badgeClass: 'bg-rose-950/60 border-rose-700 text-rose-300',
    dotClass: 'bg-rose-400',
  },
};

const REPO_ARCHITECTURE_BLUEPRINT = [
  {
    name: '1. Control Plane y Documentación Canónica',
    role: 'Inventario, reglas de auditoría, NI 43-101, bóveda SHA-256 y mapa de URLs verificadas.',
    syncRule: 'Fuente única de verdad (Fase 1). Aquí va la documentación institucional antes de publicar en GitBook.',
    tag: 'PRIORIDAD LOCAL',
  },
  {
    name: '2. Visor 3D Geoespacial (Cesium / TVEI / PGA)',
    role: 'Visualización histórica en Cesium, capas sísmicas LoRaWAN y tensores electromagnéticos.',
    syncRule: 'Separado de cualquier web de trading cripto. Consume solo datos validados o etiquetados como referencia.',
    tag: 'AISLADO DEL TRADING',
  },
  {
    name: '3. Adaptadores de Oráculos y Gerrit-IA',
    role: 'Conectores ANM / AnnA Minería, RUCOM, SGC, ANLA y auditor multi-LLM (Gemini/OpenAI/Anthropic/Ollama).',
    syncRule: 'Sin claves en frontend; cada proveedor detrás de adaptadores con trazabilidad y reintentos.',
    tag: 'FASE 3–4',
  },
  {
    name: '4. Capa RWA / Tokenización (Separada)',
    role: 'Cumplimiento, custodia, contratos Solana (mainnet/devnet aislados) y marco contable de activo intangible.',
    syncRule: 'Solo conectar cuando exista evidencia física certificada (ALS/SGS + QP + trazabilidad RMN/RUCOM).',
    tag: 'FASE 5',
  },
];

async function computeFileSha256(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await window.crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(digest));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

function csvSafeCell(value: string | number): string {
  const str = String(value ?? '');
  const trimmed = str.replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export default function PrivateVaultAuditPanel({
  vault,
  anmLocalStatus,
  onChangeAnmLocalStatus,
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
}: PrivateVaultAuditPanelProps) {
  const [laboratory, setLaboratory] = useState<VaultLabProvider>('ALS Global');
  const [workOrder, setWorkOrder] = useState('');
  const [cufeRef, setCufeRef] = useState('');
  const [iso17025Ref, setIso17025Ref] = useState('ISO/IEC 17025');
  const [verifierName, setVerifierName] = useState('');
  const [hashingFile, setHashingFile] = useState(false);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Live integrity re-verification state
  const [verifyFeedback, setVerifyFeedback] = useState<{
    recordId: string;
    match: boolean;
    computedHash: string;
    checkedFile: string;
  } | null>(null);

  const [showBlueprint, setShowBlueprint] = useState(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const alsCount = vault.filter((r) => (r.laboratory ?? 'ALS Global') === 'ALS Global').length;
  const sgsCount = vault.filter((r) => r.laboratory === 'SGS Colombia').length;
  const verifiedCount = vault.filter((r) => r.auditStatus === 'verificado_interno').length;
  const flaggedCount = vault.filter(
    (r) => r.auditStatus === 'observacion_qaqc' || r.auditStatus === 'rechazado'
  ).length;

  const handleSealFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setVaultError(null);
    setHashingFile(true);
    try {
      const sha256 = await computeFileSha256(file);
      const record: VaultAuditRecord = {
        id: `vault-${Date.now()}`,
        fileName: file.name,
        fileSizeBytes: file.size,
        sha256,
        cufeRef: cufeRef.trim().slice(0, 120),
        workOrder: workOrder.trim().slice(0, 80),
        registeredAt: new Date().toISOString(),
        laboratory,
        iso17025Ref: iso17025Ref.trim().slice(0, 80) || 'ISO/IEC 17025',
        auditStatus: 'pendiente_revision',
        auditNote: '',
        verifiedBy: verifierName.trim().slice(0, 80),
      };
      onAddRecord(record);
      setWorkOrder('');
      setCufeRef('');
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

  const handleVerifyIntegrity = async (rec: VaultAuditRecord, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const computedHash = await computeFileSha256(file);
      const match = computedHash.toLowerCase() === rec.sha256.toLowerCase();
      setVerifyFeedback({
        recordId: rec.id,
        match,
        computedHash,
        checkedFile: file.name,
      });
    } catch {
      setVaultError('No se pudo verificar la integridad del archivo seleccionado.');
    } finally {
      e.target.value = '';
    }
  };

  const copyHash = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Clipboard may be blocked in restricted iframe
    }
  };

  const handleExportJson = () => {
    const payload = {
      project: 'LuminaOfSol · Control Plane Local (ANM / RUCOM / ISO 17025)',
      anmLocalStatus: anmLocalStatus || 'No registrado',
      exportedAt: new Date().toISOString(),
      summary: {
        totalSealed: vault.length,
        alsGlobal: alsCount,
        sgsColombia: sgsCount,
        verifiedInternal: verifiedCount,
        flaggedOrRejected: flaggedCount,
      },
      records: vault,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'boveda_auditoria_ALS_SGS_SHA256.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const header = [
      'Archivo',
      'Laboratorio',
      'Orden_Trabajo',
      'Norma',
      'Estado_Auditoria',
      'SHA256',
      'CUFE_DIAN',
      'Revisor',
      'Nota_Auditoria',
      'Fecha_Sellado',
    ];
    const rows = vault.map((r) =>
      [
        r.fileName,
        r.laboratory ?? 'ALS Global',
        r.workOrder,
        r.iso17025Ref ?? 'ISO/IEC 17025',
        AUDIT_STATUS_META[r.auditStatus ?? 'pendiente_revision'].label,
        r.sha256,
        r.cufeRef,
        r.verifiedBy ?? '',
        r.auditNote ?? '',
        r.registeredAt,
      ]
        .map(csvSafeCell)
        .join(',')
    );
    const blob = new Blob([`\uFEFF${header.join(',')}\n${rows.join('\n')}\n`], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'auditoria_certificados_ALS_SGS.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 flex flex-col gap-2.5 min-h-0 overflow-y-auto pr-0.5">
      {/* KPI Audit Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono">
        <div className="bg-[#111111] border border-slate-800 rounded-lg p-2">
          <div className="text-[9px] text-slate-400 uppercase">Total sellados</div>
          <div className="text-base font-bold text-slate-100">{vault.length}</div>
        </div>
        <div className="bg-[#111111] border border-cyan-900/60 rounded-lg p-2">
          <div className="text-[9px] text-cyan-400 uppercase">ALS Global</div>
          <div className="text-base font-bold text-cyan-200">{alsCount}</div>
        </div>
        <div className="bg-[#111111] border border-indigo-900/60 rounded-lg p-2">
          <div className="text-[9px] text-indigo-300 uppercase">SGS Colombia</div>
          <div className="text-base font-bold text-indigo-200">{sgsCount}</div>
        </div>
        <div className="bg-[#111111] border border-emerald-900/60 rounded-lg p-2">
          <div className="text-[9px] text-emerald-400 uppercase">Verificados</div>
          <div className="text-base font-bold text-emerald-300">{verifiedCount}</div>
        </div>
        <div className="bg-[#111111] border border-amber-900/60 rounded-lg p-2">
          <div className="text-[9px] text-amber-400 uppercase">Obs. / Rech.</div>
          <div className="text-base font-bold text-amber-300">{flaggedCount}</div>
        </div>
      </div>

      {/* Sealing & Internal Audit Registration Box */}
      <div className="bg-[#111111] border border-cyan-900/60 rounded-lg p-3 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-100 flex items-center gap-1.5">
              <FileCheck2 className="w-4 h-4 text-cyan-400" />
              Auditoría Interna y Sellado SHA-256 (ALS Global / SGS Colombia)
            </h4>
            <p className="text-[10px] font-mono text-slate-400 mt-0.5">
              Cálculo criptográfico local sin subir documentos. Permite re-verificar integridad byte a byte en cualquier auditoría.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {vault.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-mono bg-slate-900 border border-slate-700 text-emerald-300 hover:border-emerald-600 cursor-pointer"
                >
                  <Download className="w-3 h-3" /> .csv
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-mono bg-slate-900 border border-slate-700 text-cyan-300 hover:border-cyan-600 cursor-pointer"
                >
                  <Download className="w-3 h-3" /> Índice .json
                </button>
              </>
            )}
          </div>
        </div>

        {/* Local ANM Registration Reference */}
        <div className="flex flex-wrap items-center gap-2 bg-emerald-950/20 border border-emerald-900/50 rounded px-2.5 py-1.5 text-[10px] font-mono">
          <Scale className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="text-emerald-200 shrink-0">Estado inscripción ANM local:</span>
          <input
            type="text"
            value={anmLocalStatus}
            onChange={(e) => onChangeAnmLocalStatus(e.target.value.slice(0, 120))}
            placeholder="Ej. Inscrita en ANM · radicado/fecha interna (solo custodia local)"
            className="flex-1 min-w-[200px] bg-slate-950/80 border border-emerald-900/60 rounded px-2 py-1 text-emerald-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          <select
            value={laboratory}
            onChange={(e) => setLaboratory(e.target.value as VaultLabProvider)}
            className="bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-[10.5px] font-mono text-cyan-300 focus:outline-none focus:border-cyan-500"
            aria-label="Seleccionar laboratorio acreditado"
          >
            <option value="ALS Global">ALS Global (Webtrieve™)</option>
            <option value="SGS Colombia">SGS Colombia</option>
            <option value="Otro acreditado">Otro laboratorio ISO 17025</option>
          </select>
          <input
            type="text"
            value={workOrder}
            onChange={(e) => setWorkOrder(e.target.value)}
            placeholder="Orden trabajo (ALS / SGS)"
            maxLength={80}
            className="bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-[10.5px] font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500"
          />
          <input
            type="text"
            value={iso17025Ref}
            onChange={(e) => setIso17025Ref(e.target.value)}
            placeholder="Norma / método (ej. ISO/IEC 17025)"
            maxLength={80}
            className="bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-[10.5px] font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500"
          />
          <input
            type="text"
            value={cufeRef}
            onChange={(e) => setCufeRef(e.target.value)}
            placeholder="CUFE factura electrónica DIAN"
            maxLength={120}
            className="bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-[10.5px] font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500"
          />
          <input
            type="text"
            value={verifierName}
            onChange={(e) => setVerifierName(e.target.value)}
            placeholder="Revisor interno / rol (opcional)"
            maxLength={80}
            className="bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-[10.5px] font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500"
          />
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.csv,.xlsx,.xls,.json,.txt"
              onChange={handleSealFile}
              className="hidden"
              id="vault-audit-sha256-input"
            />
            <label
              htmlFor="vault-audit-sha256-input"
              className="w-full h-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded text-[10.5px] font-mono bg-cyan-950/90 border border-cyan-600 text-cyan-200 hover:bg-cyan-900/80 cursor-pointer transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              {hashingFile ? 'Calculando SHA-256…' : 'Sellar certificado local'}
            </label>
          </div>
        </div>

        {vaultError && (
          <div className="bg-rose-950/40 border border-rose-800/80 rounded px-2.5 py-1.5 text-[10.5px] text-rose-200">
            {vaultError}
          </div>
        )}
      </div>

      {/* Sealed Certificates List + Internal Audit Controls */}
      {vault.length === 0 ? (
        <div className="bg-[#111111] border border-dashed border-slate-800 rounded-lg p-5 text-center text-xs text-slate-400">
          Sin certificados sellados todavía. Sella el PDF o CSV oficial de{' '}
          <strong className="text-cyan-300">ALS Global</strong> o{' '}
          <strong className="text-indigo-300">SGS Colombia</strong> para iniciar la cadena de
          auditoría interna con huella <code className="text-emerald-300">SHA-256</code>.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {vault.map((rec) => {
            const status = rec.auditStatus ?? 'pendiente_revision';
            const meta = AUDIT_STATUS_META[status];
            const isFeedbackHere = verifyFeedback?.recordId === rec.id;

            return (
              <div
                key={rec.id}
                className="bg-[#111111] border border-slate-800 rounded-lg p-2.5 flex flex-col gap-2 font-mono text-[10px]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-cyan-300 text-[9px]">
                      {rec.laboratory ?? 'ALS Global'}
                    </span>
                    <span className="text-slate-100 font-semibold truncate">{rec.fileName}</span>
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] ${meta.badgeClass}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                      {meta.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 text-slate-500">
                    <span>{(rec.fileSizeBytes / 1024).toFixed(1)} KB</span>
                    <span>{new Date(rec.registeredAt).toLocaleDateString()}</span>
                    <button
                      type="button"
                      onClick={() => onDeleteRecord(rec.id)}
                      aria-label={`Eliminar registro ${rec.fileName}`}
                      className="text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* SHA-256 Digest + Copy + Re-verify */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950 border border-slate-800 rounded px-2 py-1">
                  <code className="text-emerald-300 break-all">SHA-256: {rec.sha256}</code>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="file"
                      id={`verify-${rec.id}`}
                      className="hidden"
                      onChange={(e) => handleVerifyIntegrity(rec, e)}
                    />
                    <label
                      htmlFor={`verify-${rec.id}`}
                      className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 cursor-pointer"
                      title="Selecciona el archivo local para comprobar que su huella SHA-256 no ha sido alterada"
                    >
                      <ShieldCheck className="w-3 h-3" /> Re-verificar
                    </label>
                    <button
                      type="button"
                      onClick={() => copyHash(rec.id, rec.sha256)}
                      className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 cursor-pointer"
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
                </div>

                {isFeedbackHere && (
                  <div
                    className={`rounded px-2 py-1 border text-[9.5px] flex items-center gap-1.5 ${
                      verifyFeedback.match
                        ? 'bg-emerald-950/35 border-emerald-800 text-emerald-200'
                        : 'bg-rose-950/40 border-rose-800 text-rose-200'
                    }`}
                  >
                    {verifyFeedback.match ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        Integridad verificada: <strong>{verifyFeedback.checkedFile}</strong> coincide bit a bit con el sello original.
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        Alerta de integridad: <strong>{verifyFeedback.checkedFile}</strong> no coincide con el SHA-256 sellado.
                      </>
                    )}
                  </div>
                )}

                {/* Audit Workflow Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <select
                    value={status}
                    onChange={(e) =>
                      onUpdateRecord(rec.id, {
                        auditStatus: e.target.value as VaultAuditStatus,
                        verifiedAt: new Date().toISOString(),
                      })
                    }
                    className="sm:col-span-3 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200 focus:outline-none focus:border-cyan-500"
                    aria-label={`Estado de auditoría de ${rec.fileName}`}
                  >
                    <option value="pendiente_revision">Pendiente revisión</option>
                    <option value="verificado_interno">Verificado interno</option>
                    <option value="observacion_qaqc">Observación QA/QC</option>
                    <option value="rechazado">Rechazado</option>
                  </select>

                  <input
                    type="text"
                    value={rec.auditNote ?? ''}
                    onChange={(e) =>
                      onUpdateRecord(rec.id, { auditNote: e.target.value.slice(0, 400) })
                    }
                    placeholder="Dictamen interno / hallazgo QA-QC / observación de custodia..."
                    className="sm:col-span-9 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[10px] text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyan-600"
                  />
                </div>

                <div className="flex flex-wrap gap-3 text-slate-400 text-[9.5px]">
                  <span>Norma: {rec.iso17025Ref ?? 'ISO/IEC 17025'}</span>
                  {rec.workOrder && <span>Orden: {rec.workOrder}</span>}
                  {rec.cufeRef && <span>CUFE: {rec.cufeRef}</span>}
                  {rec.verifiedBy && <span>Revisor: {rec.verifiedBy}</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Strategic Recommendation: Institutional RWA vs Crypto Trading & Repo Separation */}
      <div className="bg-[#111111] border border-amber-900/50 rounded-lg p-3 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FolderGit2 className="w-4 h-4 text-amber-400" />
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-100">
              Separación Estratégica: Control Plane ANM / RWA vs. Web Trading Cripto
            </h4>
          </div>
          <button
            type="button"
            onClick={() => setShowBlueprint((v) => !v)}
            className="text-[9.5px] font-mono text-cyan-400 hover:text-cyan-300 cursor-pointer"
          >
            {showBlueprint ? 'Ocultar mapa' : 'Ver mapa de repositorios'}
          </button>
        </div>

        <div className="bg-amber-950/20 border border-amber-900/50 rounded p-2 text-[10.5px] text-amber-100/90 leading-snug space-y-1">
          <p>
            <strong className="text-amber-300">Por qué separar las cuentas/URLs ahora:</strong>{' '}
            las páginas públicas de <code>luminaofsol</code> (GitHub/Vercel) hoy proyectan una
            imagen de agente/trading cripto. Para auditarse ante la <strong>ANM / RUCOM</strong> y
            construir un modelo <strong>RWA institucional</strong> en Colombia, conviene mantener
            esos enlaces fuera del núcleo técnico minero y documental.
          </p>
          <p>
            <strong className="text-amber-300">Marco regulatorio dual:</strong> en Colombia, los
            activos digitales/tokens se tratan aparte del dinero de curso legal y suelen analizarse
            como activos intangibles según su estructura; en cambio, <strong>ANM / AnnA Minería y
            RUCOM</strong> regulan el mineral físico y su procedencia legal independientemente de
            cualquier token o GitBook.
          </p>
        </div>

        {showBlueprint && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {REPO_ARCHITECTURE_BLUEPRINT.map((repo) => (
              <div
                key={repo.name}
                className="bg-slate-950/80 border border-slate-800 rounded p-2 flex flex-col gap-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-semibold text-slate-100 flex items-center gap-1">
                    <Layers className="w-3 h-3 text-cyan-400 shrink-0" />
                    {repo.name}
                  </span>
                  <span className="text-[8.5px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-cyan-300 shrink-0">
                    {repo.tag}
                  </span>
                </div>
                <p className="text-[10px] text-slate-300 leading-snug">{repo.role}</p>
                <p className="text-[9.5px] font-mono text-slate-500 flex items-start gap-1">
                  <ClipboardList className="w-3 h-3 shrink-0 mt-0.5 text-emerald-400" />
                  <span>{repo.syncRule}</span>
                </p>
              </div>
            ))}
          </div>
        )}

        <div className="text-[9.5px] font-mono text-slate-400 flex items-center gap-1.5">
          <Lock className="w-3 h-3 text-emerald-400 shrink-0" />
          Recomendación operativa: consolidar primero la auditoría local (ANM + ALS/SGS SHA-256 + NI 43-101), publicar la documentación limpia en GitBook aparte y dejar el visor Cesium y la capa RWA Solana en repositorios independientes.
        </div>
      </div>
    </div>
  );
}
