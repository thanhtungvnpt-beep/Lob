import {
  SEED_AUDIT_LOGS,
  SEED_BLOCKS,
  SEED_DECLARATIONS,
  SEED_FACTORIES,
  SEED_IMPROVEMENTS,
  SEED_LINES,
  SEED_MODELS,
  SEED_NOTIFICATIONS,
  SEED_PROCESSES,
  SEED_STANDARD_CTS,
  SEED_SUBPROCESSES,
  SEED_TIME_STUDIES,
  SEED_USERS,
  SEED_VENDORS,
} from '../data/seedData';
import {
  AuditLogEntry,
  Block,
  Factory,
  ImprovementAction,
  Model,
  NotificationItem,
  Process,
  ProductionLine,
  ResultDeclaration,
  StandardCycleTime,
  SubProcess,
  TimeStudy,
  UserProfile,
  Vendor,
} from '../types/ie';

const STORAGE_KEY = 'vendor360_ie_control_center_v2';

export interface WorkspaceStore {
  vendors: Vendor[];
  factories: Factory[];
  processes: Process[];
  subProcesses: SubProcess[];
  blocks: Block[];
  models: Model[];
  users: UserProfile[];
  lines: ProductionLine[];
  timeStudies: TimeStudy[];
  standardCTs: StandardCycleTime[];
  improvements: ImprovementAction[];
  auditLogs: AuditLogEntry[];
  notifications: NotificationItem[];
  resultDeclarations: ResultDeclaration[];
}

export function createSeedStore(): WorkspaceStore {
  return {
    vendors: JSON.parse(JSON.stringify(SEED_VENDORS)),
    factories: JSON.parse(JSON.stringify(SEED_FACTORIES)),
    processes: JSON.parse(JSON.stringify(SEED_PROCESSES)),
    subProcesses: JSON.parse(JSON.stringify(SEED_SUBPROCESSES)),
    blocks: JSON.parse(JSON.stringify(SEED_BLOCKS)),
    models: JSON.parse(JSON.stringify(SEED_MODELS)),
    users: JSON.parse(JSON.stringify(SEED_USERS)),
    lines: JSON.parse(JSON.stringify(SEED_LINES)),
    timeStudies: JSON.parse(JSON.stringify(SEED_TIME_STUDIES)),
    standardCTs: JSON.parse(JSON.stringify(SEED_STANDARD_CTS)),
    improvements: JSON.parse(JSON.stringify(SEED_IMPROVEMENTS)),
    auditLogs: JSON.parse(JSON.stringify(SEED_AUDIT_LOGS)),
    notifications: JSON.parse(JSON.stringify(SEED_NOTIFICATIONS)),
    resultDeclarations: JSON.parse(JSON.stringify(SEED_DECLARATIONS)),
  };
}

/**
 * Separated data service layer (localStorage persistence with clean API-ready boundary).
 * Clearly labelled as demo local state rather than live MES/ERP factory feeds.
 */
export const dataService = {
  load(): WorkspaceStore {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = createSeedStore();
        this.save(seed);
        return seed;
      }
      const parsed = JSON.parse(raw) as WorkspaceStore;
      if (!parsed || !Array.isArray(parsed.lines) || parsed.lines.length === 0) {
        const seed = createSeedStore();
        this.save(seed);
        return seed;
      }
      return parsed;
    } catch {
      return createSeedStore();
    }
  },

  save(store: WorkspaceStore): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      // Gracefully ignore storage quota errors in restricted frames
    }
  },

  resetToDemo(): WorkspaceStore {
    const seed = createSeedStore();
    this.save(seed);
    return seed;
  },

  formatTimestamp(): string {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  },

  createAuditEntry(
    params: Omit<AuditLogEntry, 'id' | 'timestamp'>
  ): AuditLogEntry {
    return {
      ...params,
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: this.formatTimestamp(),
    };
  },

  exportCsv(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
    const escape = (val: string | number) => {
      const str = String(val);
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };
    const csv = [
      headers.map(escape).join(','),
      ...rows.map((row) => row.map(escape).join(',')),
    ].join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },
};
