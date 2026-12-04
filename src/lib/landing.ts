// the note whose card the editor is landing on, so its grid item skips the fade-in
let landingId: string | null = null;

export function markLanding(id: string) {
  landingId = id;
  window.setTimeout(() => {
    if (landingId === id) landingId = null;
  }, 1000);
}

export function isLanding(id: string) {
  return landingId === id;
}
