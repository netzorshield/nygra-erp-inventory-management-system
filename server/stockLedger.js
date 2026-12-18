// =============================================================================
// NYGRA ERP — Authoritative Stock Balance Layer (Chemicals · Packing · Main Godown FG)
//
// WHY THIS EXISTS
// ---------------
// Historically "current stock" was recomputed on every read by summing an in-memory
// merge of (a) hardcoded workbook constants in src/data/*.js, (b) catalog opening_stock
// and (c) the godown_ops ledger, then clamped with Math.max(0, ...). That design made it
// impossible to (1) enforce a floor in the database, (2) reset to a zero baseline, or
// (3) trust any balance, because the clamp silently hid negative results.
//
// THE MODEL
// ---------
//   godown_ops (append-mostly ledger)  +  <catalog>.opening_stock   ==  stock_balances
//
// stock_balances is a MATERIALISED PROJECTION of those two database inputs, and the
// database itself keeps it true:
//
//   * Triggers on godown_ops and on the three catalogs RECOMPUTE the affected item's
//     balance from scratch after every INSERT / UPDATE / DELETE. Recomputing (rather than
//     applying a delta) makes the projection self-correcting: renames, edits, reversals,
//     cascade deletes and even hand-written SQL all converge on the right number, and no
//     floating-point drift can accumulate across millions of movements.
//
//   * qty_milli is an INTEGER holding quantity x 1000 (KG -> grams, NOS/pcs -> thousandths).
//     Stock arithmetic is therefore exact: SQLite has no DECIMAL type, and REAL columns
//     cannot represent 0.1 + 0.2 exactly. Three decimals is the precision the ERP's own
//     UI, CSV exports and .toFixed(3) conventions already use.
//
//   * CHECK (qty_milli >= 0) is the hard floor. Because it lives on the projection and the
//     projection is driven by triggers, ANY write through ANY path — an API route, a
//     migration, a seed script, or DB Browser — aborts the whole statement (and therefore
//     the surrounding transaction) the moment it would drive an item below zero.
//
// The application-level guard (assertGodownNonNegativeDeductions) is kept in front of this
// as the UX layer: it produces a precise, human-readable 400 naming the item and the
// quantity available. This layer is the integrity backstop behind it. Defence in depth:
// the API explains, the database guarantees.
// =============================================================================

export const STOCK_MODULES = ['ch', 'pk', 'fg'];
export const STOCK_SCALE = 1000; // 3 decimal places, stored as integer milli-units

const CATALOG_BY_MODULE = {
  ch: 'chemical_catalog',
  pk: 'packing_catalog',
  fg: 'fg_catalog'
};

// The opening balance of a module comes from exactly ONE master table.
//
// Phenyle sticker SKUs deserve a note: all 20 of them exist in BOTH packing_catalog and
// sticker_variants. packing_catalog carries the real quantities (c. 5,000 NOS each) and is
// what the packing UI and the canonical engine have always used; sticker_variants.opening_stock
// carries small per-variant values (41, 20, 6, 0) that are variant metadata, not godown stock.
// The old getStickerLiveStock() summed sticker_variants + ledger, which is why stickers used to
// report a different balance from the rest of packing. That second formula is retired: stickers
// are ordinary packing SKUs balanced from packing_catalog like every other item.
const OPENING_SOURCES = {
  ch: [{ table: 'chemical_catalog', nameCol: 'name' }],
  pk: [{ table: 'packing_catalog', nameCol: 'name' }],
  fg: [{ table: 'fg_catalog', nameCol: 'name' }]
};

export const MODULE_LABELS = {
  ch: 'Chemicals Inventory',
  pk: 'Packing Materials',
  fg: 'Main Godown FG'
};

/** Quantity (possibly fractional) -> exact integer milli-units. */
export function toMilli(qty) {
  const n = Number(qty);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * STOCK_SCALE);
}

/** Integer milli-units -> display quantity. */
export function fromMilli(milli) {
  return Number((Number(milli || 0) / STOCK_SCALE).toFixed(3));
}

/**
 * The single SQL definition of an item's balance, used identically by the triggers and by
 * rebuild/verify so the projection and its definition can never drift apart.
 *   opening_stock (catalog, regardless of is_active)
 * + sum of inward  (k='tx', n)
 * - sum of outward (k='tx', o)
 * - sum of damage  (k='dmg', q when set, else o)
 */
function balanceExpr(moduleKey, keyExpr) {
  const opening = OPENING_SOURCES[moduleKey]
    .map(
      (src) =>
        `COALESCE((SELECT SUM(opening_stock) FROM ${src.table} WHERE lower(trim(${src.nameCol})) = ${keyExpr}), 0)`
    )
    .join('\n      + ');
  return `
    CAST(ROUND((
      ${opening}
      + COALESCE((SELECT SUM(COALESCE(n, 0) - COALESCE(o, 0)) FROM godown_ops
                  WHERE k = 'tx' AND m = '${moduleKey}' AND lower(trim(i)) = ${keyExpr}), 0)
      - COALESCE((SELECT SUM(COALESCE(NULLIF(q, 0), o, 0)) FROM godown_ops
                  WHERE k = 'dmg' AND m = '${moduleKey}' AND lower(trim(i)) = ${keyExpr}), 0)
    ) * ${STOCK_SCALE}) AS INTEGER)`;
}

/** Upsert that recomputes one item's balance from the ledger + catalog. */
function recomputeStmt(moduleKey, keyExpr, nameExpr) {
  return `
    INSERT INTO stock_balances (module, item_key, item_name, qty_milli, updated_at)
    VALUES ('${moduleKey}', ${keyExpr}, ${nameExpr}, ${balanceExpr(moduleKey, keyExpr)},
            strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    ON CONFLICT(module, item_key) DO UPDATE SET
      qty_milli = ${balanceExpr(moduleKey, `excluded.item_key`)},
      item_name = excluded.item_name,
      updated_at = excluded.updated_at;`;
}

const LEDGER_ROW_IS_STOCK = (alias) =>
  `${alias}.k IN ('tx', 'dmg') AND ${alias}.m IN ('ch', 'pk', 'fg')
   AND ${alias}.i IS NOT NULL AND trim(${alias}.i) <> ''`;

export function installStockLedger(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS stock_balances (
      module     TEXT    NOT NULL,
      item_key   TEXT    NOT NULL,
      item_name  TEXT    NOT NULL DEFAULT '',
      qty_milli  INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT,
      PRIMARY KEY (module, item_key),
      CHECK (module IN ('ch', 'pk', 'fg')),
      CHECK (qty_milli >= 0)
    );
  `);

  // Expression indexes so the per-item recompute stays O(rows for that SKU)
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_godown_ops_balance ON godown_ops (m, k, lower(trim(i)));
    CREATE INDEX IF NOT EXISTS idx_chemical_catalog_key ON chemical_catalog (lower(trim(name)));
    CREATE INDEX IF NOT EXISTS idx_packing_catalog_key ON packing_catalog (lower(trim(name)));
    CREATE INDEX IF NOT EXISTS idx_fg_catalog_key ON fg_catalog (lower(trim(name)));
  `);

  for (const mod of STOCK_MODULES) {
    const catalog = CATALOG_BY_MODULE[mod];

    // ---- Ledger triggers -------------------------------------------------
    // An UPDATE or DELETE can move a row between items (rename) or between modules, so both
    // the old and the new identity are recomputed. Guarded per module so each trigger body
    // can reference its own catalog table.
    db.exec(`
      DROP TRIGGER IF EXISTS stkbal_gops_ins_${mod};
      CREATE TRIGGER stkbal_gops_ins_${mod} AFTER INSERT ON godown_ops
      WHEN NEW.m = '${mod}' AND ${LEDGER_ROW_IS_STOCK('NEW')}
      BEGIN
        ${recomputeStmt(mod, 'lower(trim(NEW.i))', 'trim(NEW.i)')}
      END;

      DROP TRIGGER IF EXISTS stkbal_gops_upd_new_${mod};
      CREATE TRIGGER stkbal_gops_upd_new_${mod} AFTER UPDATE ON godown_ops
      WHEN NEW.m = '${mod}' AND ${LEDGER_ROW_IS_STOCK('NEW')}
      BEGIN
        ${recomputeStmt(mod, 'lower(trim(NEW.i))', 'trim(NEW.i)')}
      END;

      DROP TRIGGER IF EXISTS stkbal_gops_upd_old_${mod};
      CREATE TRIGGER stkbal_gops_upd_old_${mod} AFTER UPDATE ON godown_ops
      WHEN OLD.m = '${mod}' AND ${LEDGER_ROW_IS_STOCK('OLD')}
           AND (lower(trim(OLD.i)) <> lower(trim(COALESCE(NEW.i, ''))) OR COALESCE(NEW.m, '') <> OLD.m)
      BEGIN
        ${recomputeStmt(mod, 'lower(trim(OLD.i))', 'trim(OLD.i)')}
      END;

      DROP TRIGGER IF EXISTS stkbal_gops_del_${mod};
      CREATE TRIGGER stkbal_gops_del_${mod} AFTER DELETE ON godown_ops
      WHEN OLD.m = '${mod}' AND ${LEDGER_ROW_IS_STOCK('OLD')}
      BEGIN
        ${recomputeStmt(mod, 'lower(trim(OLD.i))', 'trim(OLD.i)')}
      END;
    `);

    // ---- Catalog triggers (opening balance is part of the projection) ----
    db.exec(`
      DROP TRIGGER IF EXISTS stkbal_cat_ins_${mod};
      CREATE TRIGGER stkbal_cat_ins_${mod} AFTER INSERT ON ${catalog}
      WHEN NEW.name IS NOT NULL AND trim(NEW.name) <> ''
      BEGIN
        ${recomputeStmt(mod, 'lower(trim(NEW.name))', 'trim(NEW.name)')}
      END;

      DROP TRIGGER IF EXISTS stkbal_cat_upd_new_${mod};
      CREATE TRIGGER stkbal_cat_upd_new_${mod} AFTER UPDATE ON ${catalog}
      WHEN NEW.name IS NOT NULL AND trim(NEW.name) <> ''
      BEGIN
        ${recomputeStmt(mod, 'lower(trim(NEW.name))', 'trim(NEW.name)')}
      END;

      DROP TRIGGER IF EXISTS stkbal_cat_upd_old_${mod};
      CREATE TRIGGER stkbal_cat_upd_old_${mod} AFTER UPDATE ON ${catalog}
      WHEN lower(trim(OLD.name)) <> lower(trim(COALESCE(NEW.name, '')))
      BEGIN
        ${recomputeStmt(mod, 'lower(trim(OLD.name))', 'trim(OLD.name)')}
      END;

      DROP TRIGGER IF EXISTS stkbal_cat_del_${mod};
      CREATE TRIGGER stkbal_cat_del_${mod} AFTER DELETE ON ${catalog}
      WHEN OLD.name IS NOT NULL AND trim(OLD.name) <> ''
      BEGIN
        ${recomputeStmt(mod, 'lower(trim(OLD.name))', 'trim(OLD.name)')}
      END;
    `);
  }

  // ---- Secondary opening-balance masters, if a module ever gains one ----
  for (const src of OPENING_SOURCES.pk.filter((s) => s.table !== CATALOG_BY_MODULE.pk)) {
    const { table, nameCol } = src;
    db.exec(`
      DROP TRIGGER IF EXISTS stkbal_${table}_ins;
      CREATE TRIGGER stkbal_${table}_ins AFTER INSERT ON ${table}
      WHEN NEW.${nameCol} IS NOT NULL AND trim(NEW.${nameCol}) <> ''
      BEGIN
        ${recomputeStmt('pk', `lower(trim(NEW.${nameCol}))`, `trim(NEW.${nameCol})`)}
      END;

      DROP TRIGGER IF EXISTS stkbal_${table}_upd;
      CREATE TRIGGER stkbal_${table}_upd AFTER UPDATE ON ${table}
      WHEN NEW.${nameCol} IS NOT NULL AND trim(NEW.${nameCol}) <> ''
      BEGIN
        ${recomputeStmt('pk', `lower(trim(NEW.${nameCol}))`, `trim(NEW.${nameCol})`)}
      END;

      DROP TRIGGER IF EXISTS stkbal_${table}_del;
      CREATE TRIGGER stkbal_${table}_del AFTER DELETE ON ${table}
      WHEN OLD.${nameCol} IS NOT NULL AND trim(OLD.${nameCol}) <> ''
      BEGIN
        ${recomputeStmt('pk', `lower(trim(OLD.${nameCol}))`, `trim(OLD.${nameCol})`)}
      END;
    `);
  }
}

/**
 * Remove the projection triggers. For ADMINISTRATIVE RESTORES ONLY (migration rollback,
 * archive reload), where historical data is replayed wholesale and may legitimately pass
 * through states the live floor forbids — for instance restoring a backup that already
 * contained items issuing more than their recorded opening balance.
 *
 * Always follow with installStockLedger(db) + rebuildStockBalances(db) in the same
 * transaction, so the floor is back on and the projection is true before anything else runs.
 * Never call this from a request path.
 */
export function dropStockLedgerTriggers(db) {
  const triggers = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND name LIKE 'stkbal_%'")
    .all();
  for (const t of triggers) db.exec(`DROP TRIGGER IF EXISTS ${t.name}`);
  return triggers.length;
}

/**
 * Recompute every balance from the ledger + catalogs. Safe to run repeatedly.
 * Used after install, after a reset, and by the verify/repair command.
 */
export function rebuildStockBalances(db) {
  const summary = {};
  db.exec('DELETE FROM stock_balances');
  for (const mod of STOCK_MODULES) {
    // Every item named by any opening-balance master or by the ledger gets a row, so a
    // deduction can never fail merely because a balance row was missing.
    const masterSelects = OPENING_SOURCES[mod]
      .map(
        (src) =>
          `SELECT lower(trim(${src.nameCol})) AS item_key, trim(${src.nameCol}) AS item_name
             FROM ${src.table} WHERE ${src.nameCol} IS NOT NULL AND trim(${src.nameCol}) <> ''`
      )
      .join('\n           UNION\n           ');
    const keys = db
      .prepare(
        `SELECT item_key, item_name FROM (
           ${masterSelects}
           UNION
           SELECT lower(trim(i)) AS item_key, trim(i) AS item_name FROM godown_ops
            WHERE m = ? AND k IN ('tx','dmg') AND i IS NOT NULL AND trim(i) <> ''
         ) GROUP BY item_key`
      )
      .all(mod);
    // NOTE: balanceExpr references the key three times (opening, inward/outward, damage), so a
    // NAMED parameter is required — three positional '?' would need three separate bindings and
    // silently evaluate the unbound ones to NULL, yielding opening stock with no ledger applied.
    const ins = db.prepare(
      `INSERT INTO stock_balances (module, item_key, item_name, qty_milli, updated_at)
       VALUES ($mod, $key, $name, $floor, strftime('%Y-%m-%dT%H:%M:%fZ','now'))`
    );
    const raw = db.prepare(`SELECT ${balanceExpr(mod, '$key')} AS v`);
    const shortfalls = [];
    for (const row of keys) {
      const computed = Number(raw.get({ key: row.item_key }).v || 0);
      if (computed < 0) {
        // Legacy inconsistency: the ledger issues more than the recorded opening ever held
        // (historically the inward side lived in the hardcoded workbook, not the database).
        // The balance floors at 0 and the shortfall is reported, never silently swallowed —
        // scripts/migrations/001_zero_baseline.mjs --fix-negative posts correcting entries.
        shortfalls.push({ module: mod, item: row.item_name, shortfall: fromMilli(-computed) });
      }
      ins.run({
        mod,
        key: row.item_key,
        name: row.item_name,
        floor: Math.max(0, computed)
      });
    }
    summary[mod] = { items: keys.length, shortfalls };
  }
  return summary;
}

/**
 * Compare the stored projection against a fresh computation. ok:false means something wrote
 * to the ledger without the triggers installed (e.g. an older build, or a restore).
 */
export function verifyStockBalances(db) {
  const drift = [];
  const shortfalls = [];
  for (const mod of STOCK_MODULES) {
    const rows = db.prepare('SELECT item_key, item_name, qty_milli FROM stock_balances WHERE module = ?').all(mod);
    const expect = db.prepare(`SELECT ${balanceExpr(mod, '$key')} AS v`);
    for (const r of rows) {
      const want = Number(expect.get({ key: r.item_key }).v || 0);
      // A legacy shortfall is reported on its own rather than as drift, so a known-bad item
      // cannot send the startup check into a rebuild loop it can never satisfy.
      if (want < 0) {
        shortfalls.push({ module: mod, item: r.item_name, shortfall: fromMilli(-want) });
      }
      if (Math.max(0, want) !== Number(r.qty_milli)) {
        drift.push({
          module: mod,
          item: r.item_name,
          stored: fromMilli(r.qty_milli),
          computed: fromMilli(want)
        });
      }
    }
  }
  return {
    ok: drift.length === 0,
    checked: db.prepare('SELECT COUNT(*) c FROM stock_balances').get().c,
    drift,
    shortfalls
  };
}

/** Authoritative available quantity for one item (0 when unknown). */
export function readStockBalance(db, moduleKey, itemName) {
  const mod = String(moduleKey || '').toLowerCase();
  if (!STOCK_MODULES.includes(mod)) return 0;
  const key = String(itemName || '').trim().toLowerCase();
  if (!key) return 0;
  const row = db.prepare('SELECT qty_milli FROM stock_balances WHERE module = ? AND item_key = ?').get(mod, key);
  return row ? fromMilli(row.qty_milli) : 0;
}

/** All balances for a module, as display quantities. */
export function readModuleBalances(db, moduleKey) {
  const mod = String(moduleKey || '').toLowerCase();
  if (!STOCK_MODULES.includes(mod)) return [];
  return db
    .prepare('SELECT item_key, item_name, qty_milli FROM stock_balances WHERE module = ? ORDER BY item_name')
    .all(mod)
    .map((r) => ({ key: r.item_key, name: r.item_name, stock: fromMilli(r.qty_milli) }));
}
