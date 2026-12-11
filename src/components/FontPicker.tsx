import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import type { FontFamily } from '../domain/types';
import { FONT_FAMILIES } from '../domain/types';
import { FONT_CATALOG } from '../domain/typography';

export function FontPicker({
  value,
  onChange,
}: {
  value: FontFamily;
  onChange: (family: FontFamily) => void;
}) {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const [menuMaxHeight, setMenuMaxHeight] = useState(330);
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(0, FONT_FAMILIES.indexOf(value)),
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const optionRefs = useRef<Array<HTMLLIElement | null>>([]);
  const baseId = useId();
  const labelId = `${baseId}-label`;
  const listId = `${baseId}-list`;
  const current = FONT_CATALOG[value];

  useEffect(() => {
    setActiveIndex(Math.max(0, FONT_FAMILIES.indexOf(value)));
  }, [value]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.focus({ preventScroll: true });
    const list = listRef.current;
    const option = optionRefs.current[activeIndex];
    if (!list || !option) return;
    const top = option.offsetTop;
    const bottom = top + option.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = bottom - list.clientHeight;
    }
  }, [open, activeIndex]);

  useEffect(() => {
    if (!open) return;
    // The picker lives in a scrollable sidebar; flip the menu upwards when the
    // remaining space below the trigger is too small to show it.
    const trigger = triggerRef.current;
    const scroller = trigger?.closest<HTMLElement>('.sidebar');
    if (!trigger || !scroller) return;
    const triggerRect = trigger.getBoundingClientRect();
    const scrollerRect = scroller.getBoundingClientRect();
    const spaceBelow = scrollerRect.bottom - triggerRect.bottom - 12;
    const spaceAbove = triggerRect.top - scrollerRect.top - 12;
    setOpenUp(spaceAbove > spaceBelow);
    setMenuMaxHeight(Math.max(180, Math.floor(Math.max(spaceAbove, spaceBelow))));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open]);

  function choose(family: FontFamily) {
    onChange(family);
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  }

  function handleTriggerKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
    }
  }

  function handleListKeyDown(event: React.KeyboardEvent<HTMLUListElement>) {
    const last = FONT_FAMILIES.length - 1;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        setActiveIndex((index) => (index >= last ? 0 : index + 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        setActiveIndex((index) => (index <= 0 ? last : index - 1));
        break;
      case 'Home':
        event.preventDefault();
        setActiveIndex(0);
        break;
      case 'End':
        event.preventDefault();
        setActiveIndex(last);
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        choose(FONT_FAMILIES[activeIndex]);
        break;
      case 'Escape':
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus({ preventScroll: true });
        break;
      case 'Tab':
        setOpen(false);
        break;
      default: {
        const letter = event.key.toLowerCase();
        if (letter.length !== 1 || !/[a-z0-9]/.test(letter)) return;
        for (let offset = 1; offset <= FONT_FAMILIES.length; offset += 1) {
          const index = (activeIndex + offset) % FONT_FAMILIES.length;
          if (FONT_CATALOG[FONT_FAMILIES[index]].label.toLowerCase().startsWith(letter)) {
            setActiveIndex(index);
            return;
          }
        }
      }
    }
  }

  return (
    <div className="field font-picker" ref={rootRef}>
      <span className="field-label" id={labelId}>
        Familia
      </span>
      <button
        ref={triggerRef}
        type="button"
        className={`font-trigger${open ? ' is-open' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${labelId} ${baseId}-value`}
        onClick={() => setOpen((currentOpen) => !currentOpen)}
        onKeyDown={handleTriggerKeyDown}
      >
        <span
          className="font-trigger-preview"
          id={`${baseId}-value`}
          style={{ fontFamily: current.cssName }}
        >
          {current.label}
        </span>
        <span className="font-trigger-meta">{current.category}</span>
        <ChevronDown size={16} className="font-trigger-chevron" />
      </button>

      {open ? (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-labelledby={labelId}
          aria-activedescendant={`${baseId}-${FONT_FAMILIES[activeIndex]}`}
          tabIndex={-1}
          className={`font-menu${openUp ? ' is-above' : ''}`}
          style={{ maxHeight: menuMaxHeight }}
          onKeyDown={handleListKeyDown}
        >
          {FONT_FAMILIES.map((family, index) => {
            const definition = FONT_CATALOG[family];
            const selected = family === value;
            return (
              <li
                key={family}
                id={`${baseId}-${family}`}
                ref={(node) => {
                  optionRefs.current[index] = node;
                }}
                role="option"
                aria-label={definition.label}
                aria-selected={selected}
                className={`font-option${selected ? ' is-selected' : ''}${
                  index === activeIndex ? ' is-active' : ''
                }`}
                onClick={() => choose(family)}
                onMouseEnter={() => setActiveIndex(index)}
              >
                <span
                  className="font-option-name"
                  style={{ fontFamily: definition.cssName }}
                >
                  {definition.label}
                </span>
                <span className="font-option-meta">
                  {definition.category}
                  {definition.supportsBold ? ' · Negrita' : ''}
                  {definition.supportsItalic ? ' · Cursiva' : ''}
                </span>
                {selected ? <Check size={15} className="font-option-check" /> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
