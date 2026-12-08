interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
  accentHex?: string;
}

export function ToggleSwitch({
  checked,
  onChange,
  label,
  disabled = false,
  accentHex = '#D4A359',
}: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="group relative inline-flex h-10 w-12 shrink-0 items-center justify-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4A359] disabled:cursor-not-allowed disabled:opacity-40"
    >
      <span
        className={`relative inline-flex h-6 w-11 items-center rounded-full border transition-colors duration-150 ${
          checked
            ? 'border-transparent'
            : 'border-white/15 bg-[#1B2028] group-hover:border-white/25'
        }`}
        style={checked ? { backgroundColor: accentHex } : undefined}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            checked ? 'translate-x-6 bg-[#090B0E]' : 'translate-x-1 bg-[#CBD5E1]'
          }`}
        />
      </span>
    </button>
  );
}
