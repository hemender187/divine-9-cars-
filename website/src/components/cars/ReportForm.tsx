import clsx from 'clsx';
import { Input, Select, Textarea } from '@/components/ui';
import { PAPER_FIELDS, SECTIONS, STATUS_LABEL, TYRES, TYRE_OPTIONS, itemKey, itemOf, type CarReport, type ItemStatus } from '@/lib/report';

/** Seller-filled car report: papers, tyres and a condition checklist. Everything is optional except where noted. */
export function ReportForm({ value: r, onChange }: { value: CarReport; onChange: (r: CarReport) => void }) {
  const setField = (k: keyof CarReport, v: string) => onChange({ ...r, [k]: v });
  const setItem = (sec: string, it: string, patch: { s?: ItemStatus; note?: string }) => {
    const cur = itemOf(r, sec, it);
    onChange({ ...r, items: { ...(r.items ?? {}), [itemKey(sec, it)]: { ...cur, ...patch } } });
  };
  const setSection = (sec: string, s: ItemStatus) => {
    const items = { ...(r.items ?? {}) };
    for (const it of SECTIONS.find((x) => x.title === sec)!.items) items[itemKey(sec, it)] = { s, note: s === 'issue' ? items[itemKey(sec, it)]?.note : undefined };
    onChange({ ...r, items });
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h3 className="mb-3 font-semibold">Papers and history</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          {PAPER_FIELDS.map((f) => f.options ? (
            <Select key={f.key} label={f.label} value={(r[f.key] as string) ?? ''} onChange={(e) => setField(f.key, e.target.value)}>
              <option value="">Select</option>{f.options.map((o) => <option key={o}>{o}</option>)}
            </Select>
          ) : (
            <Input key={f.key} label={f.label} type={f.type === 'date' ? 'date' : 'text'} maxLength={40} value={(r[f.key] as string) ?? ''} onChange={(e) => setField(f.key, e.target.value)} />
          ))}
          <Input label="No. of airbags" inputMode="numeric" maxLength={2} value={r.airbags ?? ''} onChange={(e) => setField('airbags', e.target.value.replace(/\D/g, ''))} />
          <Input label="No. of power windows" inputMode="numeric" maxLength={1} value={r.power_windows ?? ''} onChange={(e) => setField('power_windows', e.target.value.replace(/\D/g, ''))} />
        </div>
      </div>

      <div>
        <h3 className="mb-3 font-semibold">Tyres (tread left)</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          {TYRES.map((t) => (
            <Select key={t.key} label={t.label} value={r.tyres?.[t.key] ?? ''} onChange={(e) => onChange({ ...r, tyres: { ...(r.tyres ?? {}), [t.key]: e.target.value } })}>
              <option value="">Select</option>{TYRE_OPTIONS.map((o) => <option key={o}>{o}</option>)}
            </Select>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <div>
          <h3 className="font-semibold">Condition checklist</h3>
          <p className="text-sm text-ink-muted">Everything starts as <strong>OK</strong>. Mark anything that has a problem or was repaired as <strong>Issue</strong> and add a short note. Use N/A for features the car doesn't have.</p>
        </div>
        {SECTIONS.map((sec) => (
          <details key={sec.title} className="rounded-xl border border-line bg-white" open={sec.title === 'Exterior'}>
            <summary className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3 font-semibold">
              <span>{sec.title}</span>
              <span className="text-[13px] font-normal text-ink-muted">{sec.items.filter((it) => itemOf(r, sec.title, it).s === 'issue').length || 'No'} issue(s)</span>
            </summary>
            <div className="flex flex-col divide-y divide-line border-t border-line">
              <div className="flex justify-end gap-2 px-4 py-2 text-[13px]">
                <button type="button" className="font-semibold text-link" onClick={() => setSection(sec.title, 'ok')}>Mark all OK</button>
              </div>
              {sec.items.map((it) => {
                const v = itemOf(r, sec.title, it);
                return (
                  <div key={it} className="flex flex-col gap-2 px-4 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[15px]">{it}</span>
                      <div className="inline-flex overflow-hidden rounded-lg border border-line-strong" role="radiogroup" aria-label={it}>
                        {(['ok', 'issue', 'na'] as const).map((s) => (
                          <button key={s} type="button" role="radio" aria-checked={v.s === s} onClick={() => setItem(sec.title, it, { s })}
                            className={clsx('px-3 py-1.5 text-[13px] font-semibold', v.s === s ? (s === 'ok' ? 'bg-success text-white' : s === 'issue' ? 'bg-danger text-white' : 'bg-ink-muted text-white') : 'bg-white text-ink')}>
                            {STATUS_LABEL[s]}
                          </button>
                        ))}
                      </div>
                    </div>
                    {v.s === 'issue' && (
                      <Input label="What is the issue / work done?" maxLength={120} value={v.note ?? ''} onChange={(e) => setItem(sec.title, it, { note: e.target.value })} placeholder="e.g. Repainted, minor scratch, needs replacement" />
                    )}
                  </div>
                );
              })}
            </div>
          </details>
        ))}
      </div>

      <Textarea label="Other comments" rows={3} maxLength={1000} value={r.comments ?? ''} onChange={(e) => setField('comments', e.target.value)} placeholder="e.g. PPF / ceramic coating, recent service, new battery…" />
    </div>
  );
}
