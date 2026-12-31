import { ToneColors } from "@/components/shared/lib/tone-colors";
import { CodeBlock } from "@/components/shared/CodeBlock";
import type { CodeExampleProps } from "./types/code-example-props";

/** A piece of code that breaks a rule, or that follows it. */
export function CodeExample({ label, tone, code }: CodeExampleProps) {
  return (
    <CodeBlock heading={<span className={ToneColors.TEXT[tone]}>{label}</span>} text={code}>
      {code}
    </CodeBlock>
  );
}
