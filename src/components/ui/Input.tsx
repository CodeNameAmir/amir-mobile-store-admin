import { useId, type InputHTMLAttributes } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export function Input({
  label,
  hint,
  error,
  id,
  className = '',
  ...rest
}: InputProps) {
  const autoId = useId();
  const fieldId = id || autoId;

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={fieldId} className="block text-xs font-medium text-[#111315]">
          {label}
        </label>
      )}
      <input
        id={fieldId}
        className={`w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd] disabled:bg-[#f6f6f7] disabled:text-[#7c818c] ${className}`}
        {...rest}
      />
      {hint && !error && <p className="text-[11px] text-[#7c818c]">{hint}</p>}
      {error && <p className="text-xs text-[#b42318]">{error}</p>}
    </div>
  );
}
