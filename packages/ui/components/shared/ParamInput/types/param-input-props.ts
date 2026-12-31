/** Props of ParamInput. */
export interface ParamInputProps {
  /** The parameter of the address the field writes. */
  name: string;
  placeholder: string;
  className?: string;
  /** Parameters taken out of the address when the text changes. */
  reset?: string[];
}
