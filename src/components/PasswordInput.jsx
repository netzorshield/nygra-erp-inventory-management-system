import React from 'react';
import { Eye, EyeOff } from 'lucide-react';

// One password field with a show/hide toggle, used everywhere so they all behave the same.
//
// The rules that keep the field and the icon in step:
// - `visible` is the single source of truth: the input type, the icon, the tooltip and aria-pressed
//   are all derived from it in the same render.
//   Masked   -> type="password", crossed-out eye (EyeOff), tooltip "Show password"
//   Revealed -> type="text",     open eye (Eye),          tooltip "Hide password"
//   The ICON shows the current state (open eye = you can see the password); the tooltip and
//   aria-label name what a click will do.
// - Browser autofill can put a value in the field without a React change event. It is copied into
//   state when autofill happens (animationstart hook, see index.css) and again before toggling, so
//   switching the type never shows or keeps a stale value.
// - The browser's own reveal button (Edge) is hidden in index.css, so there is only one toggle.
// - Toggling keeps focus and the caret position in the field.
export default function PasswordInput({
  value,
  onChange,
  inputClassName = '',
  buttonClassName = 'absolute right-3 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer',
  iconClassName = 'w-3.5 h-3.5',
  defaultVisible = false,
  visible: visibleProp,
  onVisibleChange,
  inputRef: externalRef,
  ...inputProps
}) {
  const [visibleState, setVisibleState] = React.useState(Boolean(defaultVisible));
  const controlled = typeof visibleProp === 'boolean';
  const visible = controlled ? visibleProp : visibleState;
  const localRef = React.useRef(null);
  const ref = externalRef || localRef;

  // Push a value the browser filled in (autofill, password manager) into React state.
  const syncFromDom = React.useCallback(() => {
    const el = ref.current;
    if (!el || typeof onChange !== 'function') return;
    if (el.value !== String(value ?? '')) {
      onChange({ target: el, currentTarget: el, type: 'change' });
    }
  }, [ref, onChange, value]);

  const toggle = () => {
    syncFromDom();
    const el = ref.current;
    const start = el?.selectionStart;
    const end = el?.selectionEnd;
    const next = !visible;
    if (!controlled) setVisibleState(next);
    if (typeof onVisibleChange === 'function') onVisibleChange(next);
    // Restore the caret after the type change re-renders the field.
    requestAnimationFrame(() => {
      const node = ref.current;
      if (!node || document.activeElement !== node) return;
      try {
        if (typeof start === 'number') node.setSelectionRange(start, end ?? start);
      } catch {
        // some input types do not support selection ranges
      }
    });
  };

  const label = visible ? 'Hide password' : 'Show password';
  return (
    <>
      <input
        {...inputProps}
        ref={ref}
        type={visible ? 'text' : 'password'}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={value}
        onChange={onChange}
        onAnimationStart={(e) => {
          if (e.animationName === 'nygra-autofill-start') syncFromDom();
          inputProps.onAnimationStart?.(e);
        }}
        data-password-visible={visible ? 'true' : 'false'}
        className={inputClassName}
      />
      <button
        type="button"
        // Keep focus in the input: clicking the button must not blur the field.
        onMouseDown={(e) => e.preventDefault()}
        onClick={toggle}
        className={buttonClassName}
        title={label}
        aria-label={label}
        aria-pressed={visible}
        data-password-toggle
        data-password-state={visible ? 'visible' : 'hidden'}
      >
        {visible ? <Eye className={iconClassName} aria-hidden="true" /> : <EyeOff className={iconClassName} aria-hidden="true" />}
      </button>
    </>
  );
}
