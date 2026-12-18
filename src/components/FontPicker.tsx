import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import type { FontFamily } from '../domain/types';
import { FONT_FAMILIES } from '../domain/types';
import { FONT_CATALOG } from '../domain/typography';

interface MenuPosition {
  left: number;
  width: number;
  maxHeight: number;
  top?: number;
  bottom?: number;
}

export function FontPicker({
  value,
  onChange,
}: {
  value: FontFamily;
  onChange: (family: FontFamily) => void;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(0, FONT_FAMILIES.indexOf(value)),
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const optionRefs = useRef<Array<HTMLLIElement | null>>([]);
  const baseId = useId();
  const labelId = `${baseId}-label`;
  const listId = `${baseId}-list`;
  const current = FONT_CATALOG[value];
  const positioned = position !== null;

  useEffect(() => {
    setActiveIndex(Math.max(0, FONT_FAMILIES.indexOf(value)));
  }, [value]);

  // Anchor the menu to the trigger using fixed viewport coordinates. Rendering
  // it in a portal keeps it out of the property popup and card editor scroll
  // containers, so there is only one scrollbar and nothing clips the list.
  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }
    const update = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const viewportWidth =
        window.innerWidth ||
        document.documentElement.clientWidth ||
        1024;
      const viewportHeight =
        window.innerHeight ||
        document.documentElement.clientHeight ||
        768;
      const margin = 8;
      const gap = 6;
      const width = Math.min(
        Math.max(rect.width, 300),
        Math.max(200, viewportWidth - margin * 2),
      );
      const left = Math.min(
        Math.max(margin, rect.left),
        Math.max(margin, viewportWidth - margin - width),
      );
      const spaceBelow = Math.max(0, viewportHeight - rect.bottom - margin - gap);
      const spaceAbove = Math.max(0, rect.top - margin - gap);
      const openUp = spaceAbove > spaceBelow && spaceBelow < 240;
      const available = Math.max(spaceAbove, spaceBelow);
      const maxHeight = Math.min(330, Math.max(120, Math.floor(available)));
      setPosition(
        openUp
          ? {
              left,
              width,
              maxHeight,
              bottom: viewportHeight - rect.top + gap,
            }
          : {
              left,
              width,
              maxHeight,
              top: rect.bottom + gap,
            },
      );
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open || !positioned) return;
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
  }, [open, positioned, activeIndex]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        !rootRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setOpen(false);
      }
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
          if (
            FONT_CATALOG[FONT_FAMILIES[index]].label
              .toLowerCase()
              .startsWith(letter)
          ) {
            setActiveIndex(index);
            return;
          }
        }
      }
    }
  }

  const menu =
    open && position ? (
      <ul
        ref={(node) => {
          menuRef.current = node;
          listRef.current = node;
        }}
        id={listId}
        role="listbox"
        aria-labelledby={labelId}
        aria-activedescendant={`${baseId}-${FONT_FAMILIES[activeIndex]}`}
        tabIndex={-1}
        className={`font-menu${position.bottom !== undefined ? ' is-above' : ''}`}
        style={{
          position: 'fixed',
          left: position.left,
          width: position.width,
          maxHeight: position.maxHeight,
          top: position.top,
          bottom: position.bottom,
        }}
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
              {selected ? (
                <Check size={15} className="font-option-check" />
              ) : null}
            </li>
          );
        })}
      </ul>
    ) : null;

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

      {menu && typeof document !== 'undefined'
        ? createPortal(menu, document.body)
        : null}
    </div>
  );
}
