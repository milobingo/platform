import test from 'node:test';
import assert from 'node:assert/strict';
import {acceptV5PanelView} from '../frontend/vlampie-v5-panel-view.js';
const gameId=crypto.randomUUID(),view=(revision,chatCursor)=>({gameId,revision,...(chatCursor===undefined?{}:{chatCursor})});
test('late reads cannot revert acknowledged archive, shots or community revisions',()=>{const previous={document:view(3),sequence:5};assert.equal(acceptV5PanelView(previous,view(2),gameId,6),false);assert.equal(acceptV5PanelView(previous,view(3),gameId,4),false);assert(acceptV5PanelView(previous,view(3),gameId,6));assert(acceptV5PanelView(previous,view(4),gameId,2));});
test('chat-only moderation is monotonic even without a game write',()=>{const previous={document:view(2,8),sequence:6};assert.equal(acceptV5PanelView(previous,view(2,7),gameId,7),false);assert.equal(acceptV5PanelView(previous,view(3,7),gameId,7),false);assert(acceptV5PanelView(previous,view(2,9),gameId,7));});
test('foreign, missing and malformed documents never populate a panel',()=>{for(const next of [null,{revision:1},view(-1),view(1.2),{...view(1),gameId:crypto.randomUUID()}])assert.equal(acceptV5PanelView(null,next,gameId),false);assert(acceptV5PanelView(null,view(0),gameId));});
