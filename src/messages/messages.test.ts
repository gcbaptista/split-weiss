import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import { locales } from "@/i18n/config";
import { validationMessage } from "@/lib/validations/messages";

import de from "./de.json";
import en from "./en.json";
import es from "./es.json";
import fr from "./fr.json";
import it_ from "./it.json";
import nl from "./nl.json";
import pl from "./pl.json";
import pt from "./pt.json";

const messages = { en, pt, es, fr, de, it: it_, nl, pl };

function keysOf(node: object, prefix = ""): string[] {
  return Object.entries(node).flatMap(([key, value]) =>
    typeof value === "object" ? keysOf(value, `${prefix}${key}.`) : `${prefix}${key}`
  );
}

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

describe.each(locales)("messages in %s", (locale) => {
  it("has the same keys as English", () => {
    expect(keysOf(messages[locale]).sort()).toEqual(keysOf(en).sort());
  });

  it("keeps the placeholders of every error", () => {
    for (const [key, text] of Object.entries(en.errors)) {
      const translated = messages[locale].errors[key as keyof typeof en.errors];
      expect(placeholders(translated), key).toEqual(placeholders(text));
    }
  });
});

describe("validationMessage", () => {
  const t = createTranslator({ locale: "pt", messages: pt, namespace: "errors" });

  it("translates a schema's error key", () => {
    expect(validationMessage(t, "passwordTooShort")).toBe(
      "A palavra-passe tem de ter pelo menos 4 caracteres"
    );
  });

  it("replaces Zod's own English text", () => {
    const generic = "Verifica os dados introduzidos e tenta novamente";
    expect(validationMessage(t, "Too small: expected string to have >=1 characters")).toBe(generic);
    expect(validationMessage(t, undefined)).toBe(generic);
  });
});
