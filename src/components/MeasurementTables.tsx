import { useState, useEffect, useCallback } from 'react';
import { getMeasurements, saveMeasurements, type MeasurementDTO } from '../api/measurements';

interface TableData {
  id: string;
  title: string;
  rows: string[];
  cols: string[];
  cells: Record<string, string>;
}

interface MeasurementTablesProps {
  modelId: number;
  readOnly?: boolean;
}

const S = {
  wrap:      { display: 'flex', flexDirection: 'column' as const, gap: 12 },
  header:    { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  title:     { margin: 0, fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' as const, letterSpacing: '0.06em' },
  addBtn:    { display: 'flex', alignItems: 'center', gap: 4, padding: '5px 11px', borderRadius: 8, fontSize: 12, fontWeight: 600, color: '#f97316', background: 'rgba(249,115,22,0.10)', border: '1px solid rgba(249,115,22,0.3)', cursor: 'pointer' },
  card:      { borderRadius: 10, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.07)', background: 'rgba(255,255,255,0.04)' },
  cardHead:  { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '9px 14px', borderBottom: '1px solid rgba(255,255,255,0.06)', background: 'rgba(255,255,255,0.04)' },
  tableName: { fontSize: 13, fontWeight: 700, color: '#e2e8f0' },
  btnGroup:  { display: 'flex', gap: 6 },
  delBtn:    { fontSize: 11, fontWeight: 600, color: '#f87171', background: 'transparent', border: '1px solid rgba(248,113,113,0.3)', borderRadius: 6, padding: '3px 8px', cursor: 'pointer' },
  saveBtn:   (saving: boolean) => ({ fontSize: 11, fontWeight: 700, color: '#fff', background: saving ? '#94a3b8' : '#f97316', border: 'none', borderRadius: 6, padding: '3px 10px', cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.7 : 1 }),
  overflowX: { overflowX: 'auto' as const },
  table:     { width: '100%', borderCollapse: 'collapse' as const, fontSize: 12 },
  th:        (extra?: object) => ({ padding: '6px 10px', fontSize: 11, fontWeight: 700, color: '#94a3b8', borderBottom: '1px solid rgba(255,255,255,0.07)', background: 'rgba(255,255,255,0.04)', textAlign: 'left' as const, whiteSpace: 'nowrap' as const, ...extra }),
  thCenter:  { padding: '6px 10px', fontSize: 11, fontWeight: 700, color: '#94a3b8', borderBottom: '1px solid rgba(255,255,255,0.07)', borderLeft: '1px solid rgba(255,255,255,0.06)', background: 'rgba(255,255,255,0.04)', textAlign: 'center' as const, minWidth: 64 },
  td:        (even: boolean) => ({ padding: '4px 10px', borderBottom: '1px solid rgba(255,255,255,0.04)', background: even ? 'rgba(255,255,255,0.02)' : 'transparent', fontSize: 12, fontWeight: 600, color: '#cbd5e1', whiteSpace: 'nowrap' as const }),
  tdCell:    (even: boolean) => ({ padding: 3, borderBottom: '1px solid rgba(255,255,255,0.04)', borderLeft: '1px solid rgba(255,255,255,0.06)', background: even ? 'rgba(255,255,255,0.02)' : 'transparent' }),
  input:     { width: '100%', padding: '4px 6px', textAlign: 'center' as const, fontSize: 12, color: '#f1f5f9', background: 'transparent', border: '1px solid transparent', borderRadius: 4, outline: 'none', boxSizing: 'border-box' as const },
  addColBtn: { display: 'flex', alignItems: 'center', gap: 2, padding: '2px 7px', borderRadius: 5, fontSize: 11, fontWeight: 600, color: '#f97316', background: 'rgba(249,115,22,0.08)', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap' as const },
  addRowBtn: { display: 'flex', alignItems: 'center', gap: 4, padding: '4px 10px', borderRadius: 5, fontSize: 11, fontWeight: 600, color: '#94a3b8', background: 'rgba(255,255,255,0.03)', border: '1px dashed rgba(255,255,255,0.1)', cursor: 'pointer' },
  xBtn:      { background: 'none', border: 'none', cursor: 'pointer', color: '#475569', padding: 0, lineHeight: 1, fontSize: 12, flexShrink: 0 },
  emptyBox:  { padding: '24px 16px', textAlign: 'center' as const, border: '1px dashed rgba(255,255,255,0.08)', borderRadius: 10 },
  emptyTxt:  { margin: 0, fontSize: 12, color: '#475569' },
};

function parseMeasurements(dtos: MeasurementDTO[]): TableData[] {
  const map: Record<string, TableData> = {};
  dtos.forEach(d => {
    const key = d.tableLabel ?? 'Genel';
    if (!map[key]) map[key] = { id: key, title: key, rows: [], cols: [], cells: {} };
    const t = map[key];
    if (!t.rows.includes(d.rowLabel)) t.rows.push(d.rowLabel);
    if (!t.cols.includes(d.colLabel)) t.cols.push(d.colLabel);
    t.cells[`${d.rowLabel}__${d.colLabel}`] = d.value;
  });
  return Object.values(map);
}

export default function MeasurementTables({ modelId, readOnly = false }: MeasurementTablesProps) {
  const [tables, setTables] = useState<TableData[]>([]);
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    if (!modelId) return;
    getMeasurements(modelId)
      .then(dtos => setTables(parseMeasurements(dtos)))
      .catch(() => setTables([]));
  }, [modelId]);

  const addTable = useCallback(() => {
    const title = window.prompt('Table name:');
    if (!title?.trim()) return;
    setTables(prev => [...prev, { id: Date.now().toString(), title: title.trim(), rows: [], cols: [], cells: {} }]);
  }, []);

  const deleteTable = useCallback((tableId: string) => {
    setTables(prev => prev.filter(t => t.id !== tableId));
  }, []);

  const saveTable = useCallback(async (table: TableData) => {
    setSavingId(table.id);
    try {
      const existing = await getMeasurements(modelId).catch(() => [] as MeasurementDTO[]);
      const otherDtos = existing.filter(d => (d.tableLabel ?? 'Genel') !== table.title);
      const thisDtos = table.rows.flatMap(row =>
        table.cols.flatMap(col => {
          const value = table.cells[`${row}__${col}`];
          return value?.trim() ? [{ tableLabel: table.title, rowLabel: row, colLabel: col, value: value.trim() }] : [];
        })
      );
      await saveMeasurements(modelId, [...otherDtos, ...thisDtos]);
    } finally {
      setSavingId(null);
    }
  }, [modelId]);

  const updateTable = useCallback((tableId: string, updater: (t: TableData) => TableData) => {
    setTables(prev => prev.map(t => t.id === tableId ? updater(t) : t));
  }, []);

  return (
    <div style={S.wrap}>
      <div style={S.header}>
        <p style={S.title}>Measurement Tables {tables.length > 0 && `(${tables.length})`}</p>
        {!readOnly && (
          <button type="button" onClick={addTable} style={S.addBtn}>
            + New Table
          </button>
        )}
      </div>

      {tables.length === 0 && (
        <div style={S.emptyBox}>
          <p style={S.emptyTxt}>
            {readOnly ? 'No measurement tables added yet.' : 'No tables yet. Use "+ New Table" to add one.'}
          </p>
        </div>
      )}

      {tables.map(table => (
        <div key={table.id} style={S.card}>
          {/* Table header bar */}
          <div style={S.cardHead}>
            <span style={S.tableName}>{table.title}</span>
            {!readOnly && (
              <div style={S.btnGroup}>
                <button type="button" onClick={() => deleteTable(table.id)} style={S.delBtn}>Delete</button>
                <button
                  type="button"
                  onClick={() => saveTable(table)}
                  disabled={savingId === table.id}
                  style={S.saveBtn(savingId === table.id)}
                >
                  {savingId === table.id ? '...' : 'Save'}
                </button>
              </div>
            )}
          </div>

          {/* Table grid */}
          <div style={S.overflowX}>
            <table style={S.table}>
              <thead>
                <tr>
                  <th style={S.th({ minWidth: 110 })}>MEASUREMENT / SIZE</th>
                  {table.cols.map(col => (
                    <th key={col} style={S.thCenter}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 3 }}>
                        {col}
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => updateTable(table.id, t => {
                              const cells = { ...t.cells };
                              t.rows.forEach(row => delete cells[`${row}__${col}`]);
                              return { ...t, cols: t.cols.filter(c => c !== col), cells };
                            })}
                            style={S.xBtn}
                          >✕</button>
                        )}
                      </div>
                    </th>
                  ))}
                  {!readOnly && (
                    <th style={{ ...S.thCenter, minWidth: 60 }}>
                      <button
                        type="button"
                        onClick={() => {
                          const val = window.prompt('New column name:');
                          if (!val?.trim() || table.cols.includes(val.trim())) return;
                          updateTable(table.id, t => ({ ...t, cols: [...t.cols, val.trim()] }));
                        }}
                        style={S.addColBtn}
                      >+ Column</button>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, ri) => (
                  <tr key={row}>
                    <td style={S.td(ri % 2 === 0)}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => updateTable(table.id, t => {
                              const cells = { ...t.cells };
                              t.cols.forEach(col => delete cells[`${row}__${col}`]);
                              return { ...t, rows: t.rows.filter(r => r !== row), cells };
                            })}
                            style={S.xBtn}
                          >✕</button>
                        )}
                        {row}
                      </div>
                    </td>
                    {table.cols.map(col => {
                      const key = `${row}__${col}`;
                      return (
                        <td key={col} style={S.tdCell(ri % 2 === 0)}>
                          <input
                            type="text"
                            value={table.cells[key] ?? ''}
                            disabled={readOnly}
                            onChange={e => {
                              const val = e.target.value;
                              updateTable(table.id, t => ({ ...t, cells: { ...t.cells, [key]: val } }));
                            }}
                            style={S.input}
                            onFocus={e => { if (!readOnly) e.currentTarget.style.borderColor = '#f97316'; }}
                            onBlur={e => (e.currentTarget.style.borderColor = 'transparent')}
                          />
                        </td>
                      );
                    })}
                    {!readOnly && <td style={S.tdCell(ri % 2 === 0)} />}
                  </tr>
                ))}
              </tbody>
              {!readOnly && (
                <tfoot>
                  <tr>
                    <td colSpan={table.cols.length + 2} style={{ padding: '6px 10px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                      <button
                        type="button"
                        onClick={() => {
                          const val = window.prompt('Row name:');
                          if (!val?.trim() || table.rows.includes(val.trim())) return;
                          updateTable(table.id, t => ({ ...t, rows: [...t.rows, val.trim()] }));
                        }}
                        style={S.addRowBtn}
                      >+ Add Row</button>
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
