// A map entity's picture -> its pixels.
export function mapUrl(hass, entity) {
  const s = hass.states[entity], pic = s?.attributes.entity_picture;
  if (!pic) return null;
  const url = `${pic}${pic.includes("?") ? "&" : "?"}state=${encodeURIComponent(s.state)}`;
  return hass.hassUrl ? hass.hassUrl(url) : url;
}
export async function loadPixels(url) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error("The map picture did not load")); img.src = url; });
  const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext("2d", { willReadFrequently: true, colorSpace: "srgb" });
  g.drawImage(img, 0, 0);
  return g.getImageData(0, 0, c.width, c.height);
}
