import { Looks } from "@/components/shared/lib/looks";
import { Card } from "@/components/shared/Card";
import { CardBody } from "@/components/shared/CardBody";
import { CardHeader } from "@/components/shared/CardHeader";
import { RichText } from "@/components/shared/RichText";

/** A text of the rule in a card of its own; nothing when the rule does not have it. */
export function RuleText({ title, text }: { title: string; text: string | undefined }) {
  return text ? (
    <Card>
      <CardHeader title={title} />
      <CardBody className={Looks.PROSE}>
        <RichText text={text} />
      </CardBody>
    </Card>
  ) : null;
}
