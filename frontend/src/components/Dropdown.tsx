"use client";

import { useState, useRef, useEffect } from "react";

export interface DropdownOption {
  value: string;
  label: string;
  icon?: any;
  iconColor?: string;
}

interface DropdownProps {
  options: DropdownOption[];
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  className?: string;
  buttonClassName?: string;
  globalIcon?: any;
}

export default function Dropdown({
  options,
  value,
  onChange,
  placeholder = "اختر...",
  className = "",
  buttonClassName = "bg-gray-50 hover:bg-gray-100",
  globalIcon: GlobalIcon,
}: DropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedValue, setSelectedValue] = useState(value);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (value !== undefined) {
      setSelectedValue(value);
    }
  }, [value]);

  const handleSelect = (optionValue: string) => {
    setSelectedValue(optionValue);
    setIsOpen(false);
    if (onChange) onChange(optionValue);
  };

  const selectedOption = options.find((opt) => opt.value === selectedValue);
  const selectedLabel = selectedOption?.label || placeholder;
  const SelectedIcon = selectedOption?.icon;

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full h-full flex items-center justify-between px-4 py-3 text-sm text-foreground outline-none cursor-pointer transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary ${buttonClassName}`}
      >
        <div className="flex items-center gap-2 truncate">
          {GlobalIcon && <GlobalIcon className="w-5 h-5 text-primary shrink-0" />}
          {SelectedIcon && !GlobalIcon && <SelectedIcon className={`w-4 h-4 shrink-0 ${selectedOption?.iconColor || 'text-primary'}`} />}
          <span className="font-bold">{selectedLabel}</span>
        </div>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`ml-2 text-text-muted transition-transform duration-300 shrink-0 ${isOpen ? "rotate-180" : ""}`}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute top-full right-0 mt-2 w-full min-w-[150px] bg-white border border-border rounded-[var(--radius)] shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
          <ul className="max-h-60 overflow-y-auto hide-scrollbar p-1.5 space-y-1">
            {options.map((option) => {
              const OptIcon = option.icon;
              return (
                <li key={option.value}>
                  <button
                    type="button"
                    onClick={() => handleSelect(option.value)}
                    className={`w-full flex items-center gap-2 px-4 py-2.5 text-sm font-bold rounded-lg transition-colors hover:bg-gray-50 ${
                      selectedValue === option.value ? "bg-primary/5 text-primary" : "text-foreground"
                    }`}
                  >
                    {OptIcon && <OptIcon className={`w-4 h-4 shrink-0 ${option.iconColor || ''}`} />}
                    {option.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
