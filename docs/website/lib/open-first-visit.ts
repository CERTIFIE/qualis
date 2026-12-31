import { ChosenLanguage } from "../../lib/chosen-language.ts";
import { FirstVisit } from "./first-visit.ts";

// On the English introduction, before it shows: opens the one in the reader's language.
const target = FirstVisit.target(ChosenLanguage.read(), navigator.languages);

if (target) {
  location.replace(`${target}${location.search}${location.hash}`);
}
