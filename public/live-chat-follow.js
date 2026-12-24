/**
 * Vlampie · alleen de scrollpositie van het bestaande logboek.
 * Geen netwerk, opslag of tweede transport. Gebruik dezelfde AbortController.
 */
export function installChatFollow(chat) {
  const {messages: list, input, form} = chat.refs;
  const doc = list.ownerDocument || globalThis.document;
  const view = doc?.defaultView || globalThis;
  const {signal} = chat.listenerController;
  const options = {signal, passive: true};
  let following = true;
  let anchor = null;
  let lastTop = 0;
  let frame = null;
  const extent = () => Math.max(0, list.scrollHeight - list.clientHeight);
  // Safari kan bij doorscrollen negatieve of te grote posities melden.
  const currentTop = () => Math.max(0, Math.min(list.scrollTop, extent()));

  function reset() {
    following = true;
    anchor = null;
    lastTop = 0;
  }

  // Een kleinere lijst door het toetsenbord vergroot de onderafstand,
  // maar verandert op zichzelf de wens om live te blijven volgen niet.
  function readScroll() {
    if (signal.aborted || !list.clientHeight) return;
    const top = currentTop();
    if (Math.abs(top - lastTop) < 0.5) return;
    lastTop = top;
    following = extent() - top <= 2;
    anchor = following ? null : chat.readingAnchor();
    if (following) chat.clearUnread();
  }

  function place() {
    if (signal.aborted || !list.clientHeight) return;
    if (following || extent() <= 2) {
      if (!following) chat.clearUnread();
      following = true;
      anchor = null;
      list.scrollTop = list.scrollHeight;
    } else if (anchor) {
      // De huidige chat houdt maximaal 300 berichten bij.
      if (chat.nodes.has(anchor.id)) chat.restoreAnchor(anchor);
      else list.scrollTop = 0;
      anchor = chat.readingAnchor();
    }
    lastTop = currentTop();
  }

  function refresh() {
    if (signal.aborted || frame !== null) return;
    const update = () => {
      frame = null;
      if (signal.aborted) return;
      readScroll(); // een handmatige scroll vlak voor dit beeld gaat voor
      place();
    };
    if (typeof view.requestAnimationFrame !== 'function') { update(); return; }
    frame = view.requestAnimationFrame(update);
  }

  list.addEventListener('scroll', readScroll, options);
  for (const event of ['focus', 'blur', 'input']) input.addEventListener(event, refresh, options);
  view.addEventListener?.('resize', refresh, options);
  view.visualViewport?.addEventListener('resize', refresh, options);
  view.visualViewport?.addEventListener('scroll', refresh, options);
  doc?.fonts?.addEventListener?.('loadingdone', refresh, options);
  const observer = view.ResizeObserver ? new view.ResizeObserver(refresh) : null;
  observer?.observe(list);
  observer?.observe(form);
  signal.addEventListener('abort', () => {
    observer?.disconnect();
    if (frame !== null) view.cancelAnimationFrame?.(frame);
    frame = null;
    anchor = null;
  }, {once: true});

  return {
    reset,
    beforeRender: readScroll,
    afterRender: place,
    get following() { return following; },
    latest() {
      if (signal.aborted) return;
      reset();
      chat.clearUnread();
      place();
      refresh(); // ook na het inklappen van het tekstveld en tonen van de melding
    }
  };
}
