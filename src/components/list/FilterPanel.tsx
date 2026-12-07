import { Button as AriaButton, Input, TextField, ToggleButton, ToggleButtonGroup } from 'react-aria-components'
import { cx } from '../../lib/cx'
import { distinct, OPERATORS, type Fields, type FieldType, type Match, type Rule, type SortKey } from '../../lib/query'
import { Icon } from '../ui/Icon'
import { InlineSelect } from '../ui/InlineSelect'
import { ghostSquareClass, linkBtnClass, primaryClass, segBtnClass, segClass, SortDirButton, toolClass } from './parts'

export interface PanelState {
  q: string
  rules: Rule[]
  match: Match
  sort: SortKey[]
  group: string
}

function ValueInput({
  type,
  label,
  value,
  onChange,
}: {
  type: FieldType
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <TextField aria-label={label} value={value} onChange={onChange} type={type} className="flex-1 min-w-0">
      <Input
        placeholder={label.endsWith('to') ? 'to' : label.endsWith('from') ? 'from' : 'value'}
        className={({ isFocused }) =>
          cx(
            'w-full [box-sizing:border-box] h-8 py-0 px-3 border-0 rounded-lg font-sans text-14 text-ink outline-none',
            isFocused ? 'shadow-field-focus' : 'shadow-[inset_0_0_0_1px_var(--color-line-strong)]',
          )
        }
      />
    </TextField>
  )
}

const CODE = '[font-family:ui-monospace,monospace] text-12 py-0.5 px-1 rounded-[2px] bg-canvas'
const ORDER_LABEL = 'text-12 font-medium whitespace-nowrap'

export function FilterPanel<T>({
  F,
  rows,
  st,
  set,
  quickName,
  onDone,
  onSave,
}: {
  F: Fields<T>
  rows: T[]
  st: PanelState
  set: (patch: Partial<PanelState>) => void
  quickName: string
  onDone: () => void
  onSave: () => void
}) {
  const patchRule = (i: number, patch: Partial<Rule>) => set({ rules: st.rules.map((r, j) => (j === i ? { ...r, ...patch } : r)) })
  const fieldOptions = (none?: string) => [
    ...(none ? [{ id: '', label: none }] : []),
    ...F.list.map((f) => ({ id: f.k, label: f.label })),
  ]
  const head = st.sort[0]
  const then = st.sort[1]
  const flip = (index: number) =>
    set({ sort: st.sort.map((s, j) => (j === index ? { ...s, dir: s.dir === 'desc' ? 'asc' : 'desc' } : s)) })
  const addButton = (
    <AriaButton
      onPress={() => {
        const used = st.rules.map((r) => r.f)
        const f = F.list.find((x) => !used.includes(x.k)) ?? F.list[0]
        set({ rules: [...st.rules, { f: f.k, op: OPERATORS[f.type][0][0], v: f.type === 'enum' ? [] : '' }] })
      }}
      className={linkBtnClass}
    >
      <Icon name="plus" size={14} />
      Add condition
    </AriaButton>
  )

  return (
    <section
      aria-label="Filters"
      className="grid grid-cols-[minmax(0,1fr)_minmax(260px,340px)] max-[900px]:grid-cols-[minmax(0,1fr)] gap-[16px_24px] p-4 bg-white border border-line rounded-2xl [animation:ams-rise-in-sm_.22s]"
    >
      <div className="flex flex-col gap-2 min-w-0">
        <div className="flex flex-wrap items-center gap-2 min-h-9">
          <b className="font-semibold text-ink">Conditions</b>
          {st.rules.length > 1 && (
            <>
              <span>Records must match</span>
              <ToggleButtonGroup
                aria-label="Match"
                selectionMode="single"
                disallowEmptySelection
                selectedKeys={[st.match]}
                onSelectionChange={(keys) => set({ match: [...keys][0] as Match })}
                className={segClass}
              >
                {(['all', 'any'] as const).map((m) => (
                  <ToggleButton key={m} id={m} className={(s) => segBtnClass(s, true)}>
                    {m}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
              <span>of them</span>
            </>
          )}
        </div>
        {st.rules.length ? (
          <>
            {st.rules.map((rule, i) => {
              const f = F.by[rule.f]
              const picked = rule.v as string[]
              return (
                <div key={i} className="flex flex-wrap items-start gap-2">
                  <span className="shrink-0 w-13 pt-[9px] text-12 leading-[18px] font-medium text-end">
                    {i ? (st.match === 'any' ? 'or' : 'and') : 'where'}
                  </span>
                  <InlineSelect
                    label="Field"
                    inlineLabel={false}
                    width="fill"
                    value={rule.f}
                    options={fieldOptions()}
                    onChange={(k) => {
                      const nf = F.by[k]
                      patchRule(i, { f: k, op: OPERATORS[nf.type][0][0], v: nf.type === 'enum' ? [] : '', v2: '' })
                    }}
                  />
                  <InlineSelect
                    label="Operator"
                    inlineLabel={false}
                    width="fill"
                    value={rule.op}
                    options={OPERATORS[f.type].map(([id, label]) => ({ id, label }))}
                    onChange={(op) => patchRule(i, { op })}
                  />
                  {f.type !== 'enum' && rule.op !== 'empty' && (
                    <span className="[flex:160px] flex items-center gap-2 text-12">
                      <ValueInput
                        type={f.type}
                        label={`${f.label} ${rule.op === 'btw' ? 'from' : 'value'}`}
                        value={String(rule.v ?? '')}
                        onChange={(v) => patchRule(i, { v })}
                      />
                      {rule.op === 'btw' && (
                        <>
                          <span>and</span>
                          <ValueInput
                            type={f.type}
                            label={`${f.label} to`}
                            value={rule.v2 ?? ''}
                            onChange={(v2) => patchRule(i, { v2 })}
                          />
                        </>
                      )}
                    </span>
                  )}
                  <AriaButton
                    aria-label="Remove condition"
                    onPress={() => set({ rules: st.rules.filter((_, j) => j !== i) })}
                    className={ghostSquareClass}
                  >
                    <Icon name="trash" size={16} />
                  </AriaButton>
                  {f.type === 'enum' && (
                    <div className="[flex:100%] flex flex-wrap gap-1 pl-15">
                      {distinct(f, rows).map((d) => {
                        const on = picked.includes(d.v)
                        return (
                          <ToggleButton
                            key={d.v}
                            isSelected={on}
                            onChange={() => patchRule(i, { v: on ? picked.filter((x) => x !== d.v) : [...picked, d.v] })}
                            className={({ isHovered, isFocusVisible }) =>
                              cx(
                                'inline-flex items-center gap-1 h-7 py-0 px-2.5 border-0 rounded-full font-sans text-12 font-medium cursor-pointer outline-none',
                                on ? 'bg-brand-600 text-white' : 'bg-white text-ink',
                                isFocusVisible
                                  ? 'shadow-focus'
                                  : on
                                    ? 'shadow-none'
                                    : isHovered
                                      ? 'shadow-[inset_0_0_0_1px_var(--color-brand-600)]'
                                      : 'shadow-[inset_0_0_0_1px_var(--color-line-strong)]',
                              )
                            }
                          >
                            {on && <Icon name="check" size={14} />}
                            {d.l}
                            <small className="font-medium opacity-70">{d.n}</small>
                          </ToggleButton>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
            <div className="pl-15">{addButton}</div>
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 py-2 pr-2 pl-3 rounded-lg border border-dashed border-line-strong">
            <span className="[flex:240px] text-12 leading-[18px]">
              No conditions yet. Add one, or click a status pill, a chip or a tag on any card.
            </span>
            {addButton}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-2 min-w-0 pl-6 max-[900px]:pl-0 border-l max-[900px]:border-l-0 border-line">
        <div className="flex flex-wrap items-center gap-2 min-h-9">
          <b className="font-semibold text-ink">Order</b>
        </div>
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
          <span className={ORDER_LABEL}>Sort by</span>
          <InlineSelect
            label="Sort by"
            inlineLabel={false}
            width="fill"
            value={head?.f ?? ''}
            options={fieldOptions('Default order')}
            onChange={(k) => set({ sort: k ? [{ f: k, dir: head?.dir ?? 'asc' }, ...st.sort.slice(1)] : [] })}
          />
          <SortDirButton dir={head?.dir ?? 'asc'} off={!head} onFlip={() => flip(0)} />
          <span className={ORDER_LABEL}>Then by</span>
          <InlineSelect
            label="Then sort by"
            inlineLabel={false}
            width="fill"
            isDisabled={!head}
            value={then?.f ?? ''}
            options={fieldOptions('Nothing')}
            onChange={(k) => set({ sort: [st.sort[0], ...(k ? [{ f: k, dir: then?.dir ?? 'asc' } as SortKey] : [])] })}
          />
          <SortDirButton dir={then?.dir ?? 'asc'} off={!then} onFlip={() => flip(1)} />
          <span className={ORDER_LABEL}>Group by</span>
          <span className="col-[2/4] flex min-w-0">
            <InlineSelect
              label="Group by"
              inlineLabel={false}
              width="fill"
              value={st.group}
              options={fieldOptions('None')}
              onChange={(group) => set({ group })}
            />
          </span>
        </div>
      </div>
      <footer className="col-[1/-1] flex flex-wrap items-center gap-2 pt-3 border-t border-line">
        <span className="[flex:260px] text-12 leading-[18px]">
          Tip: the search box takes the same conditions as text, for example <code className={CODE}>{quickName}:value</code> or{' '}
          <code className={CODE}>-{quickName}:value</code>.
        </span>
        <AriaButton onPress={() => set({ q: '', rules: [], match: 'all' })} className={linkBtnClass}>
          Clear all
        </AriaButton>
        <AriaButton onPress={onSave} className={(s) => toolClass(s)}>
          <Icon name="lv-save" size={16} />
          Save as view
        </AriaButton>
        <AriaButton onPress={onDone} className={primaryClass}>
          Done
        </AriaButton>
      </footer>
    </section>
  )
}
