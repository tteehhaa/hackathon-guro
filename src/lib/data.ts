import bannedWords from "../../data/banned-words.json" with { type: "json" };
import checklist from "../../data/screen-checklist.json" with { type: "json" };
import coreClauses from "../../data/screen-core-clauses.json" with { type: "json" };
import decisive from "../../data/screen-decisive.json" with { type: "json" };
import features from "../../data/screen-features.json" with { type: "json" };
import guards from "../../data/screen-guards.json" with { type: "json" };
import rulesLite from "../../data/rules-lite.json" with { type: "json" };
import suggestions from "../../data/suggestions.json" with { type: "json" };

export const bannedWordList = bannedWords;
export const screenChecklist = checklist;
export const screenCores = coreClauses;
export const screenDecisive = decisive;
export const screenFeatures = features;
export const screenGuards = guards;
export const rulesLiteData = rulesLite;
export const suggestionCopy = suggestions;
