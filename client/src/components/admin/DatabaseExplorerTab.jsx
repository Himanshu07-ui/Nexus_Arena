export function DatabaseExplorerTab({ dbMeta, selectedTable, tableData, onSelectTable }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-4 editorial-panel p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-[#D4CCBD] pb-2">
          <h2 className="font-display text-lg font-bold">PostgreSQL Tables</h2>
          <span className="font-mono text-xs px-2 py-0.5 bg-[#E9E2D3] border border-[#D4CCBD] rounded-[2px]">
            {dbMeta?.engine || 'pglite'}
          </span>
        </div>
        <div className="divide-y divide-[#D4CCBD] max-h-[65vh] overflow-y-auto">
          {(dbMeta?.tables || []).map((tb) => (
            <button
              key={tb.table}
              type="button"
              onClick={() => onSelectTable(tb.table)}
              className={`w-full flex items-center justify-between px-3 py-2 text-left text-xs transition-colors ${
                selectedTable === tb.table ? 'bg-[#252923] text-[#F6F2E9]' : 'hover:bg-[#E9E2D3]'
              }`}
            >
              <span className="font-mono">{tb.table}</span>
              <span className="font-mono opacity-80">{tb.count}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="lg:col-span-8 editorial-panel p-5 space-y-4 overflow-hidden">
        {!tableData ? (
          <p className="text-sm text-[#77776D]">Select a table to inspect schema and live rows.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D4CCBD] pb-3">
              <h3 className="font-display text-xl font-bold font-mono">{tableData.table}</h3>
              <span className="text-xs text-[#77776D]">
                {tableData.columns.length} columns · Showing up to 25 rows (hashes redacted)
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {tableData.columns.map((c) => (
                <span
                  key={c.column_name}
                  className="px-2 py-0.5 text-[11px] font-mono bg-[#E9E2D3] border border-[#D4CCBD] rounded-[2px]"
                >
                  {c.column_name}: <span className="text-[#A65E3C]">{c.data_type}</span>
                </span>
              ))}
            </div>

            <div className="overflow-x-auto border border-[#D4CCBD] rounded-[2px]">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#D4CCBD] bg-[#E9E2D3] text-left">
                    {tableData.columns.map((c) => (
                      <th key={c.column_name} className="py-2 px-3 font-mono whitespace-nowrap">
                        {c.column_name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D4CCBD]">
                  {tableData.rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={tableData.columns.length || 1}
                        className="py-6 px-3 text-center text-[#77776D]"
                      >
                        0 rows in this table.
                      </td>
                    </tr>
                  ) : (
                    tableData.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-[#E9E2D3]/45">
                        {tableData.columns.map((c) => {
                          const val = row[c.column_name];
                          const text =
                            val === null || val === undefined
                              ? 'NULL'
                              : typeof val === 'object'
                                ? JSON.stringify(val)
                                : String(val);
                          return (
                            <td
                              key={c.column_name}
                              className="py-2 px-3 font-mono text-[11px] max-w-[220px] truncate"
                              title={text}
                            >
                              {text}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
