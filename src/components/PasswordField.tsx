import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export interface PasswordFieldProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  inputRef?: React.Ref<HTMLInputElement>;
  leftIcon?: React.ReactNode;
  containerClassName?: string;
  defaultVisible?: boolean;
  visible?: boolean;
  onVisibleChange?: (visible: boolean) => void;
}

/** Password input with mobile- and desktop-safe eye visibility toggle. */
export const PasswordField: React.FC<PasswordFieldProps> = ({
  inputRef,
  leftIcon,
  containerClassName = '',
  className = '',
  defaultVisible = false,
  visible: controlledVisible,
  onVisibleChange,
  disabled,
  ...rest
}) => {
  const [internalVisible, setInternalVisible] = useState(defaultVisible);
  const visible = controlledVisible !== undefined ? controlledVisible : internalVisible;
  const toggleVisible = () => {
    const next = !visible;
    if (onVisibleChange) {
      onVisibleChange(next);
    } else {
      setInternalVisible(next);
    }
  };

  const paddingLeftClass = leftIcon ? 'pl-10' : '';
  const mergedClassName = `${className} pr-11`.trim();

  return (
    <div className={`relative ${containerClassName}`}>
      {leftIcon && (
        <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400">
          {leftIcon}
        </span>
      )}
      <input
        ref={inputRef}
        type={visible ? 'text' : 'password'}
        disabled={disabled}
        className={`${paddingLeftClass} ${mergedClassName}`.trim()}
        {...rest}
      />
      <button
        type="button"
        disabled={disabled}
        onMouseDown={(e) => e.preventDefault()}
        onClick={toggleVisible}
        aria-label={visible ? 'Sembunyikan password' : 'Tampilkan password'}
        aria-pressed={visible}
        title={visible ? 'Sembunyikan password' : 'Tampilkan password'}
        className="absolute inset-y-0 right-0 z-10 flex items-center justify-center px-3 text-slate-500 hover:text-[#1677db] active:text-[#0D47A1] rounded-r-xl focus:outline-none disabled:opacity-40 cursor-pointer touch-manipulation"
      >
        {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
};
