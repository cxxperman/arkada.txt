/*
 * A call to one of Steam's services, as its own code makes it.
 *   SE.steamService(method, request, fill)  a promise of the answer as a plain object.
 *     method: the service's function ('GetFriendsGameplayInfo'); request: its message's class
 *     name in Steam ('CPlayer_GetFriendsGameplayInfo_Request'); fill(body) sets its fields.
 *     Rejects when Steam doesn't have them or doesn't answer.
 */
((SE) => {
  const { run } = SE;
  const EOK = 1;
  const exportsOf = (id, req) => Object.values(run(() => req(id)) || {});

  // The service and its request, then Steam's message wrapper, each found once
  const partsOf = (method, request) =>
    SE.findModule(`service:${method}`, (src, id, req) => {
      if (!src.includes(`"${request}"`)) return null;
      const ex = exportsOf(id, req);
      const service = ex.find((v) => typeof v?.[method] === 'function');
      const Request = ex.find((v) => typeof v === 'function' && run(() => v.prototype.getClassName?.()) === request);
      return service && Request ? { service, Request } : null;
    });
  // (known by its shape, never by calling Init: Steam's live WebUI connection has an Init too,
  // and calling that one resets it, after which Steam's own calls fail until the UI reloads)
  const messageClass = () =>
    SE.findModule('service:message', (src, id, req) =>
      src.includes('InitHeaderFromPacket')
        ? exportsOf(id, req).find((v) =>
          typeof v?.Init === 'function' && typeof v.InitFromPacket === 'function' && typeof v.prototype?.Body === 'function') || null
        : null);

  SE.steamService = async (method, request, fill) => {
    const parts = partsOf(method, request);
    const Message = parts && messageClass();
    const app = SE.global('g_FriendsUIApp', (a) => a.FriendStore);
    const cm = run(() => app.CMInterface) || run(() => app.m_CMInterface);
    if (!Message || !cm) throw new Error(`Steam’s ${method} not found`);
    const message = Message.Init(parts.Request);
    fill(message.Body());
    const answer = await parts.service[method](cm.GetServiceTransport(), message);
    if (answer.GetEResult() !== EOK) throw new Error(`Steam’s ${method}: result ${answer.GetEResult()}`);
    return answer.Body().toObject();
  };
})(window.__se);
