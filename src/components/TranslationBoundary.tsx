import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { translateLiteral } from '../i18n';

type TranslationState = { source: string; rendered: string };
const originalText = new WeakMap<Text, TranslationState>();
const originalAttributes = new WeakMap<Element, Map<string, TranslationState>>();
const attributes = ['placeholder', 'title', 'aria-label'] as const;

/**
 * Translates legacy static labels through Laravel's JSON catalog while pages
 * are progressively moved to explicit t() calls. Form values are untouched,
 * so switching language never clears seller input or selected workspace data.
 */
export function TranslationBoundary({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const { i18n } = useTranslation();

  useEffect(() => {
    const container = root.current;
    if (!container) return;
    const skipped = (node: Node) => node.parentElement?.closest('[translate="no"], [data-i18n-skip], script, style, code') !== null;
    const translateText = (node: Text) => {
      if (skipped(node)) return;
      const current = node.data;
      const previous = originalText.get(node);
      // Observer callbacks run asynchronously. Our own DOM writes must not
      // become the source text when switching to another language later.
      const source = previous?.rendered === current ? previous.source : current;
      const trimmed = source.trim();
      if (!trimmed) return;
      const translated = translateLiteral(trimmed, i18n.language);
      const next = translated === trimmed ? source : source.replace(trimmed, translated);
      originalText.set(node, { source, rendered: next });
      if (next !== current) node.data = next;
    };
    const translateElement = (element: Element) => {
      if (element.closest('[translate="no"], [data-i18n-skip]')) return;
      let originals = originalAttributes.get(element);
      if (!originals) { originals = new Map(); originalAttributes.set(element, originals); }
      for (const attribute of attributes) {
        const current = element.getAttribute(attribute);
        if (!current) continue;
        const previous = originals.get(attribute);
        const source = previous?.rendered === current ? previous.source : current;
        const translated = translateLiteral(source, i18n.language);
        originals.set(attribute, { source, rendered: translated });
        if (translated !== current) element.setAttribute(attribute, translated);
      }
    };
    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) return translateText(node as Text);
      if (!(node instanceof Element)) return;
      translateElement(node);
      for (const child of node.childNodes) walk(child);
    };
    const render = () => walk(container);
    render();
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === 'characterData') translateText(mutation.target as Text);
        else if (mutation.type === 'attributes') translateElement(mutation.target as Element);
        else for (const node of mutation.addedNodes) walk(node);
      }
    });
    observer.observe(container, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...attributes] });
    const loaded = () => render();
    window.addEventListener('growmax:translations-loaded', loaded);
    return () => { observer.disconnect(); window.removeEventListener('growmax:translations-loaded', loaded); };
  }, [i18n.language]);

  return <div ref={root} className="translation-root">{children}</div>;
}
