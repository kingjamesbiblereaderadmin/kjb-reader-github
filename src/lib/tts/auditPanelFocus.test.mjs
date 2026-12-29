import test from 'node:test';
import assert from 'node:assert/strict';
import {focusAuditPanel} from './auditPanelFocus.js';
function mock(rect){
 const calls=[];
 const target={setAttribute:(...args)=>calls.push(args),focus:args=>calls.push(['focus',args]),getBoundingClientRect:()=>rect,ownerDocument:{defaultView:{innerHeight:800}},scrollIntoView:args=>calls.push(['scroll',args])};
 return {calls,panel:{querySelector:()=>target}};
}
test('focus a visible verse without moving the viewport',()=>{
 const {panel,calls}=mock({top:100,bottom:250});
 focusAuditPanel(panel,'header');
 assert.deepEqual(calls,[['tabindex','-1'],['focus',{preventScroll:true}]]);
});
test('an offscreen destination is scrolled only to the nearest visible edge',()=>{
 const {panel,calls}=mock({top:900,bottom:1000});
 focusAuditPanel(panel,'play');
 assert.deepEqual(calls.at(-1),['scroll',{block:'nearest',inline:'nearest',behavior:'instant'}]);
});


test('desktop navigation scrolls only the review pane, even if the target is within the window',()=>{
 const {panel,calls}=mock({top:650,bottom:740});
 const target=panel.querySelector();
 const pane={scrollHeight:1200,clientHeight:450,clientTop:0,getBoundingClientRect:()=>({top:100,bottom:550}),scrollBy:args=>calls.push(['pane',args])};
 target.closest=()=>pane;
 target.ownerDocument.defaultView.getComputedStyle=()=>({overflowY:'auto'});
 focusAuditPanel(panel,'header');
 assert.deepEqual(calls.at(-1),['pane',{top:190,behavior:'instant'}]);
 assert.ok(!calls.some(c=>c[0]==='scroll'));
});
