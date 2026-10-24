import { zipSync, strToU8 } from 'fflate';
import { batchExportNames, workspaceText } from './batch';
import { buildSvg, svgToPng, download, type ExportFormat } from './exportImage';

export async function exportBatchZip(format:ExportFormat|'both',ratio:number,onProgress:(done:number,total:number,name:string)=>void,signal:AbortSignal){
  const rows=batchExportNames(),workspace=workspaceText(),files:Record<string,Uint8Array>={};
  let bytes=0;
  const check=()=>{if(signal.aborted)throw new Error('Export cancelled.');};
  const add=(name:string,data:Uint8Array)=>{bytes+=data.length;if(bytes>150_000_000)throw new Error('Export exceeds 150 MB. Use PNG only or split the CSV into smaller batches.');files[name]=data;};
  for(let i=0;i<rows.length;i++){
    const {project,name}=rows[i];onProgress(i,rows.length,name);check();
    for(const lang of ['ar','en'] as const){
      check();const svg=await buildSvg(project.scene,lang);check();
      if(format==='svg'||format==='both')add(`${name}_${lang}.svg`,strToU8(svg));
      if(format==='png'||format==='both'){const png=await svgToPng(svg,project.scene.canvas.w,project.scene.canvas.h,ratio);check();add(`${name}_${lang}.png`,new Uint8Array(await png.arrayBuffer()));}
    }
    onProgress(i+1,rows.length,name);
    // Let progress, cancellation and the editor remain responsive between images.
    await new Promise<void>(resolve=>setTimeout(resolve,0));
  }
  add('batch.figure.json',strToU8(workspace));
  add('manifest.json',strToU8(JSON.stringify(rows.map((r,i)=>({image:i+1,sourceRow:r.sourceRow,id:r.name,reviewed:r.reviewed,width:r.project.scene.canvas.w,height:r.project.scene.canvas.h})),null,2)));
  check();download(new Blob([zipSync(files,{level:6}) as BlobPart],{type:'application/zip'}),'figures-batch.zip');
}
