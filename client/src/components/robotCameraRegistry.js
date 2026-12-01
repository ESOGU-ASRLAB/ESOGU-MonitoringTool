export const FEED_W = 160;
export const FEED_H = 108;
export const feedCanvases = new Map();

export function registerFeedCanvas(key, canvas, onFirstFrame) {
  if (!canvas) {
    feedCanvases.delete(key);
    return undefined;
  }
  const entry = { canvas, onFirstFrame };
  feedCanvases.set(key, entry);
  return () => {
    if (feedCanvases.get(key) === entry) feedCanvases.delete(key);
  };
}
