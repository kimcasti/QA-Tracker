declare const chrome:any;

const MAX_IMAGE_LENGTH=16_000_000;
async function validateImage(value:unknown):Promise<string>{
 if(typeof value!=='string'||value.length>MAX_IMAGE_LENGTH||!/^data:image\/(png|jpeg);base64,[a-zA-Z0-9+/]+={0,2}$/.test(value))throw new Error('La captura no contiene una imagen válida o es demasiado grande. Vuelve a intentarlo.');
 const image=new Image();image.src=value;
 try{await image.decode();}catch{throw new Error('No se pudo abrir la imagen capturada. Vuelve a intentarlo.');}
 if(!image.naturalWidth||!image.naturalHeight)throw new Error('La captura está vacía. Vuelve a intentarlo.');
 return value;
}

async function captureSelectedSurface():Promise<string>{
 if(!navigator.mediaDevices?.getDisplayMedia)throw new Error('La selección de captura no está disponible. Pulsa el icono de la extensión en la pestaña que quieres capturar y vuelve a intentarlo.');
 if(!navigator.userActivation?.isActive||!document.hasFocus())throw new Error('Pulsa de nuevo el botón de captura con el panel enfocado para seleccionar una pestaña o ventana.');
 let stream:MediaStream|undefined;
 let video:HTMLVideoElement|undefined;
 try{
  // Browser-owned, explicit consent on every fallback. No microphone or recording.
  const options={video:{displaySurface:'browser'},audio:false,monitorTypeSurfaces:'exclude',selfBrowserSurface:'exclude',surfaceSwitching:'exclude',systemAudio:'exclude'};
  stream=await navigator.mediaDevices.getDisplayMedia(options);
  if(!stream.getVideoTracks().some(track=>track.readyState==='live'))throw new Error('La selección no contiene vídeo. Vuelve a capturar.');
  video=document.createElement('video');video.muted=true;video.playsInline=true;
  await new Promise<void>((resolve,reject)=>{
   const timer=setTimeout(()=>finish(new Error('La captura no produjo una imagen. Vuelve a intentarlo.')),8000);
   const finish=(error?:Error)=>{clearTimeout(timer);video!.onloadeddata=null;video!.onerror=null;error?reject(error):resolve();};
   video!.onloadeddata=()=>finish();
   video!.onerror=()=>finish(new Error('No se pudo leer la captura seleccionada.'));
   video!.srcObject=stream!;
   void video!.play().catch(()=>finish(new Error('No se pudo iniciar la captura seleccionada.')));
  });
  if(!video.videoWidth||!video.videoHeight)throw new Error('La captura está vacía. Vuelve a intentarlo.');
  const canvas=document.createElement('canvas');canvas.width=video.videoWidth;canvas.height=video.videoHeight;
  const context=canvas.getContext('2d');if(!context)throw new Error('No se pudo preparar la captura.');
  context.drawImage(video,0,0);
  return canvas.toDataURL('image/jpeg',0.8);
 }catch(error){
  const name=error instanceof DOMException?error.name:'';
  if(name==='NotAllowedError'||name==='AbortError')throw new Error('Captura cancelada o permiso de selección rechazado. No se añadió ninguna imagen.');
  if(name==='InvalidStateError')throw new Error('Pulsa de nuevo el botón de captura con el panel enfocado.');
  if(name==='NotReadableError')throw new Error('El navegador no pudo leer la pestaña o ventana seleccionada. Vuelve a capturar.');
  throw error;
 }finally{
  // Stop every track even on decode/canvas/play failures; only one frame survives.
  stream?.getTracks().forEach(track=>track.stop());
  if(video){video.pause();video.srcObject=null;video.remove();}
 }
}

/** Call directly from a panel click; never prefetch or retry without a new click. */
export async function captureScreenshot():Promise<string>{
 let image:unknown;
 try{
  const window=await chrome.windows.getCurrent();
  if(!Number.isInteger(window.id)||window.id<0)throw new Error('No se encontró la ventana del panel.');
  image=await chrome.tabs.captureVisibleTab(window.id,{format:'jpeg',quality:80});
 }catch{
  // A panel click is NOT an activeTab grant. Use the native selector, not broader permissions.
  image=await captureSelectedSurface();
 }
 return validateImage(image);
}
