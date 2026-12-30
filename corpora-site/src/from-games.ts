/** A clean arrival from AMP's free games, which are made for children
 * (amp/docs/public-arcade.md). A link marked `#from-games` opens a page here
 * with no analytics, no visitor identifier and no attribution, and the pages
 * after it in the same tab too. The privacy notice says so ("Free games
 * without an account"); keep the two in step.
 *
 * The mark is one word, the same for everyone. A fragment is not sent to a
 * server, and session storage ends with the tab.
 *
 * Every production page runs this inline, before the deferred measurement
 * scripts, so it can't fail to load while they do. Each of them asks
 * `fromGames()`. A browser that refuses session storage can't say whether the
 * tab came from a game, so the answer there is yes. */
export const fromGamesScript = `window.fromGames=(()=>{
const key="corpora.from-games",marked=location.hash==="#from-games";
try{if(marked)sessionStorage.setItem(key,"1")}catch{}
return()=>{try{return marked||sessionStorage.getItem(key)==="1"}catch{return true}}
})();`;
