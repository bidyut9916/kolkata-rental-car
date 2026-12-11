"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { CarFront, ChevronDown, MapPin, type LucideIcon } from "lucide-react";

type BookingOption = { id: string; name: string };

type Props = {
  id: string;
  name: string;
  labelId: string;
  options: BookingOption[];
  value: string;
  placeholder: string;
  invalid: boolean;
  describedBy?: string;
  icon: LucideIcon;
  placement?: "top" | "bottom";
  onChange: (value: string) => void;
};

export function BookingSelect({ id, name, labelId, options, value, placeholder, invalid, describedBy, icon: OptionIcon, placement = "bottom", onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() => Math.max(0, options.findIndex((option) => option.id === value)));
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);
  const selected = options.find((option) => option.id === value);
  const listboxId = `${id}-listbox`;

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    listboxRef.current?.focus();
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  function openListbox() {
    setActiveIndex(Math.max(0, options.findIndex((option) => option.id === value)));
    setOpen(true);
  }

  function choose(option: BookingOption) {
    onChange(option.id);
    setOpen(false);
    buttonRef.current?.focus();
  }

  function handleListboxKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, options.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(options.length - 1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const option = options[activeIndex];
      if (option) choose(option);
    } else if (event.key === "Escape" || event.key === "Tab") {
      setOpen(false);
      buttonRef.current?.focus();
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <input type="hidden" name={name} value={value} />
      <button
        ref={buttonRef}
        id={id}
        type="button"
        disabled={options.length === 0}
        role="combobox"
        aria-labelledby={labelId}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        onClick={() => open ? setOpen(false) : openListbox()}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            openListbox();
          }
        }}
        className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-btn-text bg-bg/75 px-3 text-left text-base transition-colors hover:bg-bg focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span className={`truncate ${selected ? "text-text" : "text-text-muted"}`}>{selected?.name ?? placeholder}</span>
        <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-text-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && <div
        ref={listboxRef}
        id={listboxId}
        role="listbox"
        tabIndex={-1}
        aria-labelledby={labelId}
        aria-activedescendant={options[activeIndex] ? `${id}-option-${activeIndex}` : undefined}
        onKeyDown={handleListboxKeyDown}
        className={`absolute left-0 right-0 z-50 max-h-60 overflow-y-auto rounded-2xl border border-border bg-bg p-1.5 shadow-xl focus:outline-none ${placement === "top" ? "bottom-[calc(100%+0.5rem)]" : "top-[calc(100%+0.5rem)]"}`}
      >
        {options.map((option, index) => <div
          key={option.id}
          id={`${id}-option-${index}`}
          role="option"
          aria-selected={option.id === value}
          onPointerDown={(event) => event.preventDefault()}
          onMouseEnter={() => setActiveIndex(index)}
          onClick={() => choose(option)}
          className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3 text-sm transition-colors ${index === activeIndex ? "bg-bg-alt text-text" : "text-text-muted hover:bg-bg-alt hover:text-text"} ${option.id === value ? "font-semibold" : "font-medium"}`}
        >
          <OptionIcon size={16} aria-hidden="true" className="shrink-0 text-accent" />
          <span className="min-w-0 flex-1">{option.name}</span>
          {option.id === value && <span className="sr-only">Selected</span>}
        </div>)}
      </div>}
    </div>
  );
}

export const PickupLocationIcon = MapPin;
export const CarOptionIcon = CarFront;
