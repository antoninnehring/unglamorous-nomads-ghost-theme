// One way to count an event: Umami (self-hosted, no cookie; the script sits in Ghost's code injection).
// Silent when Umami isn't there (local preview, blockers).
export default function track(name, data) {
  if (window.umami && window.umami.track) window.umami.track(name, data);
}
