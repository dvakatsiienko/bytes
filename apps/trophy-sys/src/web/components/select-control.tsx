/** The one dropdown look shared by the library and trophy control bars. */
export const SelectControl = <Value extends string>({
  className = '',
  hint,
  labels,
  options,
  value,
  onChange,
}: SelectControlProps<Value>) => (
  <select
    className = { `hint hint-right min-w-0 cursor-pointer border border-line bg-bg-soft px-2 py-1 text-[12px] tracking-[0.1em] text-dim uppercase transition-colors hover:text-fg-soft focus:border-orange focus:text-fg focus:outline-none ${ className }` }
    data-hint = { hint }
    value = { value }
    onChange = { (event) => onChange(event.target.value as Value) }>
    { options.map((option) => {
      return (
        <option key = { option } value = { option }>
          { labels[ option ] }
        </option>
      );
    }) }
  </select>
);

interface SelectControlProps<Value extends string> {
  className?: string;
  hint:       string;
  labels:     Record<Value, string>;
  onChange:   (value: Value) => void;
  /** Explicit — record key order is alphabetised by the linter. */
  options:    readonly Value[];
  value:      Value;
}
