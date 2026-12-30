import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  FolderGit2,
  Layers,
  Lock,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';

type VerificationStatus = 'real' | 'parcial' | 'simulado' | 'pendiente';
type AssetCategory = 'Notebook / Nodo' | 'GitHub / GitLab' | 'Microservicio / RAG' | 'Cesium ion / Visor' | 'Kit Cripto / ZKP';

interface InventoryEntry {
  id: string;
  category: AssetCategory;
  name: string;
  nodeOwner: string;
  urlOrRef: string;
  status: VerificationStatus;
  notes: string;
}

interface SecurityAuditRow {
  control: string;
  location: string;
  status: VerificationStatus;
  evidence: string;
  recommendation: string;
}

const STORAGE_KEY = 'lumina_control_plane_inventory_v1';

const CLUSTER_FAULT_MAP = [
  { id: 'co-01', name: 'Nudo Aurífero Oriental', fault: 'Cordillera Oriental (Inversa)', metals: 'Au · Ag · As', depthKm: '1.4 km' },
  { id: 'pc-02', name: 'Pull-Apart Pacífico-Cauca', fault: 'Zona Extensional Pacífico-Cauca', metals: 'Au · Ag · Te', depthKm: '0.9 km' },
  { id: 'b4-03', name: 'Anomalía Bloque 4', fault: 'Falla Transversal Bloque 4', metals: 'Li · Fe (Hematita)', depthKm: '1.8 km' },
  { id: 'gl-04', name: 'Stockwork Profundo', fault: 'Intersección Gondwana-Lemuria', metals: 'Cu · Mo · Au', depthKm: '2.6 km' },
  { id: 'co-05', name: 'Borde Polimetálico Norte', fault: 'Cordillera Oriental (Cabalgamiento)', metals: 'Pb · Zn · Ag', depthKm: '1.1 km' },
  { id: 'pc-06', name: 'Brecha Hidrotermal Sur', fault: 'Falla de Cizalla Pacífico-Cauca', metals: 'Cu · FeS₂ · Zn', depthKm: '2.2 km' },
];

const SECURITY_ANTI_BIAS_AUDIT: SecurityAuditRow[] = [
  {
    control: 'Hash criptográfico SHA-256',
    location: 'PrivateVaultAuditPanel.tsx',
    status: 'real',
    evidence: 'Web Crypto API real (crypto.subtle.digest) ejecutado localmente sin subir archivos.',
    recommendation: 'Mantener copia del índice JSON exportado fuera del navegador.',
  },
  {
    control: 'Aislamiento Secrets + SSRF + CSV',
    location: 'server.ts / OracleDecisionPipeline.tsx',
    status: 'real',
    evidence: 'Claves solo en process.env, URLs HTTPS/loopback validadas, regex de modelos y neutralización de fórmulas CSV.',
    recommendation: 'Migrar /api/geocognitive/analyze a ai.interactions.create con store: false.',
  },
  {
    control: 'ZK-Filter / mTLS 1.3 / QKD (UI)',
    location: 'SecurityStatusBadge.tsx',
    status: 'simulado',
    evidence: 'Usa Math.random() y estado local para mostrar huella visual y contador de referencia (no es ZKP ni QKD real).',
    recommendation: 'Conservar etiqueta SIMULADO para evitar sesgos de ciberseguridad en auditorías externas.',
  },
  {
    control: 'Kits Cripto ZKP (SNARK/STARK) y Qubits',
    location: 'package.json',
    status: 'pendiente',
    evidence: 'No hay librerías ZKP (snarkjs/circom/halo2) ni runtime cuántico (qiskit/cirq) instalados en este proyecto.',
    recommendation: 'Definir primero alcance clásico auditable (SHA-256 + firmas Ed25519/ECDSA) antes de añadir ZKP o cuántica.',
  },
  {
    control: 'RAG Vectorial / Embeddings',
    location: 'server.ts',
    status: 'pendiente',
    evidence: 'Sin base vectorial local (pgvector/Chroma/Qdrant). /api/oracles/validate usa búsqueda web en vivo google_search.',
    recommendation: 'Versionar documentos fuente ANM/SGC/ALS antes de construir índice RAG reproducible.',
  },
  {
    control: 'Cesium ion / Visor 3D',
    location: '.env.example / SubsoilVisualizer.tsx',
    status: 'parcial',
    evidence: 'VITE_CESIUM_ION_TOKEN está previsto en .env.example, pero el paquete cesium no está instalado en este repo.',
    recommendation: 'Mantener el visor Cesium real en un repositorio separado o integrarlo con token restringido por dominio.',
  },
  {
    control: 'Microservicios / GitLab / GitHub',
    location: 'server.ts / package.json',
    status: 'parcial',
    evidence: 'App actual corre como monolito Express + Vite en puerto 3000; sin pipelines GitLab CI ni contenedores declarados.',
    recommendation: 'Registrar aquí tus repositorios GitHub/GitLab y separar producción local de staging/nube.',
  },
];

const STATUS_META: Record<VerificationStatus, { label: string; badgeClass: string }> = {
  real: {
    label: 'REAL VERIFICADO',
    badgeClass: 'bg-emerald-950/60 border-emerald-700 text-emerald-300',
  },
  parcial: {
    label: 'PARCIAL',
    badgeClass: 'bg-cyan-950/60 border-cyan-700 text-cyan-300',
  },
  simulado: {
    label: 'SIMULADO / UI',
    badgeClass: 'bg-amber-950/60 border-amber-700 text-amber-300',
  },
  pendiente: {
    label: 'NO IMPLEMENTADO',
    badgeClass: 'bg-slate-900 border-slate-700 text-slate-300',
  },
};

function defaultInventory(): InventoryEntry[] {
  return [
    {
      id: 'inv-nb-1',
      category: 'Notebook / Nodo',
      name: 'Libreta Gemini — Investigación Principal',
      nodeOwner: 'Nodo principal (ingresar alias/correo localmente)',
      urlOrRef: '',
      status: 'pendiente',
      notes: 'Vincular enlace verificado y separar borradores privados de documentación pública.',
    },
    {
      id: 'inv-nb-2',
      category: 'Notebook / Nodo',
      name: 'Libreta Gemini — Nodo Respaldo / Oráculos',
      nodeOwner: 'Nodo respaldo (ingresar alias/correo localmente)',
      urlOrRef: '',
      status: 'pendiente',
      notes: 'Sin OAuth ni credenciales almacenadas en el código.',
    },
    {
      id: 'inv-repo-1',
      category: 'GitHub / GitLab',
      name: 'Repositorio Canonical Control Plane',
      nodeOwner: 'Equipo técnico',
      urlOrRef: '',
      status: 'pendiente',
      notes: 'Separar de páginas de trading cripto y documentar reglas de sincronización (Fase 2).',
    },
    {
      id: 'inv-cesium-1',
      category: 'Cesium ion / Visor',
      name: 'Token / Assets Cesium ion (World Terrain)',
      nodeOwner: 'Infraestructura 3D',
      urlOrRef: 'env: VITE_CESIUM_ION_TOKEN',
      status: 'parcial',
      notes: 'Confirmar alcance mínimo del token y dominio permitido antes de publicar.',
    },
    {
      id: 'inv-zkp-1',
      category: 'Kit Cripto / ZKP',
      name: 'Evaluación Kit ZKP / Firmas Digitales',
      nodeOwner: 'Seguridad / Auditoría',
      urlOrRef: 'SHA-256 activo en Bóveda Privada',
      status: 'simulado',
      notes: 'Hoy solo SHA-256 real está activo; ZKP/QKD/Qubits requieren implementación e inspección independiente.',
    },
  ];
}

function loadInventory(): InventoryEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultInventory();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed.slice(0, 80) : defaultInventory();
  } catch {
    return defaultInventory();
  }
}

function safeHref(url: string): string | null {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export default function ControlPlaneInventoryPanel() {
  const [entries, setEntries] = useState<InventoryEntry[]>(() => loadInventory());

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // Ignore storage quota/privacy restrictions
    }
  }, [entries]);

  const addEntry = () => {
    setEntries((prev) => [
      ...prev,
      {
        id: `inv-${Date.now()}`,
        category: 'Notebook / Nodo',
        name: 'Nuevo recurso / receta',
        nodeOwner: '',
        urlOrRef: '',
        status: 'pendiente',
        notes: '',
      },
    ]);
  };

  const updateEntry = (id: string, patch: Partial<InventoryEntry>) => {
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  };

  const removeEntry = (id: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== id));
  };

  const handleExportJson = () => {
    const payload = {
      schema: 'lumina.control-plane.audit.v1',
      exportedAt: new Date().toISOString(),
      securityAntiBiasAudit: SECURITY_ANTI_BIAS_AUDIT,
      clustersToFaults: CLUSTER_FAULT_MAP,
      localInventory: entries,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'lumina_control_plane_auditoria_cripto.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 flex flex-col gap-3 min-h-0 overflow-y-auto pr-0.5">
      {/* Header */}
      <div className="bg-[#111111] border border-cyan-900/60 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-100 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-cyan-400" />
            Auditoría Anti-Sesgo: Criptografía, ZKP, Qubits, Nodos y Control Plane
          </h4>
          <p className="text-[10px] font-mono text-slate-400 mt-0.5">
            Separa lo que es criptografía real verificada en código frente a indicadores simulados o módulos aún no implementados.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportJson}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-mono bg-cyan-950/90 border border-cyan-600 text-cyan-200 hover:bg-cyan-900/80 cursor-pointer"
        >
          <Download className="w-3 h-3" /> Exportar Inventario .json
        </button>
      </div>

      {/* Security Anti-Bias Matrix */}
      <div className="bg-[#111111] border border-slate-800 rounded-lg p-3 flex flex-col gap-2">
        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
          <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
          Matriz de Verificación Técnica (Cero Sesgo de Ciberseguridad)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {SECURITY_ANTI_BIAS_AUDIT.map((row) => {
            const meta = STATUS_META[row.status];
            return (
              <div
                key={row.control}
                className="bg-slate-950/80 border border-slate-800 rounded-lg p-2.5 flex flex-col gap-1"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[10.5px] font-semibold text-slate-100">{row.control}</span>
                  <span
                    className={`shrink-0 px-1.5 py-0.5 rounded border text-[8.5px] font-mono ${meta.badgeClass}`}
                  >
                    {meta.label}
                  </span>
                </div>
                <div className="text-[9px] font-mono text-slate-500">{row.location}</div>
                <p className="text-[10px] text-slate-300 leading-snug">{row.evidence}</p>
                <p className="text-[9.5px] font-mono text-cyan-300/90 flex items-start gap-1">
                  <CheckCircle2 className="w-3 h-3 shrink-0 mt-0.5" />
                  <span>{row.recommendation}</span>
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Real Cluster -> Fault Mapping */}
      <div className="bg-[#111111] border border-slate-800 rounded-lg p-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-cyan-400" />
            Mapa Actual de Clústeres → Fallas (FaultVeinExplorer.tsx)
          </span>
          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-950/50 border border-amber-800 text-amber-300">
            MODELO DE REFERENCIA
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[10px] font-mono">
            <thead className="bg-slate-900/90 border-b border-slate-800 text-slate-400 uppercase text-[9px]">
              <tr>
                <th className="p-1.5">ID</th>
                <th className="p-1.5">Clúster</th>
                <th className="p-1.5">Falla / Estructura</th>
                <th className="p-1.5">Metales</th>
                <th className="p-1.5">Prof.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {CLUSTER_FAULT_MAP.map((c) => (
                <tr key={c.id} className="hover:bg-slate-900/40">
                  <td className="p-1.5 text-cyan-300">{c.id}</td>
                  <td className="p-1.5 text-slate-100">{c.name}</td>
                  <td className="p-1.5 text-slate-300">{c.fault}</td>
                  <td className="p-1.5 text-emerald-300">{c.metals}</td>
                  <td className="p-1.5 text-slate-400">{c.depthKm}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Editable Local Registry: Notebooks, Nodes, GitLab/GitHub, Cesium, Microservices */}
      <div className="bg-[#111111] border border-slate-800 rounded-lg p-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
              <FolderGit2 className="w-3.5 h-3.5 text-cyan-400" />
              Inventario Local de Nodos, Libretas Gemini, GitHub/GitLab y Herramientas
            </span>
            <p className="text-[9.5px] font-mono text-slate-500 mt-0.5 flex items-center gap-1">
              <Lock className="w-3 h-3 text-emerald-400" /> Guardado solo en tu navegador (sin correos ni claves fijas en el código).
            </p>
          </div>
          <button
            type="button"
            onClick={addEntry}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-mono bg-slate-900 border border-slate-700 text-cyan-300 hover:border-cyan-600 cursor-pointer"
          >
            <Plus className="w-3 h-3" /> Agregar nodo / repo
          </button>
        </div>

        <div className="flex flex-col gap-2">
          {entries.map((entry) => {
            const safeLink = entry.urlOrRef ? safeHref(entry.urlOrRef) : null;
            return (
              <div
                key={entry.id}
                className="bg-slate-950/80 border border-slate-800 rounded p-2 flex flex-col gap-1.5 text-[10px] font-mono"
              >
                <div className="grid grid-cols-1 md:grid-cols-12 gap-1.5 items-center">
                  <select
                    value={entry.category}
                    onChange={(e) =>
                      updateEntry(entry.id, { category: e.target.value as AssetCategory })
                    }
                    className="md:col-span-2 bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-cyan-300"
                  >
                    <option value="Notebook / Nodo">Notebook / Nodo</option>
                    <option value="GitHub / GitLab">GitHub / GitLab</option>
                    <option value="Microservicio / RAG">Microservicio / RAG</option>
                    <option value="Cesium ion / Visor">Cesium ion / Visor</option>
                    <option value="Kit Cripto / ZKP">Kit Cripto / ZKP</option>
                  </select>
                  <input
                    type="text"
                    value={entry.name}
                    onChange={(e) => updateEntry(entry.id, { name: e.target.value })}
                    placeholder="Nombre del recurso"
                    className="md:col-span-3 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-100"
                  />
                  <input
                    type="text"
                    value={entry.nodeOwner}
                    onChange={(e) => updateEntry(entry.id, { nodeOwner: e.target.value })}
                    placeholder="Nodo / cuenta responsable"
                    className="md:col-span-3 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-300 placeholder:text-slate-600"
                  />
                  <select
                    value={entry.status}
                    onChange={(e) =>
                      updateEntry(entry.id, { status: e.target.value as VerificationStatus })
                    }
                    className="md:col-span-3 bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-slate-200"
                  >
                    <option value="real">Real verificado</option>
                    <option value="parcial">Parcial</option>
                    <option value="simulado">Simulado / UI</option>
                    <option value="pendiente">Pendiente / No impl.</option>
                  </select>
                  <div className="md:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => removeEntry(entry.id)}
                      aria-label={`Eliminar ${entry.name}`}
                      className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-1.5 items-center">
                  <div className="md:col-span-5 flex items-center gap-1">
                    <input
                      type="text"
                      value={entry.urlOrRef}
                      onChange={(e) => updateEntry(entry.id, { urlOrRef: e.target.value })}
                      placeholder="URL HTTPS o referencia (env / repo / notebook)"
                      className="flex-1 min-w-0 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-300 placeholder:text-slate-600"
                    />
                    {safeLink && (
                      <a
                        href={safeLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1 text-cyan-400 hover:text-cyan-200 shrink-0"
                        title="Abrir enlace verificado"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <input
                    type="text"
                    value={entry.notes}
                    onChange={(e) => updateEntry(entry.id, { notes: e.target.value })}
                    placeholder="Notas de auditoría / receta / sincronización..."
                    className="md:col-span-7 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-300 placeholder:text-slate-600"
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="text-[9.5px] font-mono text-slate-500 flex items-center gap-1.5 pt-1">
          <Cpu className="w-3 h-3 text-cyan-400 shrink-0" />
          Nota técnica: las operaciones en bits clásicos (SHA-256, TLS 1.3) sí están verificadas; ningún cómputo cuántico (qubits) ni prueba ZKP SNARK/STARK se ejecuta en este navegador.
        </div>
      </div>
    </div>
  );
}
