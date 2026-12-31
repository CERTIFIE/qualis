import { Looks } from "@/components/shared/lib/looks";
import { Segmented } from "@/components/shared/Segmented";
import type { ChoicesProps } from "./types/choices-props";

/** A switch between some values, each with a word or an icon. */
export function Choices<T extends string>({ label, options, current, onChoose }: ChoicesProps<T>) {
  return (
    <Segmented label={label}>
      {options.map(({ value, name, icon: Icon }) => (
        <button
          key={value}
          type="button"
          className={`${Looks.SEGMENT} min-h-8 phone:min-h-11`}
          aria-pressed={value === current}
          onClick={() => onChoose(value)}
          {...(Icon && { "aria-label": name, title: name })}
        >
          {Icon ? <Icon className="size-4" aria-hidden /> : name}
        </button>
      ))}
    </Segmented>
  );
}
