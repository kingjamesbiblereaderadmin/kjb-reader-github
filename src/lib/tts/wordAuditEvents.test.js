import test from "node:test";
import assert from "node:assert/strict";
import {replayReviewEvents} from "./wordAuditEvents.js";
import {verseMark} from "./wordAudit.js";
const verse={ref:"GEN:1:1",book:"Genesis",chapter:1,verse:1};

test('published RP reopens conflicting occurrence but preserves unrelated and later approvals',()=>{
 const old='2026-12-30T00:00:00Z',rp='2027-01-01T00:00:00Z',later='2027-01-02T00:00:00Z';
 const events=[{id:'a',word:'bow',action:'occurrence',verse:{...verse,occurrence:1},result:'fix',ipa:'baʊ',reviewedAt:old},{id:'b',word:'bow',action:'occurrence',verse:{...verse,occurrence:2},result:'fix',ipa:'baʊ',reviewedAt:old},{id:'rp',word:'bow',action:'rpPublished',verse:{...verse,occurrence:1},ipa:'bəʊ',reviewedAt:rp}];
 assert.equal(verseMark(replayReviewEvents(events).marks.bow,verse.ref,1).result,'unmarked');
 assert.equal(verseMark(replayReviewEvents(events).marks.bow,verse.ref,2).ipa,'baʊ');
 assert.equal(verseMark(replayReviewEvents([...events,{id:'c',word:'bow',action:'occurrence',verse:{...verse,occurrence:1},result:'fix',ipa:'bəʊ',reviewedAt:later}]).marks.bow,verse.ref,1).ipa,'bəʊ');
});
