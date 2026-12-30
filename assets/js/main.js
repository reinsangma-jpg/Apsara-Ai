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
 panelImage.src=featureImage(feature);
 panelImage.alt=feature.image?feature.name+" — "+(feature.imageCaption||feature.summary):"Illustrative habitat artwork for "+feature.name;
 panelImage.classList.toggle("is-fallback",!feature.image);
 panelImage.onerror=()=>{panelImage.onerror=null;panelImage.src=placeholderImage;panelImage.classList.add("is-fallback")};
 $("panelImageLabel").textContent=feature.image?"VIEW PHOTOGRAPH ↗":"VIEW ILLUSTRATION ↗";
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
function featureImage(feature){
 return feature.image||placeholderImage;
}
function makeFeatureCard(feature){
 const article=document.createElement("article");
 article.className="feature-card";
 const imageButton=document.createElement("button");
 imageButton.type="button";imageButton.className="feature-photo";
 imageButton.setAttribute("aria-label","View image and description for "+feature.name);
 const image=document.createElement("img");
 image.loading="lazy";image.decoding="async";image.src=featureImage(feature);
 image.alt=feature.image?feature.name+" — "+(feature.imageCaption||feature.summary):"Illustrative habitat artwork for "+feature.name;
 if(!feature.image)image.classList.add("is-fallback");
 image.addEventListener("error",()=>{image.src=placeholderImage;image.classList.add("is-fallback")},{once:true});
 const cue=document.createElement("span");cue.className="image-cue";cue.textContent="VIEW IMAGE ↗";
 imageButton.append(image,cue);
 imageButton.addEventListener("click",()=>openImageViewer(feature));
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
 article.append(imageButton,body);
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
 const image=$("imageViewerImage");image.src=photo.url;image.alt=photo.description||currentGalleryFeature.name;
 image.onerror=()=>{image.onerror=null;image.src=placeholderImage};
 $("imageViewerCredit").textContent="Photo: "+(photo.author||"Author not specified")+" · "+(photo.license||"See source page for licence")+". "+(photo.description||"");
 $("imageViewerSource").href=photo.source||"https://commons.wikimedia.org/";
 $("imageViewerSource").style.display=photo.source?"inline-flex":"none";
 $("imageViewerLicense").href=photo.licenseUrl||photo.source||"https://commons.wikimedia.org/";
 $("imageViewerLicense").textContent=(photo.license||"Licence details")+" ↗";$("imageViewerLicense").style.display=photo.licenseUrl?"inline-flex":"none";
 $("galleryThumbnails").querySelectorAll("button").forEach((button,i)=>button.classList.toggle("active",i===index));
}
async function fetchCommonsGallery(feature,requestId){
 const query=feature.name+" "+(feature.state||"India");
 const endpoint="https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch="+encodeURIComponent(query)+"&gsrnamespace=6&gsrlimit=12&prop=imageinfo&iiprop=url%7Cextmetadata&iiurlwidth=1200&format=json&origin=*";
 try{
  const response=await fetch(endpoint,{headers:{"Accept":"application/json"}});
  if(!response.ok)throw new Error("Wikimedia Commons returned "+response.status);
  const payload=await response.json();
  if(requestId!==galleryRequestId)return;
  const pages=Object.values(payload.query?.pages||{});
  const photos=pages.map(page=>{
   const info=page.imageinfo?.[0];if(!info)return null;
   const meta=info.extmetadata||{};
   return {url:info.thumburl||info.url,thumb:info.thumburl||info.url,source:info.descriptionurl||"https://commons.wikimedia.org/",author:cleanCommonsText(meta.Artist?.value||meta.Credit?.value||""),license:cleanCommonsText(meta.LicenseShortName?.value||"See source page"),licenseUrl:meta.LicenseUrl?.value||info.descriptionurl||"",description:cleanCommonsText(meta.ImageDescription?.value||page.title||feature.name)};
  }).filter(photo=>photo.url);
  const seen=new Set(currentGalleryImages.map(photo=>photo.url));
  photos.forEach(photo=>{if(!seen.has(photo.url)){seen.add(photo.url);currentGalleryImages.push(photo)}});
  if(requestId!==galleryRequestId)return;
  if(!feature.image&&currentGalleryImages.length)setGalleryPhoto(currentGalleryImages[0],0);
  renderGalleryThumbnails();
  $("galleryStatus").textContent=currentGalleryImages.length>=2
   ? currentGalleryImages.length+" photographs available · select a thumbnail to view."
   : "Only "+currentGalleryImages.length+" usable photograph(s) were found for this search. Try another place name.";
 }catch(error){
  if(requestId!==galleryRequestId)return;
  $("galleryStatus").textContent="Additional photographs could not load. Check your connection; the saved location image remains available.";
 }
}
function renderGalleryThumbnails(){
 const tray=$("galleryThumbnails");tray.replaceChildren();
 currentGalleryImages.forEach((photo,index)=>{
  const button=document.createElement("button");button.type="button";button.className=index===0?"active":"";
  button.setAttribute("aria-label","View photograph "+(index+1));
  const img=document.createElement("img");img.loading="lazy";img.src=photo.thumb;img.alt=photo.description||"Location photograph";
  img.onerror=()=>button.remove();button.append(img);
  button.addEventListener("click",()=>setGalleryPhoto(photo,index));tray.append(button);
 });
}
function openImageViewer(feature){
 lastFocusedElement=document.activeElement;currentGalleryFeature=feature;currentGalleryImages=[];galleryRequestId++;
 const requestId=galleryRequestId;
 const hasPhoto=Boolean(feature.image);
 if(hasPhoto)currentGalleryImages.push({url:feature.image,thumb:feature.image,source:feature.imageSource||"",author:feature.imageAuthor||"Wikimedia Commons contributor",license:feature.imageLicense||"See source page",licenseUrl:feature.imageLicenseUrl||feature.imageSource||"",description:feature.imageCaption||feature.summary});
 else {const image=$("imageViewerImage");image.src=placeholderImage;image.alt="Illustrative habitat artwork, not a site photograph."; $("imageViewerCredit").textContent="Illustrative habitat artwork only. Searching for verified photographs."; $("imageViewerSource").style.display="none";$("imageViewerLicense").style.display="none";}
 $("imageViewerRegion").textContent=(feature.type+" · "+feature.state).toUpperCase();
 $("imageViewerTitle").textContent=feature.name;
 $("imageViewerDescription").textContent=feature.summary;
 $("galleryThumbnails").replaceChildren();
 $("galleryStatus").textContent="Searching Wikimedia Commons for additional photographs…";
 setGalleryPhoto(currentGalleryImages[0],0);
 renderGalleryThumbnails();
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
  $("globeLoading").classList.add("hidden");setStatus("GLOBE READY · SATELLITE IMAGERY");
 }catch(error){
  console.error(error);$("globeLoading").classList.add("hidden");$("globeError").hidden=false;setStatus("GLOBE UNAVAILABLE");
  $("globeError").querySelector("p").textContent=error.message+" Please refresh after checking your connection.";
 }
}
setupNavigation();setupSound();setupControls();startCarousel();load();
