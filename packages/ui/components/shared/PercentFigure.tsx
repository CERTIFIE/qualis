import { useI18n } from "#i18n";

/** A percentage as the large number of a tile, with a smaller sign. */
export function PercentFigure({ value }: { value: number }) {
  const { number, sign } = useI18n().format.percentParts(value);

  return (
    <>
      {number}
      <small>{sign}</small>
    </>
  );
}
