import { useId, type TextareaHTMLAttributes } from 'react';

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export function Textarea({
  label,
  hint,
  error,
  id,
  className = '',
  ...rest
}: TextareaProps) {
  const autoId = useId();
  const fieldId = id || autoId;

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={fieldId} className="block text-xs font-medium text-[#111315]">
          {label}
        </label>
      )}
      <textarea
        id={fieldId}
        className={`w-full p-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd] disabled:bg-[#f6f6f7] disabled:text-[#7c818c] ${className}`}
        {...rest}
      />
      {hint && !error && <p className="text-[11px] text-[#7c818c]">{hint}</p>}
      {error && <p className="text-xs text-[#b42318]">{error}</p>}
    </div>
  );
}
