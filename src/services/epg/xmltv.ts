export interface XmltvChannel {
  id: string;
  displayNames: string[];
}

/** Parse an XMLTV document and extract channel ids + display names. */
export function parseXmltvChannels(xmlText: string): XmltvChannel[] {
  const doc = new DOMParser().parseFromString(xmlText, "text/xml");
  const err = doc.querySelector("parsererror");
  if (err) throw new Error("Invalid XMLTV document");
  const channels: XmltvChannel[] = [];
  doc.querySelectorAll("channel").forEach((ch) => {
    const id = ch.getAttribute("id") ?? "";
    if (!id) return;
    const names: string[] = [];
    ch.querySelectorAll("display-name").forEach((d) => {
      if (d.textContent?.trim()) names.push(d.textContent.trim());
    });
    channels.push({ id, displayNames: names });
  });
  return channels;
}
