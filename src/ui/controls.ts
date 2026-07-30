/**
 * The reusable controls from `_docs/design-system.md`.
 *
 * Built once here so later tasks compose them instead of inventing a new variant each session.
 * Everything is a real HTML control rather than a styled div, which is what makes it focusable,
 * labellable and keyboard-reachable without any work.
 */

export type ButtonVariant = "primary" | "secondary" | "danger";

export function button(
  label: string,
  variant: ButtonVariant,
  onClick: () => void,
): HTMLButtonElement {
  const element = document.createElement("button");
  element.type = "button";
  element.className = `button button--${variant}`;
  element.textContent = label;
  element.addEventListener("click", onClick);
  return element;
}

export interface Readout {
  readonly root: HTMLElement;
  set(value: string): void;
}

export function readout(label: string): Readout {
  const root = document.createElement("div");
  root.className = "readout";

  const caption = document.createElement("span");
  caption.className = "readout__label";
  caption.textContent = label;

  const value = document.createElement("span");
  value.className = "readout__value tabular";
  value.textContent = "—";

  root.append(caption, value);

  return {
    root,
    set(next: string): void {
      value.textContent = next;
    },
  };
}

export interface SliderConfig {
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly value: number;
  /** Rendered to the right of the label, so the current value is always visible. */
  format(value: number): string;
  onInput(value: number): void;
  /** One line under the control saying what it does. Not optional: this is a teaching tool. */
  readonly description?: string;
}

export function slider(config: SliderConfig): HTMLElement {
  const root = document.createElement("div");
  root.className = "field";

  const input = document.createElement("input");
  input.type = "range";
  input.className = "field__range";
  input.min = String(config.min);
  input.max = String(config.max);
  input.step = String(config.step);
  input.value = String(config.value);
  input.id = `field-${config.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

  const label = document.createElement("label");
  label.className = "field__label";
  label.htmlFor = input.id;
  label.textContent = config.label;

  const value = document.createElement("span");
  value.className = "field__value tabular";
  value.textContent = config.format(config.value);

  const header = document.createElement("div");
  header.className = "field__header";
  header.append(label, value);

  input.addEventListener("input", () => {
    const next = Number(input.value);
    value.textContent = config.format(next);
    config.onInput(next);
  });

  root.append(header, input);

  if (config.description) {
    const description = document.createElement("p");
    description.className = "field__description";
    description.textContent = config.description;
    root.append(description);
  }

  return root;
}

export interface SelectConfig<T extends string> {
  readonly label: string;
  readonly value: T;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  onChange(value: T): void;
  readonly description?: string;
}

/** A native `<select>`: keyboard- and screen-reader-correct without any work on our part. */
export function select<T extends string>(config: SelectConfig<T>): HTMLElement {
  const root = document.createElement("div");
  root.className = "field";

  const element = document.createElement("select");
  element.className = "field__select";
  element.id = `field-${config.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

  for (const option of config.options) {
    const item = document.createElement("option");
    item.value = option.value;
    item.textContent = option.label;
    item.selected = option.value === config.value;
    element.append(item);
  }

  const label = document.createElement("label");
  label.className = "field__label";
  label.htmlFor = element.id;
  label.textContent = config.label;

  element.addEventListener("change", () => {
    config.onChange(element.value as T);
  });

  root.append(label, element);

  if (config.description) {
    const description = document.createElement("p");
    description.className = "field__description";
    description.textContent = config.description;
    root.append(description);
  }

  return root;
}

export interface NumberFieldConfig {
  readonly label: string;
  readonly value: number;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly description?: string;
  /** Sits beside the input on the same row — a button that acts on it, usually. */
  readonly trailing?: HTMLElement;
  onCommit(value: number): void;
}

export interface NumberField {
  readonly root: HTMLElement;
  set(value: number): void;
}

/**
 * A number input that commits on change rather than on every keystroke, so typing "1337" does
 * not restart the run three times on the way there.
 */
export function numberField(config: NumberFieldConfig): NumberField {
  const root = document.createElement("div");
  root.className = "field";

  const input = document.createElement("input");
  input.type = "number";
  input.className = "field__number tabular";
  input.value = String(config.value);
  input.id = `field-${config.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  if (config.min !== undefined) input.min = String(config.min);
  if (config.max !== undefined) input.max = String(config.max);
  if (config.step !== undefined) input.step = String(config.step);

  const label = document.createElement("label");
  label.className = "field__label";
  label.htmlFor = input.id;
  label.textContent = config.label;

  input.addEventListener("change", () => {
    const next = Number(input.value);
    if (Number.isFinite(next)) {
      config.onCommit(next);
    } else {
      input.value = String(config.value);
    }
  });

  root.append(label);

  if (config.trailing) {
    const row = document.createElement("div");
    row.className = "field__row";
    row.append(input, config.trailing);
    root.append(row);
  } else {
    root.append(input);
  }

  if (config.description) {
    const description = document.createElement("p");
    description.className = "field__description";
    description.textContent = config.description;
    root.append(description);
  }

  return {
    root,
    set(value: number): void {
      input.value = String(value);
    },
  };
}

export function checkbox(
  label: string,
  checked: boolean,
  onChange: (checked: boolean) => void,
): HTMLElement {
  const root = document.createElement("label");
  root.className = "checkbox";

  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = checked;
  input.addEventListener("change", () => onChange(input.checked));

  const text = document.createElement("span");
  text.textContent = label;

  root.append(input, text);
  return root;
}

export function panel(title: string): { root: HTMLElement; body: HTMLElement } {
  const root = document.createElement("section");
  root.className = "panel";

  const heading = document.createElement("h2");
  heading.className = "panel__title";
  heading.textContent = title;

  const body = document.createElement("div");
  body.className = "panel__body";

  root.append(heading, body);
  return { root, body };
}
