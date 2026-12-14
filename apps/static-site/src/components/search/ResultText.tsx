import { type ReactNode, createElement } from "react";

const inline = new Set(["mark", "sub", "sup", "em", "strong", "i", "b", "small", "u"]);
const ignored = new Set(["script", "style", "iframe", "object", "svg", "math", "template"]);

function renderText(parent: ParentNode, depth = 0): ReactNode {
  return Array.from(parent.childNodes, (node, key) => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent;
    if (node.nodeType !== Node.ELEMENT_NODE || depth >= 32) return null;
    const tag = (node as Element).localName;
    if (ignored.has(tag)) return null;
    if (tag === "br") return createElement("br", { key });
    const children = renderText(node as Element, depth + 1);
    if (inline.has(tag)) return createElement(tag, { key }, children);
    if (["p", "div", "li"].includes(tag)) return [children, " "];
    return children;
  });
}

// SearchWrapper only mounts hits in the browser. Parse in an inert template and
// recreate allowed elements without copying any source attributes or URLs.
export function ResultText({ text, match }: { text: string; match?: unknown }) {
  const highlighted = match && typeof match === "object" && "value" in match ? match.value : undefined;
  // InstantSearch escapes the original text before inserting its own <mark> tags.
  const value =
    typeof highlighted === "string"
      ? highlighted
          .replaceAll("&lt;", "<")
          .replaceAll("&gt;", ">")
          .replaceAll("&quot;", '"')
          .replaceAll("&#39;", "'")
          .replaceAll("&amp;", "&")
      : text;
  if (!/[<&]/.test(value)) return value;
  const template = document.createElement("template");
  template.innerHTML = value;
  return renderText(template.content);
}
