/*
 * A game's friends as Steam keeps them (its Player service): who owns it, who played it.
 *   SE.friendPlays(appid)  a promise of Steam's lists of players with a persona:
 *                          { owns, in_game, played_recently }, and minutes: player → how long
 *                          they played it in the last two weeks. Rejects when Steam doesn't answer
 * Used by a game's hover card (game-card.js) and the overlay's cards (client/overlay/).
 */
((SE) => {
  const { run } = SE;
  const STEAMID64_BASE = 76561197960265728n;

  SE.friendPlays = async (appid) => {
    const body = await SE.steamService('GetFriendsGameplayInfo', 'CPlayer_GetFriendsGameplayInfo_Request', (ask) => ask.set_appid(appid));
    const store = run(() => SE.global('g_FriendsUIApp', (a) => a.FriendStore).FriendStore);
    const minutes = new Map();
    const players = (list) =>
      (list || []).flatMap(({ steamid, minutes_played: played }) => {
        const player = run(() => store.GetPlayer(Number(BigInt(steamid) - STEAMID64_BASE)));
        if (!player?.persona) return [];
        if (played) minutes.set(player, played);
        return [player];
      });
    return { owns: players(body.owns), in_game: players(body.in_game), played_recently: players(body.played_recently), minutes };
  };
})(window.__se);
