"use client";
import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import styles from "./select-field.module.css";
import { useCallback, useState } from "react";

export function SelectField({
  id,
  name,
  label,
  options,
  value,
  defaultValue,
  onChange,
  placeholder = "Selecione",
  required,
  disabled,
}: {
  id?: string;
  name?: string;
  label: string;
  options: { value: string; label: string; disabled?: boolean }[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
}) {
  const [portalContainer, setPortalContainer] = useState<
    HTMLElement | undefined
  >(undefined);
  const triggerRef = useCallback((node: HTMLButtonElement | null) => {
    setPortalContainer(
      node?.closest<HTMLElement>("[popover], dialog") || undefined,
    );
  }, []);
  return (
    <Select.Root
      name={name}
      value={value}
      defaultValue={defaultValue}
      onValueChange={onChange}
      required={required}
      disabled={disabled}
    >
      <Select.Trigger
        id={id}
        ref={triggerRef}
        className={styles.trigger}
        aria-label={label}
      >
        <Select.Value placeholder={placeholder} />
        <Select.Icon className={styles.icon}>
          <ChevronDown size={18} />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal container={portalContainer}>
        <Select.Content
          className={styles.content}
          position="popper"
          sideOffset={6}
          collisionPadding={12}
        >
          <Select.ScrollUpButton className={styles.scroll}>
            <ChevronUp size={16} />
          </Select.ScrollUpButton>
          <Select.Viewport className={styles.viewport}>
            {options.map((option) => (
              <Select.Item
                className={styles.item}
                key={option.value}
                value={option.value}
                disabled={option.disabled}
              >
                <Select.ItemText>{option.label}</Select.ItemText>
                <Select.ItemIndicator className={styles.indicator}>
                  <Check size={17} />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
          <Select.ScrollDownButton className={styles.scroll}>
            <ChevronDown size={16} />
          </Select.ScrollDownButton>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
