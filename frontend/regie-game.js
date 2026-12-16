// A family projection and a show-list summary are valid API documents, but
// neither contains the private preparation data required by the director.
const object=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
export function completeRegieGame(game){
 return object(game)&&typeof game.id==='string'&&!!game.id&&typeof game.ownerId==='string'&&!!game.ownerId&&object(game.plan)&&Array.isArray(game.plan.blocks)&&Array.isArray(game.plan.patterns)&&Array.isArray(game.plan.prizes)&&game.plan.blocks.every(block=>object(block)&&typeof block.id==='string'&&typeof block.type==='string')&&object(game.settings)&&object(game.state)&&Array.isArray(game.state.drawn)&&Array.isArray(game.books)&&Array.isArray(game.results);
}
export function requireCompleteRegieGame(game){
 if(!completeRegieGame(game))throw Object.assign(Error('De volledige regiegegevens van deze show ontbreken. Ververs de pagina of meld je opnieuw aan.'),{code:'regie_projection_incomplete'});
 return game;
}
