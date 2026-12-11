import { useId } from 'react';
import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, Info, XCircle } from 'lucide-react';
import type { ValidationIssue } from '../domain/types';

export function Section({
  title,
  hint,
  icon,
  step,
  children,
  action,
  className = '',
}: {
  title: string;
  hint?: string;
  icon?: ReactNode;
  step?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <section className={`section${className ? ` ${className}` : ''}`}>
      <header className="section-head">
        <div className="section-title-wrap">
          {step ? <span className="section-step">{step}</span> : null}
          {icon ? <span className="section-icon">{icon}</span> : null}
          <div>
            <h2 className="section-title">{title}</h2>
            {hint ? <p className="section-hint">{hint}</p> : null}
          </div>
        </div>
        {action}
      </header>
      <div className="section-body">{children}</div>
    </section>
  );
}

export function Collapsible({
  title,
  hint,
  icon,
  children,
}: {
  title: string;
  hint?: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <details className="disclosure">
      <summary className="disclosure-summary">
        <span className="disclosure-title">
          {icon ? <span className="disclosure-icon">{icon}</span> : null}
          <span>
            <span className="field-label">{title}</span>
            {hint ? <span className="field-hint">{hint}</span> : null}
          </span>
        </span>
        <ChevronDown size={15} className="disclosure-chevron" />
      </summary>
      <div className="disclosure-body">{children}</div>
    </details>
  );
}

export function RangeField({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  step = 5,
  unit = '%',
  ariaLabel,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  ariaLabel?: string;
}) {
  const id = useId();
  return (
    <div className="field">
      <div className="range-head">
        <label className="field-label" htmlFor={id}>
          {label}
        </label>
        <span className="range-value">
          {value}
          {unit}
        </span>
      </div>
      <input
        id={id}
        type="range"
        className="range-input"
        value={value}
        min={min}
        max={max}
        step={step}
        aria-label={ariaLabel ?? label}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 0.1,
  unit,
  hint,
  disabled,
  inputId,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  hint?: string;
  disabled?: boolean;
  inputId?: string;
}) {
  const generated = useId();
  const id = inputId ?? generated;
  const invalid = !Number.isFinite(value) || (min !== undefined && value < min);
  return (
    <label className="field" htmlFor={id}>
      <span className="field-label">{label}</span>
      <span className={`number-wrap${invalid ? ' is-invalid' : ''}`}>
        <input
          id={id}
          type="number"
          className="number-input"
          value={Number.isFinite(value) ? value : ''}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          onChange={(event) => {
            onChange(event.target.valueAsNumber);
          }}
        />
        {unit ? <span className="number-unit">{unit}</span> : null}
      </span>
      {hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  hint,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: string;
  maxLength?: number;
}) {
  const id = useId();
  return (
    <label className="field" htmlFor={id}>
      <span className="field-label">{label}</span>
      <input
        id={id}
        type="text"
        className="text-input"
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
      />
      {hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  title?: string;
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  compact = false,
}: {
  value: T;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
  ariaLabel: string;
  compact?: boolean;
}) {
  return (
    <div
      className={`segmented${compact ? ' segmented-compact' : ''}`}
      role="group"
      aria-label={ariaLabel}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`segment${value === option.value ? ' is-active' : ''}`}
          aria-pressed={value === option.value}
          title={option.title}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={`switch-row${checked ? ' is-on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="switch-track" aria-hidden="true">
        <span className="switch-thumb" />
      </span>
      <span className="switch-copy">
        <span className="switch-label">{label}</span>
        {description ? <span className="switch-desc">{description}</span> : null}
      </span>
    </button>
  );
}

export function IssueList({ issues }: { issues: ValidationIssue[] }) {
  if (issues.length === 0) {
    return (
      <div className="issue-empty">
        <CheckCircle2 size={17} />
        <span>Todo listo. La configuración es válida para exportar.</span>
      </div>
    );
  }
  return (
    <ul className="issue-list">
      {issues.map((issueEntry) => {
        const Icon =
          issueEntry.severity === 'error'
            ? XCircle
            : issueEntry.severity === 'warning'
              ? AlertTriangle
              : Info;
        return (
          <li
            key={`${issueEntry.code}-${issueEntry.message}`}
            className={`issue issue-${issueEntry.severity}`}
          >
            <Icon size={16} className="issue-icon" />
            <span>{issueEntry.message}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function StatusPill({
  tone,
  children,
}: {
  tone: 'ready' | 'warning' | 'error' | 'neutral';
  children: ReactNode;
}) {
  return <span className={`status-pill status-${tone}`}>{children}</span>;
}
