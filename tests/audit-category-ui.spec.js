import {test,expect} from '@playwright/test';
import {build} from 'esbuild';
import {resolve} from 'node:path';

test('category bulk exclusions apply across pages and explain blocking filters',async({page})=>{
  const bundle=await build({
    stdin:{contents:`
      import React,{useState} from 'react';
      import {createRoot} from 'react-dom/client';
      import AuditCategoryExclusions from './src/components/dev/AuditCategoryExclusions.jsx';
      import AuditFilterExplanation from './src/components/dev/AuditFilterExplanation.jsx';
      import {createAuditCategoryMatcher} from './src/lib/tts/auditCategoryFilters.js';
      const words=Array.from({length:101},(_,i)=>({word:'name'+String(i).padStart(3,'0'),count:1,refs:[{ref:'A'+i}]}));
      const match=createAuditCategoryMatcher({names:words.map(w=>w.word)});
      const matchCategory=(row,category,exclude=[],list=new Set(),v)=>match(row,category,exclude,list,{},v);
      function Fixture(){
        const [exceptions,setExceptions]=useState({});
        const [categories,setCategories]=useState(['names']);
        const [cleared,setCleared]=useState(false);
        return <><AuditCategoryExclusions value={categories} onChange={setCategories} words={words} matchCategory={matchCategory} exceptions={exceptions} onExceptionsChange={setExceptions}/>
        {!cleared&&<AuditFilterExplanation diagnosis={{initial:5,reductions:[{label:'Exclude: Bible name inventory',before:5,after:0}]}} onClear={()=>setCleared(true)}/>}</>;
      }
      createRoot(document.getElementById('root')).render(<Fixture/>);
    `,sourcefile:'category-fixture.jsx',loader:'jsx',resolveDir:process.cwd()},
    alias:{'@':resolve('src')},bundle:true,write:false,format:'iife',platform:'browser',
    define:{'process.env.NODE_ENV':'"production"'},
  });
  await page.setContent('<div id="root"></div>');
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  await page.getByText('Exclude categories (1)',{exact:true}).click();
  await page.getByRole('searchbox',{name:'Search category words'}).fill('name001');
  await expect(page.getByText('101 words · 0 exceptions')).toBeVisible();
  await page.getByRole('button',{name:'Uncheck all',exact:true}).click();
  await expect(page.getByText('101 words · 101 exceptions')).toBeVisible();
  await expect(page.getByRole('checkbox',{name:'Exclude name001 from this category'})).not.toBeChecked();
  await page.getByRole('searchbox',{name:'Search category words'}).fill('');
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await expect(page.getByRole('checkbox',{name:'Exclude name050 from this category'})).not.toBeChecked();
  await page.getByRole('button',{name:'Check all',exact:true}).click();
  await expect(page.getByText('101 words · 0 exceptions')).toBeVisible();
  await expect(page.getByRole('checkbox',{name:'Exclude name050 from this category'})).toBeChecked();
  await expect(page.getByText('Exclude: Bible name inventory')).toBeVisible();
  await expect(page.getByText('5 matching recordings before the filters.')).toBeVisible();
  await page.getByRole('button',{name:'Show all matching recordings'}).click();
  await expect(page.getByText('Why no results?')).toHaveCount(0);
});
