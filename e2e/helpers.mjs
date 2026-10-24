export async function addShape(page,name){
 const tile=page.locator('.sidebar .tile').filter({has:page.locator('span').filter({hasText:new RegExp('^'+name+'$')})});
 if(await tile.count()){await tile.click();return;}
 for(const family of await page.locator('.shape-family').all()){await family.click();if(await tile.count()){await tile.click();return;}}
 throw new Error('Shape is missing from library: '+name);
}
