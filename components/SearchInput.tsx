"use client";
import { useState, useEffect } from "react";
import DropdownMenu from "@/components/DropdownMenu";

type Option = { id: number; name: string };

interface SearchInputProps<T extends Option> {
  query: string;
  options: T[];
  placeholder?: string;
  emptyMessage?: string;
  closeOnSelect?: boolean;
  addCurrentLabel?: string;
  onQueryChange: (value: string) => void;
  onSelect: (option: T) => void;
  handleEnter?: (value: string) => void;
  handleSelectCurrent?: (value: string) => void;
  required?: boolean;
}

export default function SearchInput<T extends Option>({
  query,
  onQueryChange,
  options,
  onSelect,
  placeholder,
  emptyMessage,
  closeOnSelect = true,
  handleEnter,
  addCurrentLabel,
  handleSelectCurrent,
  required = false,
}: SearchInputProps<T>) {
  const [show, setShow] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    setActiveIndex(-1);
  }, [query]);

  useEffect(() => {
    if (!show) setActiveIndex(-1);
  }, [show]);

  return (
    <div className="relative">
      <input
        type="text"
        value={query}
        required={required}
        onChange={(e) => {
          onQueryChange(e.target.value);
          setActiveIndex(-1);
          setShow(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setShow(true);
            setActiveIndex((index) =>
              options.length === 0
                ? -1
                : Math.min(index + 1, options.length - 1),
            );
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setShow(true);
            setActiveIndex((index) =>
              options.length === 0 ? -1 : Math.max(index - 1, 0),
            );
          } else if (e.key === "Enter") {
            e.preventDefault();

            if (activeIndex >= 0 && options[activeIndex]) {
              onSelect(options[activeIndex]);
            } else if (handleEnter) {
              handleEnter(query);
            }

            if (closeOnSelect) setShow(false);
          } else if (e.key === "Escape") {
            setShow(false);
          }
        }}
        onFocus={() => setShow(true)}
        onBlur={() => setTimeout(() => setShow(false), 150)}
        className="rounded-[10px] border border-(--dark-color) font-regular h-10 lg:h-12.5 px-3 w-full bg-transparent"
        placeholder={placeholder}
      />
      {show && (
        <DropdownMenu
          options={options}
          activeIndex={activeIndex}
          onSelect={(option) => {
            onSelect(option);
            if (closeOnSelect) setShow(false);
          }}
          emptyMessage={emptyMessage}
          current={query}
          addCurrentLabel={addCurrentLabel}
          handleSelectCurrent={handleSelectCurrent ?? onQueryChange}
        />
      )}
    </div>
  );
}
