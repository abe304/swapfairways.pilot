import { store, uid, nowIso, applyCreditTx, type MockRow, type MockTable } from "./store";

type SelectField =
  | { kind: "all" }
  | { kind: "column"; name: string }
  | { kind: "embed"; name: string; fields: SelectField[] };

type EmbedConfig = { type: "forward" | "reverse"; fkColumn: string; target: MockTable };

// Solo las relaciones realmente usadas en los `select()` de la app (ver
// supabase/migrations/0001_init.sql para las FKs reales). No es un motor
// PostgREST genérico, cubre exactamente los patrones de este proyecto.
const EMBED_CONFIG: Partial<Record<MockTable, Record<string, EmbedConfig>>> = {
  tee_time_offers: {
    clubs: { type: "forward", fkColumn: "club_id", target: "clubs" },
    profiles: { type: "forward", fkColumn: "host_id", target: "profiles" },
    requests: { type: "reverse", fkColumn: "offer_id", target: "requests" },
  },
  profiles: {
    clubs: { type: "forward", fkColumn: "club_id", target: "clubs" },
  },
  profile_clubs: {
    clubs: { type: "forward", fkColumn: "club_id", target: "clubs" },
  },
  clubs: {
    club_documentos: { type: "reverse", fkColumn: "club_id", target: "club_documentos" },
  },
  club_documentos: {
    clubs: { type: "forward", fkColumn: "club_id", target: "clubs" },
  },
  codigos_invitacion: {
    profiles: { type: "forward", fkColumn: "owner_id", target: "profiles" },
  },
  requests: {
    profiles: { type: "forward", fkColumn: "guest_id", target: "profiles" },
    tee_time_offers: { type: "forward", fkColumn: "offer_id", target: "tee_time_offers" },
  },
};

const TABLE_DEFAULTS: Partial<Record<MockTable, MockRow>> = {
  tee_time_offers: { pases_confirmados: 0, estado: "activa", fecha_flexible: false },
  profile_contacts: {},
  codigos_invitacion: { usos: 0, activo: true },
  club_documentos: { tipo: "estatutos" },
  equipo_compromisos: { hecho: false, hecho_at: null },
  equipo_pipeline: { etapa: "identificado" },
  equipo_directrices: { activa: true, rol: null },
  agente_corridas: { estado: "corriendo", origen: "cron" },
  agente_acciones: { estado: "pendiente" },
  ghin_corridas: { estado: "corriendo", origen: "cron" },
};

const UPSERT_KEY: Partial<Record<MockTable, string>> = {
  profile_contacts: "user_id",
  app_settings: "key",
  equipo_miembros: "profile_id",
  equipo_metas: "rol",
  ghin_jugadores: "ghin",
};

function splitTopLevel(input: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of input) {
    if (ch === "(") depth += 1;
    if (ch === ")") depth -= 1;
    if (ch === "," && depth === 0) {
      parts.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current);
  return parts;
}

function parseSelect(select: string): SelectField[] {
  return splitTopLevel(select).map((raw) => {
    const token = raw.trim();
    if (token === "*") return { kind: "all" };
    const match = token.match(/^([a-zA-Z0-9_]+)(?:![a-zA-Z0-9_]+)?\(([\s\S]+)\)$/);
    if (match) {
      return { kind: "embed", name: match[1], fields: parseSelect(match[2]) };
    }
    return { kind: "column", name: token };
  });
}

function projectRow(row: MockRow, table: MockTable, fields: SelectField[]): MockRow {
  const result: MockRow = {};
  if (fields.some((f) => f.kind === "all")) Object.assign(result, row);

  for (const field of fields) {
    if (field.kind === "column") {
      result[field.name] = row[field.name];
    } else if (field.kind === "embed") {
      const config = EMBED_CONFIG[table]?.[field.name];
      if (!config) {
        result[field.name] = null;
        continue;
      }
      if (config.type === "forward") {
        const fkVal = row[config.fkColumn];
        const target = store[config.target].find((r) => r.id === fkVal);
        result[field.name] = target ? projectRow(target, config.target, field.fields) : null;
      } else {
        const children = store[config.target].filter((r) => r[config.fkColumn] === row.id);
        result[field.name] = children.map((c) => projectRow(c, config.target, field.fields));
      }
    }
  }
  return result;
}

type Filter = { col: string; op: "eq" | "gte" | "in"; val: unknown };

type MockResult<T> = { data: T; error: null } | { data: null; error: { message: string; code?: string } };

export class MockQueryBuilder implements PromiseLike<MockResult<unknown>> {
  private table: MockTable;
  private selectCols: string | null = null;
  private filters: Filter[] = [];
  private orderCol: string | null = null;
  private orderAsc = true;
  private limitN: number | null = null;
  private mode: "select" | "insert" | "update" | "upsert" | "delete" = "select";
  private payload: MockRow | MockRow[] | null = null;
  private wantSingle = false;
  private wantMaybeSingle = false;

  constructor(table: MockTable) {
    this.table = table;
  }

  select(cols: string) {
    this.selectCols = cols;
    return this;
  }

  eq(col: string, val: unknown) {
    this.filters.push({ col, op: "eq", val });
    return this;
  }

  gte(col: string, val: unknown) {
    this.filters.push({ col, op: "gte", val });
    return this;
  }

  in(col: string, val: unknown[]) {
    this.filters.push({ col, op: "in", val });
    return this;
  }

  limit(n: number) {
    this.limitN = n;
    return this;
  }

  order(col: string, opts?: { ascending?: boolean }) {
    this.orderCol = col;
    this.orderAsc = opts?.ascending !== false;
    return this;
  }

  single() {
    this.wantSingle = true;
    return this;
  }

  maybeSingle() {
    this.wantMaybeSingle = true;
    return this;
  }

  insert(payload: MockRow | MockRow[]) {
    this.mode = "insert";
    this.payload = payload;
    return this;
  }

  update(payload: MockRow) {
    this.mode = "update";
    this.payload = payload;
    return this;
  }

  upsert(payload: MockRow | MockRow[]) {
    this.mode = "upsert";
    this.payload = payload;
    return this;
  }

  delete() {
    this.mode = "delete";
    return this;
  }

  then<TResult1 = MockResult<unknown>, TResult2 = never>(
    onfulfilled?: ((value: MockResult<unknown>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }

  private matches(row: MockRow) {
    return this.filters.every((f) => {
      if (f.op === "eq") return row[f.col] === f.val;
      if (f.op === "gte") return (row[f.col] as string) >= (f.val as string);
      if (f.op === "in") return (f.val as unknown[]).includes(row[f.col]);
      return true;
    });
  }

  private project(rows: MockRow[]) {
    const fields = this.selectCols ? parseSelect(this.selectCols) : [{ kind: "all" as const }];
    return rows.map((r) => projectRow(r, this.table, fields));
  }

  private finish(rows: MockRow[]): MockResult<unknown> {
    const projected = this.project(rows);
    if (this.wantSingle) {
      if (projected.length !== 1) {
        return { data: null, error: { message: "No se encontró el registro.", code: "PGRST116" } };
      }
      return { data: projected[0], error: null };
    }
    if (this.wantMaybeSingle) {
      return { data: (projected[0] as MockRow) ?? null, error: null };
    }
    return { data: projected, error: null };
  }

  // Emula una limitación real de PostgREST: el ORDER BY de una mutación se
  // aplica sobre el resultado del INSERT/UPDATE (solo las columnas del
  // select), no sobre la tabla — ordenar por una columna no seleccionada
  // falla con 42703. Sin esto el demo es más permisivo que producción y
  // este bug no se detecta localmente.
  private mutationOrderError(): MockResult<unknown> | null {
    if (!this.orderCol) return null;
    const fields = this.selectCols ? parseSelect(this.selectCols) : [];
    const incluida = fields.some(
      (f) => f.kind === "all" || (f.kind === "column" && f.name === this.orderCol),
    );
    if (incluida) return null;
    return {
      data: null,
      error: { message: `column ${this.table}.${this.orderCol} does not exist`, code: "42703" },
    };
  }

  private async execute(): Promise<MockResult<unknown>> {
    const table = store[this.table];

    if (this.mode !== "select") {
      const orderError = this.mutationOrderError();
      if (orderError) return orderError;
    }

    if (this.mode === "select") {
      let rows = table.filter((r) => this.matches(r));
      if (this.orderCol) {
        const col = this.orderCol;
        rows = [...rows].sort((a, b) => {
          const av = a[col] as string | number;
          const bv = b[col] as string | number;
          if (av < bv) return this.orderAsc ? -1 : 1;
          if (av > bv) return this.orderAsc ? 1 : -1;
          return 0;
        });
      }
      if (this.limitN !== null) rows = rows.slice(0, this.limitN);
      return this.finish(rows);
    }

    if (this.mode === "insert") {
      const items = Array.isArray(this.payload) ? this.payload : [this.payload as MockRow];
      const defaults = TABLE_DEFAULTS[this.table] ?? {};
      const inserted = items.map((item) => {
        const row: MockRow = {
          id: uid(this.table),
          created_at: nowIso(),
          ...defaults,
          ...item,
        };
        table.push(row);
        return row;
      });
      if (this.table === "tee_time_offers") {
        // Igual que el trigger bienvenida_primera_oferta (migración 0021).
        for (const hostId of new Set(inserted.map((r) => r.host_id as string))) {
          const yaTiene = store.credit_transactions.some(
            (t) => t.user_id === hostId && t.tipo === "bienvenida",
          );
          if (!yaTiene) {
            applyCreditTx({
              id: uid("tx"),
              user_id: hostId,
              tipo: "bienvenida",
              monto: 3,
              referencia: null,
              nota: "Créditos de bienvenida por publicar tu primera oferta",
              created_at: nowIso(),
            });
          }
        }
      }
      if (this.table === "reviews") {
        // Igual que el trigger reviews_falta_baja (0031).
        for (const r of inserted) {
          if ((r.rating as number) <= 2) {
            store.faltas.push({
              id: uid("falta"), user_id: r.receptor_id, request_id: r.request_id, tipo: "resena_baja",
              origen: "resena", reportado_por: r.autor_id, estado: "pendiente", grave: false,
              descripcion: [`${r.rating} estrella${r.rating === 1 ? "" : "s"}`, ...((r.tags as string[]) ?? []), r.comentario]
                .filter(Boolean).join(" · "),
              created_at: nowIso(),
            });
          }
        }
      }
      return this.finish(inserted);
    }

    if (this.mode === "update") {
      const targets = table.filter((r) => this.matches(r));
      targets.forEach((r) => {
        // Igual que el trigger profiles_reiniciar_ghin (0030): si cambia el
        // GHIN, se pierde la verificación.
        const p = this.payload as MockRow;
        if (this.table === "profiles" && "ghin_id" in p && (p.ghin_id ?? null) !== (r.ghin_id ?? null)) {
          Object.assign(r, {
            ghin_estado: "pendiente", ghin_fuente: null, handicap_verificado: null,
            ghin_verificado_at: null, ghin_revisado_at: null,
          });
        }
        Object.assign(r, p);
      });
      return this.finish(targets);
    }

    if (this.mode === "upsert") {
      const key = UPSERT_KEY[this.table] ?? "id";
      const items = Array.isArray(this.payload) ? (this.payload as MockRow[]) : [this.payload as MockRow];
      const out = items.map((payload) => {
        const existing = table.find((r) => r[key] === payload[key]);
        if (existing) {
          Object.assign(existing, payload, { updated_at: nowIso() });
          return existing;
        }
        const row: MockRow = { updated_at: nowIso(), created_at: nowIso(), ...payload };
        table.push(row);
        return row;
      });
      return this.finish(out);
    }

    if (this.mode === "delete") {
      const removed = table.filter((r) => this.matches(r));
      for (let i = table.length - 1; i >= 0; i--) {
        if (this.matches(table[i])) table.splice(i, 1);
      }
      return this.finish(removed);
    }

    return { data: null, error: { message: `Modo no soportado: ${this.mode}` } };
  }
}

export function mockFrom(table: MockTable) {
  return new MockQueryBuilder(table);
}
