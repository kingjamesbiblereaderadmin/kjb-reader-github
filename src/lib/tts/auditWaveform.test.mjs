import test from 'node:test';
import assert from 'node:assert/strict';
import {waveformPeaks,timelineTime,timingWindow,draggedBoundary,wordAtTime} from './auditWaveform.js';
test('waveform takes real min/max amplitude from every audio channel',()=>{
 const arrays=[Float32Array.from([0,-.5,.25,0]),Float32Array.from([.75,0,-1,.5])];
 assert.deepEqual(waveformPeaks({length:4,numberOfChannels:2,getChannelData:i=>arrays[i]},2),[[-.5,.75],[-1,.5]]);
});
test('zoom, pan and waveform clicks map to original audio time',()=>{
 assert.deepEqual(timingWindow(10,2,8),{span:5,start:5});
 assert.equal(timelineTime(.4,5,5),7);
 assert.equal(timelineTime(-.1,5,5),5);
 assert.equal(timelineTime(1.1,5,5),10);
});
test('dragging does not move other word boundaries or create invalid onset order',()=>{
 const rows=[{start:'0.2',end:'0.4'},{start:'0.5',end:'0.8'},{start:'1.0',end:'1.2'}];
 assert.equal(draggedBoundary(rows,1,'start',.1,2),'0.201');
 assert.equal(draggedBoundary(rows,1,'start',1.5,2),'0.799');
 assert.equal(draggedBoundary(rows,1,'end',.1,2),'0.501');
 assert.equal(draggedBoundary(rows,1,'end',3,2),'2.000');
 assert.equal(draggedBoundary(rows,1,'start',.6,2),'0.600');
 assert.equal(wordAtTime(rows,.7),1);
 assert.equal(wordAtTime(rows,.9),-1);
});
