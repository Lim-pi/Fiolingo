export const CONLANG_TAGS = [
  { id: "artlang", label: "Artlang", hint: "Made for beauty or personal expression" },
  { id: "engelang", label: "Engelang", hint: "Engineered for a goal or experiment" },
  { id: "auxlang", label: "Auxlang", hint: "Meant for international communication" },
  { id: "loglang", label: "Loglang", hint: "Built on formal logic" },
  { id: "a-priori", label: "A priori", hint: "Vocabulary made from scratch" },
  { id: "a-posteriori", label: "A posteriori", hint: "Based on existing languages" },
  { id: "naturalistic", label: "Naturalistic", hint: "Aims to look like a natural language" },
  { id: "worldbuilding", label: "Worldbuilding", hint: "Made for a fictional setting" },
  { id: "relex", label: "Relex", hint: "An existing language with new words" },
  { id: "experimental", label: "Experimental", hint: "Tests an unusual idea" },
] as const;

export const tagLabel = (id: string) => CONLANG_TAGS.find((t) => t.id === id)?.label ?? id;

export const RELATIONS = [
  { id: "parent", label: "Is the parent of this language", short: "Parent language" },
  { id: "child", label: "Is a descendant of this language", short: "Descendant" },
  { id: "sibling", label: "Is a sister language", short: "Sister language" },
  { id: "variant", label: "Is a variant or dialect", short: "Variant" },
] as const;
