"use client";

import AddIcon from "@mui/icons-material/Add";
import Autocomplete, { createFilterOptions } from "@mui/material/Autocomplete";
import TextField from "@mui/material/TextField";

/** A value to create, shown as the last option when the typed text isn't in the list yet. */
type Option = string | { create: string };

/** Accent-insensitive: "lang thang" finds "Lang Thang" and "Lãng Thăng". */
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .trim();

const baseFilter = createFilterOptions<Option>({ stringify: (o) => fold(typeof o === "string" ? o : o.create) });

/**
 * Dropdown of existing values with a "Thêm mới …" option for a new one. Typing is kept as the
 * value too, so nothing is lost if the user tabs away without picking from the list.
 */
export function CreatableSelect({
  label,
  value,
  options,
  onChange,
  placeholder,
  required,
  disabled,
  autoFocus,
  maxLength,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  maxLength?: number;
}) {
  return (
    <Autocomplete<Option, false, false, true>
      freeSolo
      forcePopupIcon
      openOnFocus
      options={options}
      inputValue={value}
      onInputChange={(_, text, reason) => reason !== "reset" && onChange(text)}
      onChange={(_, option) => onChange(option === null ? "" : typeof option === "string" ? option : option.create)}
      filterOptions={(opts, state) => {
        const typed = state.inputValue.trim();
        // The full list while the field still shows a value that's already in it.
        const filtered = options.some((o) => fold(o) === fold(typed)) ? opts : baseFilter(opts, { ...state, inputValue: fold(typed) });
        return typed && !options.some((o) => fold(o) === fold(typed)) ? [...filtered, { create: typed }] : filtered;
      }}
      getOptionLabel={(o) => (typeof o === "string" ? o : o.create)}
      renderOption={(props, o) => {
        const { key, ...rest } = props;
        return typeof o === "string" ? (
          <li key={key} {...rest}>
            {o}
          </li>
        ) : (
          <li key={key} {...rest} className={`${rest.className} !gap-1.5 !font-semibold !text-indigo-600`}>
            <AddIcon fontSize="small" />
            Thêm mới “{o.create}”
          </li>
        );
      }}
      noOptionsText="Gõ để thêm mới"
      disabled={disabled}
      renderInput={(params) => (
        <TextField {...params} label={label} required={required} placeholder={placeholder} autoFocus={autoFocus} slotProps={{ ...params.slotProps, htmlInput: { ...params.slotProps.htmlInput, maxLength } }} />
      )}
    />
  );
}
