import {createGlobe,setImagery,selectFeature,setVisibleFeatures,resetGlobe,zoomIn,zoomOut,flyToIndia,flyToAssam,flyToNortheast,setBoundaries,setStateLabels} from "./globe.js";

const $=id=>document.getElementById(id);
let features=[];
let activeFeature=null;
let regionMode="all";
let slideIndex=0;
let slideTimer=null;
let lastFocusedElement=null;
let soundEffectsEnabled=true;
let galleryRequestId=0;
let currentGalleryFeature=null;
let currentGalleryImages=[];
let photoObserver=null;

const slides=[
 ["GEOGRAPHICAL INTELLIGENCE · 01","Explore India's diverse mountain ecosystems.","From Himalayan ranges to the highlands of Northeast India."],
 ["GEOGRAPHICAL INTELLIGENCE · 02","Discover extraordinary forest biodiversity.","Explore tropical rainforests, subtropical forests and riverine habitats."],
 ["GEOGRAPHICAL INTELLIGENCE · 03","Understand rivers, wetlands and floodplains.","Follow the Brahmaputra basin and the wetlands that sustain life."],
 ["GEOGRAPHICAL INTELLIGENCE · 04","Read the Earth through satellite imagery.","Remote sensing reveals patterns of land and environmental change."]
];

const placeholderImage="./assets/images/forest-mosaic.svg";
const licenseNames={
 "CC BY 2.0":"Creative Commons Attribution 2.0",
 "CC BY 3.0":"Creative Commons Attribution 3.0",
 "CC BY 4.0":"Creative Commons Attribution 4.0",
 "CC BY-SA 3.0":"Creative Commons Attribution-ShareAlike 3.0",
 "CC BY-SA 4.0":"Creative Commons Attribution-ShareAlike 4.0",
 "Free Art License":"Free Art License"
};
function setStatus(text){$("mapStatus").textContent=text}
function reducedMotion(){return window.matchMedia("(prefers-reduced-motion: reduce)").matches}
function regionFeatures(){
 if(regionMode==="assam")return features.filter(x=>x.state==="Assam");
 if(regionMode==="northeast")return features.filter(x=>x.region==="Northeast India");
 if(regionMode==="india")return features.filter(x=>x.region==="India"||x.type==="Country");
 return [...features];
}
function filteredFeatures(){
 const state=$("stateFilter").value;
 const type=$("typeFilter").value;
 return regionFeatures().filter(x=>(state==="all"||x.state===state)&&(type==="all"||x.type===type));
}
function closePanel(){
 $("placePanel").classList.remove("open");
 $("placePanel").setAttribute("aria-hidden","true");
 document.querySelectorAll(".location-item").forEach(b=>b.classList.remove("active"));
}
function updatePanel(feature){
 activeFeature=feature;
 $("panelType").textContent=feature.type+" · "+feature.state;
 const panelImage=$("panelImage");
 const firstPhoto=featurePhotos(feature)[0];
 panelImage.classList.toggle("no-photo",!firstPhoto);
 if(firstPhoto){panelImage.src=firstPhoto.thumb||firstPhoto.url;panelImage.alt=firstPhoto.description||feature.name}
 else{panelImage.removeAttribute("src");panelImage.alt="Photographs are being searched for "+feature.name}
 panelImage.onerror=()=>{panelImage.onerror=null;panelImage.removeAttribute("src");panelImage.classList.add("no-photo")};
 $("panelImageLabel").textContent=firstPhoto?"OPEN PHOTO GALLERY ↗":"FIND PHOTOGRAPHS ↗";
 if(!firstPhoto)ensureFeaturePhotos(feature).then(photos=>{
  if(activeFeature!==feature)return;
  if(photos[0]){panelImage.classList.remove("no-photo");panelImage.src=photos[0].thumb||photos[0].url;panelImage.alt=photos[0].description||feature.name;$("panelImageLabel").textContent="OPEN PHOTO GALLERY ↗"}
 });
 $("panelName").textContent=feature.name;
 $("panelSummary").textContent=feature.summary;
 $("panelFacts").replaceChildren();
 const facts=[["REGION",feature.region||"India"],["DISTRICT / AREA",feature.district||"Not supplied"],["LATITUDE",feature.lat.toFixed(3)+"° N"],["LONGITUDE",feature.lon.toFixed(3)+"° E"]];
 facts.forEach(([label,value])=>{
  const box=document.createElement("div");box.className="panel-fact";
  const small=document.createElement("small");small.textContent=label;
  const strong=document.createElement("strong");strong.textContent=value;
  box.append(small,strong);$("panelFacts").append(box);
 });
 $("panelSource").href=feature.officialUrl||"https://www.india.gov.in/";
 $("placePanel").classList.add("open");
 $("placePanel").setAttribute("aria-hidden","false");
 document.querySelectorAll(".location-item").forEach(b=>b.classList.toggle("active",b.dataset.id===feature.id));
}
function filterStateOptions(){
 const select=$("stateFilter");
 const known=new Set([...select.options].map(option=>option.value));
 [...new Set(features.filter(x=>x.type==="State").map(x=>x.state))].sort((a,b)=>a.localeCompare(b)).forEach(state=>{
  if(!known.has(state)){const option=document.createElement("option");option.value=state;option.textContent=state;select.append(option)}
 });
 const available=new Set(regionFeatures().map(x=>x.state));
 [...select.options].forEach(option=>{
  option.hidden=option.value!=="all"&&!available.has(option.value);
 });
 if(select.value!=="all"&&!available.has(select.value))select.value="all";
}
function makeLocationButton(feature){
 const button=document.createElement("button");
 button.className="location-item";button.type="button";button.dataset.id=feature.id;
 const dot=document.createElement("span");dot.className="location-dot";
 const content=document.createElement("span");
 const name=document.createElement("strong");name.textContent=feature.name;
 const meta=document.createElement("small");meta.textContent=feature.type+" · "+feature.state;
 content.append(name,meta);button.append(dot,content);
 button.addEventListener("click",()=>selectFeature(feature.id,updatePanel));
 return button;
}
function renderLocationList(){
 const shown=filteredFeatures().filter(item=>item.type!=="State"||$("typeFilter").value==="State");
 $("featureCount").textContent=String(shown.length).padStart(2,"0");
 $("locationList").replaceChildren();
 shown.forEach(feature=>$("locationList").append(makeLocationButton(feature)));
}
function featurePhotos(feature){
 if(Array.isArray(feature.images)&&feature.images.length)return feature.images;
 if(feature.image)return [{url:feature.image,thumb:feature.image,source:feature.imageSource||"",author:feature.imageAuthor||"Wikimedia Commons contributor",license:feature.imageLicense||"See source page",licenseUrl:feature.imageLicenseUrl||feature.imageSource||"",description:feature.imageCaption||feature.summary,scope:"exact-location"}];
 return [];
}
function featureImage(feature){
 return featurePhotos(feature)[0]?.url||"";
}
function commonsPhotoFromPage(page,scope,feature){
 const info=page.imageinfo?.[0];if(!info)return null;
 const meta=info.extmetadata||{};
 const title=page.title||"";
 if(!/\.(jpe?g|png|webp)$/i.test(title))return null;
 if(/logo|flag|map|icon|coat of arms|seal/i.test(title))return null;
 return {
  url:info.thumburl||info.url,
  thumb:info.thumburl||info.url,
  source:info.descriptionurl||"https://commons.wikimedia.org/",
  author:cleanCommonsText(meta.Artist?.value||meta.Credit?.value||""),
  license:cleanCommonsText(meta.LicenseShortName?.value||"Licence shown on Commons source page"),
  licenseUrl:meta.LicenseUrl?.value||info.descriptionurl||"",
  description:cleanCommonsText(meta.ImageDescription?.value||title||feature.name),
  scope
 };
}
async function ensureFeaturePhotos(feature){
 const existing=featurePhotos(feature);
 if(existing.length>=2)return existing;
 if(feature._photosPromise)return feature._photosPromise;
 feature._photosPromise=(async()=>{
  const photos=[...existing];
  const seen=new Set(photos.map(p=>p.url));
  const searches=Array.isArray(feature.photoSearchTerms)&&feature.photoSearchTerms.length
   ? feature.photoSearchTerms.map((q,index)=>({q,scope:index<2?"location-search":"regional-context"}))
   : [
      {q:feature.name+" "+feature.state,scope:"exact-or-location"},
      {q:feature.name,scope:"location-search"},
      {q:(feature.district||feature.state)+" "+feature.state+" forest wildlife wetland birds",scope:"regional-context"}
     ];
  for(const search of searches){
   if(photos.length>=2)break;
   const endpoint="https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch="+encodeURIComponent(search.q)+"&gsrnamespace=6&gsrlimit=20&prop=imageinfo&iiprop=url%7Cextmetadata&iiurlwidth=1200&format=json&origin=*";
   try{
    const response=await fetch(endpoint,{headers:{"Accept":"application/json"}});
    if(!response.ok)continue;
    const payload=await response.json();
    const pages=Object.values(payload.query?.pages||{});
    for(const page of pages){
     const photo=commonsPhotoFromPage(page,search.scope,feature);
     if(!photo||seen.has(photo.url))continue;
     seen.add(photo.url);photos.push(photo);
     if(photos.length>=6)break;
    }
   }catch(error){console.warn("Photo search failed for",feature.name,error)}
  }
  feature.images=photos;
  if(photos[0]&&!feature.image){
   feature.image=photos[0].url;feature.imageAuthor=photos[0].author;feature.imageLicense=photos[0].license;
   feature.imageLicenseUrl=photos[0].licenseUrl;feature.imageSource=photos[0].source;feature.imageCaption=photos[0].description;
  }
  return photos;
 })().finally(()=>{delete feature._photosPromise});
 return feature._photosPromise;
}
function paintPhotoPair(pair,feature,photos){
 const buttons=[...pair.querySelectorAll(".feature-photo-choice")];
 buttons.forEach((button,index)=>{
  const photo=photos[index];
  button.replaceChildren();
  if(!photo){button.hidden=true;return}
  button.hidden=false;
  const image=document.createElement("img");image.loading="lazy";image.decoding="async";image.src=photo.thumb||photo.url;image.alt=photo.description||feature.name;
  image.onerror=()=>{button.classList.add("photo-unavailable");image.remove()};
  const cue=document.createElement("span");cue.className="image-cue";
  cue.textContent=photo.scope==="regional-context"?"REGIONAL CONTEXT ↗":photo.scope==="exact-location"?"PLACE PHOTO "+(index+1)+" ↗":"COMMONS MATCH ↗";
  button.append(image,cue);
  button.setAttribute("aria-label","Open photograph "+(index+1)+" for "+feature.name);
  button.onclick=()=>openImageViewer(feature,index);
 });
 const status=pair.querySelector(".photo-pair-status");
 status.textContent=photos.length>=2?photos.length+" photos":photos.length===1?"1 photo · searching for another":"No verified photo found yet";
 pair.classList.toggle("has-photos",photos.length>0);
 pair.classList.toggle("single-photo",photos.length===1);
}
function observePhotoPair(pair,feature){
 const loadPhotos=()=>ensureFeaturePhotos(feature).then(photos=>paintPhotoPair(pair,feature,photos)).catch(()=>{pair.querySelector(".photo-pair-status").textContent="Photos unavailable right now"});
 if(!photoObserver){loadPhotos();return}
 pair._loadPhotos=loadPhotos;pair._feature=feature;photoObserver.observe(pair);
}
function setupPhotoObserver(){
 if(!("IntersectionObserver" in window))return;
 photoObserver=new IntersectionObserver(entries=>{
  entries.forEach(entry=>{
   if(!entry.isIntersecting)return;
   photoObserver.unobserve(entry.target);
   entry.target._loadPhotos?.();
  });
 },{rootMargin:"260px 0px",threshold:.05});
}
function makeFeatureCard(feature){
 const article=document.createElement("article");article.className="feature-card";
 const photoPair=document.createElement("div");photoPair.className="feature-photo-pair";
 const imageButtonA=document.createElement("button");imageButtonA.type="button";imageButtonA.className="feature-photo-choice";
 const imageButtonB=document.createElement("button");imageButtonB.type="button";imageButtonB.className="feature-photo-choice";imageButtonB.hidden=true;
 const status=document.createElement("span");status.className="photo-pair-status";status.textContent="Finding photographs…";
 photoPair.append(imageButtonA,imageButtonB,status);
 paintPhotoPair(photoPair,feature,featurePhotos(feature));
 observePhotoPair(photoPair,feature);
 const body=document.createElement("button");body.type="button";body.className="feature-body";
 const top=document.createElement("div");top.className="feature-card-top";
 const tag=document.createElement("span");tag.className="feature-tag";tag.textContent=feature.type;
 const arrow=document.createElement("span");arrow.className="feature-arrow";arrow.textContent="↗";
 top.append(tag,arrow);
 const title=document.createElement("h3");title.textContent=feature.name;
 const summary=document.createElement("p");summary.textContent=feature.summary;
 const meta=document.createElement("div");meta.className="feature-meta";
 const district=document.createElement("span");district.textContent=feature.district||feature.state;
 const locate=document.createElement("span");locate.textContent="LOCATE ON GLOBE";
 meta.append(district,locate);body.append(top,title,summary,meta);
 body.addEventListener("click",()=>selectPlace(feature));
 article.append(photoPair,body);
 return article;
}
function selectPlace(feature){
 $("stateFilter").value="all";$("typeFilter").value="all";
 renderLocationList();selectFeature(feature.id,updatePanel);
 $("explorer").scrollIntoView({behavior:reducedMotion()?"auto":"smooth"});
}
function renderCards(){
 const assam=features.filter(x=>x.state==="Assam"&&x.type!=="State");
 const northeast=features.filter(x=>x.region==="Northeast India"&&x.state!=="Assam"&&x.type!=="State");
 const india=features.filter(x=>x.region==="India"&&x.type!=="Country");
 $("assamGrid").replaceChildren(...assam.map(makeFeatureCard));
 $("northeastGrid").replaceChildren(...northeast.map(makeFeatureCard));
 $("indiaGrid").replaceChildren(...india.map(makeFeatureCard));
}
function renderStates(){
 const states=features.filter(x=>x.type==="State"&&x.region==="Northeast India");
 const grid=$("stateGrid");grid.replaceChildren();
 states.forEach((state,index)=>{
  const button=document.createElement("button");button.className="state-chip";button.type="button";
  const b=document.createElement("b");b.textContent=state.abbreviation||String(index+1).padStart(2,"0");
  const span=document.createElement("span");span.textContent=state.name;
  button.append(b,span);
  button.addEventListener("click",()=>{
   setRegionMode("northeast");
   $("stateFilter").value=state.name;$("typeFilter").value="all";
   renderLocationList();setVisibleFeatures(filteredFeatures().map(x=>x.id));selectFeature(state.id,updatePanel);
   grid.querySelectorAll("button").forEach(el=>el.classList.toggle("active",el===button));
   $("explorer").scrollIntoView({behavior:reducedMotion()?"auto":"smooth"});
  });
  grid.append(button);
 });
}
function updateRegionButtonState(){
 document.querySelectorAll("[data-region-mode]").forEach(button=>{
  const selected=button.dataset.regionMode===regionMode;
  button.classList.toggle("active",selected);
  button.setAttribute("aria-pressed",String(selected));
 });
}
function setRegionMode(mode){
 if(!["assam","northeast","india","all"].includes(mode))return;
 regionMode=mode;
 $("stateFilter").value="all";$("typeFilter").value="all";
 filterStateOptions();renderLocationList();closePanel();
 setVisibleFeatures(regionFeatures().map(x=>x.id));
 updateRegionButtonState();
 if(mode==="assam")flyToAssam();
 if(mode==="northeast")flyToNortheast();
 if(mode==="india")flyToIndia();
 if(mode==="all")flyToIndia();
}
function searchLocations(query){
 const value=query.trim().toLocaleLowerCase();
 if(!value)return [];
 return regionFeatures().filter(item=>(item.name+" "+item.state+" "+item.type+" "+(item.district||"")+" "+(item.summary||"")).toLocaleLowerCase().includes(value)).slice(0,10);
}
function renderSearch(){
 const box=$("searchResults"),matches=searchLocations($("locationSearch").value);
 box.replaceChildren();
 if(!matches.length){box.classList.remove("open");return}
 matches.forEach(feature=>{
  const button=document.createElement("button");button.type="button";
  button.append(document.createTextNode(feature.name));
  const small=document.createElement("small");small.textContent=feature.type+" · "+feature.state;button.append(small);
  button.addEventListener("click",()=>{
   $("locationSearch").value=feature.name;box.classList.remove("open");
   $("stateFilter").value="all";$("typeFilter").value="all";
   renderLocationList();selectFeature(feature.id,updatePanel);
  });
  box.append(button);
 });
 box.classList.add("open");
}
function cleanCommonsText(value){
 const node=document.createElement("div");node.innerHTML=value||"";return (node.textContent||node.innerText||"").trim();
}
function setGalleryPhoto(photo,index){
 if(!photo)return;
 const image=$("imageViewerImage");image.src=photo.url;image.alt=photo.description||currentGalleryFeature.name;
 image.onerror=()=>{image.onerror=null;image.alt="Photograph failed to load"};
 const scopeNote=photo.scope==="regional-context"
  ? "Regional context only; this photograph is not confirmed inside the protected-area boundary."
  : photo.scope==="exact-location"?"Location-specific image record.":"Commons search match; the exact capture location has not been independently confirmed.";
 $("imageViewerCredit").textContent="Photo: "+(photo.author||"Author not provided")+" · "+(photo.license||"Check source page for licence")+". "+(photo.description||"")+" "+scopeNote;
 $("imageViewerSource").href=photo.source||"https://commons.wikimedia.org/";
 $("imageViewerSource").style.display=photo.source?"inline-flex":"none";
 $("imageViewerLicense").href=photo.licenseUrl||photo.source||"https://commons.wikimedia.org/";
 $("imageViewerLicense").textContent=(photo.license||"Licence details")+" ↗";
 $("imageViewerLicense").style.display=photo.licenseUrl?"inline-flex":"none";
 $("galleryThumbnails").querySelectorAll("button").forEach((button,i)=>button.classList.toggle("active",i===index));
}
function renderGalleryThumbnails(){
 const tray=$("galleryThumbnails");tray.replaceChildren();
 currentGalleryImages.forEach((photo,index)=>{
  const button=document.createElement("button");button.type="button";button.className=index===0?"active":"";
  button.setAttribute("aria-label","View photograph "+(index+1));
  const img=document.createElement("img");img.loading="lazy";img.src=photo.thumb||photo.url;img.alt=photo.description||"Location photograph";
  img.onerror=()=>{button.remove()};
  button.append(img);button.addEventListener("click",()=>setGalleryPhoto(photo,index));tray.append(button);
 });
}
async function fetchCommonsGallery(feature,requestId){
 try{
  const photos=await ensureFeaturePhotos(feature);
  if(requestId!==galleryRequestId)return;
  const byUrl=new Set(currentGalleryImages.map(p=>p.url));
  photos.forEach(photo=>{if(!byUrl.has(photo.url)){byUrl.add(photo.url);currentGalleryImages.push(photo)}});
  if(currentGalleryImages.length){
   setGalleryPhoto(currentGalleryImages[Math.min(currentGalleryImages.length-1,0)],0);
   renderGalleryThumbnails();
  }
  const count=currentGalleryImages.length;
  $("galleryStatus").textContent=count>=2
   ? count+" photographs available. Select a thumbnail to view each image."
   : count===1
    ? "One photograph found. No second verified Commons image was available for this place yet."
    : "No verified photograph was found. Try another location or check the official source page.";
 }catch(error){
  if(requestId!==galleryRequestId)return;
  $("galleryStatus").textContent="Photo search is unavailable. Check your connection and try again.";
 }
}
function openImageViewer(feature,index=0){
 lastFocusedElement=document.activeElement;currentGalleryFeature=feature;currentGalleryImages=featurePhotos(feature).slice();galleryRequestId++;
 const requestId=galleryRequestId;
 $("imageViewerRegion").textContent=(feature.type+" · "+feature.state).toUpperCase();
 $("imageViewerTitle").textContent=feature.name;
 $("imageViewerDescription").textContent=feature.summary;
 $("galleryThumbnails").replaceChildren();
 $("galleryStatus").textContent=currentGalleryImages.length>=2?"Loading photo gallery…":"Searching Commons for at least two location photographs…";
 if(currentGalleryImages.length){
  setGalleryPhoto(currentGalleryImages[Math.min(index,currentGalleryImages.length-1)],Math.min(index,currentGalleryImages.length-1));
  renderGalleryThumbnails();
 }else{
  $("imageViewerImage").removeAttribute("src");
  $("imageViewerImage").alt="Searching for location photographs";
  $("imageViewerCredit").textContent="Images are being searched from Wikimedia Commons. Any broader regional image will be marked as context only.";
  $("imageViewerSource").style.display="none";$("imageViewerLicense").style.display="none";
 }
 $("imageViewer").classList.add("open");$("imageViewer").setAttribute("aria-hidden","false");
 document.body.style.overflow="hidden";$("closeImageViewer").focus();
 fetchCommonsGallery(feature,requestId);
}
function closeImageViewer(){
 $("imageViewer").classList.remove("open");$("imageViewer").setAttribute("aria-hidden","true");
 document.body.style.overflow="";
 if(lastFocusedElement)lastFocusedElement.focus();
}
function setSlide(index){
 slideIndex=index;const slide=slides[index];
 $("slideKicker").textContent=slide[0];$("slideTitle").textContent=slide[1];$("slideBody").textContent=slide[2];
 $("slideDots").querySelectorAll("button").forEach((button,i)=>button.classList.toggle("active",i===index));
}
function startCarousel(){
 if(slideTimer)clearInterval(slideTimer);
 if(!reducedMotion())slideTimer=setInterval(()=>setSlide((slideIndex+1)%slides.length),3500);
}
function setupTranslator(){
 const select=$("languageSelect");
 const cookie=document.cookie.split("; ").find(item=>item.startsWith("googtrans="));
 const saved=cookie?cookie.split("=")[1].split("/").filter(Boolean).pop():"en";
 if(select&&["en","hi","as"].includes(saved))select.value=saved;
 select?.addEventListener("change",()=>{
  const language=select.value;
  if(language==="en"){
   document.cookie="googtrans=;path=/;max-age=0;SameSite=Lax";
   document.cookie="googtrans=;path=/;domain="+location.hostname+";max-age=0;SameSite=Lax";
   location.reload();return;
  }
  document.cookie="googtrans=/en/"+language+";path=/;max-age=31536000;SameSite=Lax";
  document.cookie="googtrans=/en/"+language+";path=/;domain="+location.hostname+";max-age=31536000;SameSite=Lax";
  const combo=document.querySelector(".goog-te-combo");
  if(combo){combo.value=language;combo.dispatchEvent(new Event("change"));}
  else location.reload();
 });
}
function hideSiteLoader(){
 const loader=$("siteLoader");
 if(loader){loader.classList.add("loaded");setTimeout(()=>loader.remove(),850);}
}
function setupNavigation(){
 const menu=$("mobileNav"),button=$("menuButton");
 const close=()=>{menu.classList.remove("open");menu.setAttribute("aria-hidden","true");button.setAttribute("aria-expanded","false")};
 button.addEventListener("click",()=>{menu.classList.add("open");menu.setAttribute("aria-hidden","false");button.setAttribute("aria-expanded","true")});
 $("closeMenu").addEventListener("click",close);menu.querySelectorAll("a").forEach(link=>link.addEventListener("click",close));
 $("headerSearchBtn").addEventListener("click",()=>{$("explorer").scrollIntoView({behavior:reducedMotion()?"auto":"smooth"});setTimeout(()=>$("locationSearch").focus(),350)});
}
function setupSound(){
 const ambient=$("ambientBirds"),ambientButton=$("ambientToggle"),effectsButton=$("effectsToggle");
 ambient.volume=.14;
 try{soundEffectsEnabled=localStorage.getItem("bg-sound-effects")!=="off"}catch(error){soundEffectsEnabled=true}
 effectsButton.setAttribute("aria-pressed",String(soundEffectsEnabled));
 effectsButton.addEventListener("click",()=>{
  soundEffectsEnabled=!soundEffectsEnabled;try{localStorage.setItem("bg-sound-effects",soundEffectsEnabled?"on":"off")}catch(error){}
  effectsButton.setAttribute("aria-pressed",String(soundEffectsEnabled));
  effectsButton.title=soundEffectsEnabled?"Interface sound effects on":"Interface sound effects off";
 });
 ambientButton.addEventListener("click",async()=>{
  if(ambient.paused){
   try{await ambient.play();ambientButton.setAttribute("aria-pressed","true");ambientButton.setAttribute("aria-label","Pause morning birds ambience");ambientButton.title="Pause morning birds ambience"}
   catch(error){setStatus("AMBIENCE COULD NOT PLAY · CHECK AUDIO SUPPORT")}
  }else{
   ambient.pause();ambientButton.setAttribute("aria-pressed","false");ambientButton.setAttribute("aria-label","Start morning birds ambience");ambientButton.title="Start morning birds ambience";
  }
 });
 document.addEventListener("click",event=>{
  if(!soundEffectsEnabled||!event.target.closest("button,a"))return;
  if(!window.AudioContext&&!window.webkitAudioContext)return;
  try{
   const AudioContextClass=window.AudioContext||window.webkitAudioContext;
   const context=setupSound.audioContext||(setupSound.audioContext=new AudioContextClass());
   if(context.state==="suspended")context.resume();
   const oscillator=context.createOscillator(),gain=context.createGain();
   oscillator.type="sine";oscillator.frequency.setValueAtTime(740,context.currentTime);
   oscillator.frequency.exponentialRampToValueAtTime(510,context.currentTime+.045);
   gain.gain.setValueAtTime(.018,context.currentTime);gain.gain.exponentialRampToValueAtTime(.0001,context.currentTime+.055);
   oscillator.connect(gain);gain.connect(context.destination);oscillator.start();oscillator.stop(context.currentTime+.06);
  }catch(error){/* Audio is optional; never block a control. */}
 },true);
}
function setupControls(){
 document.querySelectorAll("[data-region-mode]").forEach(button=>button.addEventListener("click",()=>setRegionMode(button.dataset.regionMode)));
 $("stateFilter").addEventListener("change",()=>{renderLocationList();closePanel();setVisibleFeatures(filteredFeatures().map(x=>x.id))});
 $("typeFilter").addEventListener("change",()=>{renderLocationList();closePanel();setVisibleFeatures(filteredFeatures().map(x=>x.id))});
 $("locationSearch").addEventListener("input",renderSearch);
 $("locationSearch").addEventListener("keydown",event=>{
  if(event.key==="Enter"){const first=$("searchResults").querySelector("button");if(first)first.click()}
  if(event.key==="Escape")$("searchResults").classList.remove("open");
 });
 $("clearSearch").addEventListener("click",()=>{$("locationSearch").value="";$("searchResults").classList.remove("open");$("locationSearch").focus()});
 document.addEventListener("click",event=>{if(!event.target.closest(".search-wrap"))$("searchResults").classList.remove("open")});
 $("closePanel").addEventListener("click",closePanel);
 $("panelImageButton").addEventListener("click",()=>{if(activeFeature)openImageViewer(activeFeature)});
 $("resetView").addEventListener("click",()=>{resetGlobe();closePanel()});
 $("zoomIn").addEventListener("click",zoomIn);$("zoomOut").addEventListener("click",zoomOut);$("goIndia").addEventListener("click",flyToIndia);
 $("mapFullscreen").addEventListener("click",toggleFullscreen);
 $("boundaryToggle").addEventListener("click",async()=>{
  const enabled=$("boundaryToggle").getAttribute("aria-pressed")!=="true";
  $("boundaryToggle").setAttribute("aria-pressed",String(enabled));$("boundaryToggle").textContent="Boundaries: "+(enabled?"ON":"OFF");
  try{await setBoundaries(enabled);setStatus(enabled?"ADMINISTRATIVE BOUNDARIES ON":"BOUNDARIES HIDDEN")}
  catch(error){$("boundaryToggle").setAttribute("aria-pressed","false");$("boundaryToggle").textContent="Boundaries: OFF";setStatus("BOUNDARY DATA UNAVAILABLE")}
 });
 $("labelsToggle").addEventListener("click",()=>{
  const enabled=$("labelsToggle").getAttribute("aria-pressed")!=="true";
  $("labelsToggle").setAttribute("aria-pressed",String(enabled));$("labelsToggle").textContent="State names: "+(enabled?"ON":"OFF");setStateLabels(enabled);
 });
 $("headerFullscreenBtn").addEventListener("click",()=>{$("explorer").scrollIntoView({behavior:reducedMotion()?"auto":"smooth"});setTimeout(toggleFullscreen,350)});
 document.querySelectorAll("[data-imagery]").forEach(button=>button.addEventListener("click",async()=>{
  document.querySelectorAll("[data-imagery]").forEach(x=>x.classList.remove("active"));button.classList.add("active");button.disabled=true;
  try{$("mapAttribution").textContent=await setImagery(button.dataset.imagery);setStatus("GLOBE READY · "+button.dataset.imagery.toUpperCase())}
  catch(error){setStatus("IMAGERY ERROR");$("mapAttribution").textContent=error.message}
  finally{button.disabled=false}
 }));
 $("slideDots").querySelectorAll("button").forEach((button,index)=>button.addEventListener("click",()=>{setSlide(index);startCarousel()}));
 $("closeImageViewer").addEventListener("click",closeImageViewer);
 $("imageViewer").querySelector("[data-close-image]").addEventListener("click",closeImageViewer);
 document.addEventListener("keydown",event=>{if(event.key==="Escape"&&$("imageViewer").classList.contains("open"))closeImageViewer()});
}
async function toggleFullscreen(){
 const element=$("explorerShell");
 try{if(!document.fullscreenElement)await element.requestFullscreen();else await document.exitFullscreen()}
 catch(error){setStatus("FULLSCREEN NOT SUPPORTED ON THIS DEVICE")}
}
async function load(){
 try{
  const response=await fetch("./data/locations.json",{cache:"no-cache"});
  if(!response.ok)throw new Error("Location data could not be loaded ("+response.status+").");
  const payload=await response.json();
  if(!Array.isArray(payload.features)||!payload.features.length)throw new Error("The location directory is empty.");
  features=payload.features;
  renderStates();renderCards();filterStateOptions();renderLocationList();updateRegionButtonState();
  await createGlobe("cesiumContainer",features,updatePanel);
  setVisibleFeatures(regionFeatures().map(x=>x.id));
  $("globeLoading").classList.add("hidden");setStatus("GLOBE READY · SATELLITE IMAGERY");hideSiteLoader();
 }catch(error){
  console.error(error);$("globeLoading").classList.add("hidden");$("globeError").hidden=false;setStatus("GLOBE UNAVAILABLE");hideSiteLoader();
  $("globeError").querySelector("p").textContent=error.message+" Please refresh after checking your connection.";
 }
}
setupPhotoObserver();setupNavigation();setupTranslator();setupSound();setupControls();startCarousel();load();
