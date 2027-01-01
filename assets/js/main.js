
function setupCursorMagnifier(){
 const hero=document.querySelector(".hero");
 if(!hero||!window.matchMedia("(hover:hover) and (pointer:fine)").matches||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
 let frame=0,lastX=0,lastY=0;
 hero.addEventListener("pointermove",event=>{
  const rect=hero.getBoundingClientRect();
  lastX=Math.max(0,Math.min(rect.width,event.clientX-rect.left));
  lastY=Math.max(0,Math.min(rect.height,event.clientY-rect.top));
  if(frame)return;
  frame=requestAnimationFrame(()=>{
   frame=0;
   const nx=lastX/rect.width,ny=lastY/rect.height;
   hero.style.setProperty("--cursor-x",(nx*100).toFixed(2)+"%");
   hero.style.setProperty("--cursor-y",(ny*100).toFixed(2)+"%");
   hero.style.setProperty("--cursor-shift-x",((.5-nx)*13).toFixed(2)+"px");
   hero.style.setProperty("--cursor-shift-y",((.5-ny)*13).toFixed(2)+"px");
   hero.classList.add("cursor-active");
  });
 });
 hero.addEventListener("pointerleave",()=>{
  hero.classList.remove("cursor-active");
  hero.style.setProperty("--cursor-x","50%");
  hero.style.setProperty("--cursor-y","50%");
  hero.style.setProperty("--cursor-shift-x","0px");
  hero.style.setProperty("--cursor-shift-y","0px");
 });
}

import {createGlobe,createHeroGlobe,waitForEarthReady,setImagery,selectFeature,setVisibleFeatures,resetGlobe,zoomIn,zoomOut,flyToIndia,flyToAssam,flyToNortheast,setBoundaries,setNationalBoundaries,setStateBoundaries,setStateLabels,setRivers,setRiverNames} from "./globe.js?v=20261231-wildlife-gallery-02";

const $=id=>document.getElementById(id);
let features=[];
let activeFeature=null;
let regionMode="all";
let wildlifeSanctuariesEnabled=true;
const mapFeatureVisibility={"National Park":true,"Biosphere Reserve":true,"Biodiversity Hotspot":true,"Tiger Reserve":true};
let slideIndex=0;
let slideTimer=null;
let lastFocusedElement=null;
let soundEffectsEnabled=true;
let galleryRequestId=0;
let currentGalleryFeature=null;
let currentGalleryImages=[];
let googlePlacesPromise=null;
let loaderProgress=0;
let loaderProgressLastRealUpdate=0;
let loaderProgressLastStallStep=0;
let loaderProgressStallTimer=null;
let photoObserver=null;
let photosAllowed=false;
const photoLoadQueue=[];
let activePhotoLoads=0;
const MAX_BACKGROUND_PHOTO_LOADS=3;
let enteredSite=false;
let startupPromise=null;
let nationalSanctuaryImportPromise=null;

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
 if(regionMode==="india")return features.filter(x=>x.region==="India"||x.region==="Northeast India"||x.type==="Country");
 return [...features];
}
function filteredFeatures(){
 const state=$("stateFilter").value;
 const type=$("typeFilter").value;
 return regionFeatures().filter(x=>(state==="all"||x.state===state)&&(type==="all"||x.type===type));
}
function mapVisibleFeatures(){
 return filteredFeatures().filter(feature=>feature.type==="Wildlife Sanctuary"?wildlifeSanctuariesEnabled:mapFeatureVisibility[feature.type]!==false);
}

function sanctuaryKey(value){
 return String(value||"").toLocaleLowerCase().replaceAll("wildlife sanctuary","").replaceAll("bird sanctuary","").replaceAll("marine sanctuary","").replaceAll("sanctuary","").replaceAll("wls","").replace(/[^a-z0-9]/g,"");
}
function geometryReferencePoint(geometry){
 if(!geometry)return null;
 if(geometry.type==="Point"&&Array.isArray(geometry.coordinates))return {lon:Number(geometry.coordinates[0]),lat:Number(geometry.coordinates[1])};
 const pairs=[];
 const collect=value=>{
  if(!Array.isArray(value))return;
  if(value.length>=2&&typeof value[0]==="number"&&typeof value[1]==="number"){pairs.push([value[0],value[1]]);return}
  value.forEach(collect);
 };
 collect(geometry.coordinates);
 if(!pairs.length)return null;
 const lon=pairs.reduce((sum,p)=>sum+p[0],0)/pairs.length;
 const lat=pairs.reduce((sum,p)=>sum+p[1],0)/pairs.length;
 return {lon,lat};
}
async function loadNationalWildlifeSanctuaries(existing){
 const endpoint="https://bharatmapsparivesh.parivesh.nic.in/parivesh_bharatmaps/rest/services/WaterBody/WaterBody/MapServer/5/query?where=1%3D1&outFields=*&returnGeometry=true&outSR=4326&f=geojson";
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),15000);
 try{
  const response=await fetch(endpoint,{signal:controller.signal});
  if(!response.ok)throw new Error("BharatMaps returned HTTP "+response.status);
  const payload=await response.json();
  const rows=Array.isArray(payload.features)?payload.features:[];
  if(!rows.length)throw new Error("BharatMaps returned no sanctuary features.");
  const known=new Set(existing.filter(item=>item.type==="Wildlife Sanctuary").map(item=>sanctuaryKey(item.name)));
  const additions=[];
  const stateAliases={
   "jammu & kashmir":"Jammu and Kashmir",
   "jammu and kashmir":"Jammu and Kashmir",
   "andaman & nicobar islands":"Andaman and Nicobar Islands",
   "andaman and nicobar":"Andaman and Nicobar Islands",
   "dadra & nagar haveli":"Dadra and Nagar Haveli and Daman and Diu",
   "daman & diu":"Dadra and Nagar Haveli and Daman and Diu",
   "pondicherry":"Puducherry"
  };
  rows.forEach((row,index)=>{
   const p=row.properties||{};
   const rawName=p.tplname||p.name||p.name_of_protected_area||p.pa_name||p.wls_name||p.protected_area;
   if(!rawName)return;
   const key=sanctuaryKey(rawName);
   if(!key||known.has(key))return;
   const point=geometryReferencePoint(row.geometry);
   if(!point||!Number.isFinite(point.lat)||!Number.isFinite(point.lon)||Math.abs(point.lat)>90||Math.abs(point.lon)>180)return;
   let state=String(p.state||p.state_name||p.statename||p.stname||p.st_nm||p.state_ut||"India").trim();
   state=stateAliases[state.toLocaleLowerCase()]||state;
   const name=String(rawName).trim();
   const id="bharatmaps-wls-"+key+"-"+String(index+1);
   const mapName=/sanctuary/i.test(name)?name:name+" Wildlife Sanctuary";
   additions.push({
    id,name:mapName,state,type:"Wildlife Sanctuary",
    region:["Assam","Arunachal Pradesh","Meghalaya","Manipur","Mizoram","Nagaland","Tripura","Sikkim"].includes(state)?"Northeast India":"India",
    district:String(p.district||p.district_name||p.dist_name||""),
    lat:point.lat,lon:point.lon,
    summary:"Wildlife sanctuary reference point from the Government of India's BharatMaps Parivesh map layer.",
    description:"This wildlife sanctuary is included in the BharatMaps Parivesh protected-area map layer. The marker uses the source geometry's reference point; it does not represent the full legal boundary of the sanctuary. For notification details and current management information, consult the relevant State or Union Territory Forest Department.",
    officialUrl:"https://bharatmapsparivesh.parivesh.nic.in/",
    googleMapsQuery:mapName+", "+state+", India",
    images:[],
    coordinatePrecision:"source-geometry-reference-point",
    dataSource:"BharatMaps Parivesh · Wildlife Sanctuaries layer"
   });
   known.add(key);
  });
  return {features:existing.concat(additions),added:additions.length,sourceCount:rows.length};
 }catch(error){
  console.warn("National wildlife sanctuary layer could not be loaded; keeping the locally stored records.",error);
  return {features:existing,added:0,sourceCount:0,error:error.message};
 }finally{
  clearTimeout(timeout);
 }
}

async function ensureNationalWildlifeSanctuaries(){
 if(!nationalSanctuaryImportPromise){
  nationalSanctuaryImportPromise=loadNationalWildlifeSanctuaries(features).then(result=>{
   features=result.features;
   window.__wildlifeSanctuaryImport={added:result.added,sourceCount:result.sourceCount,error:result.error||null};
   filterStateOptions();
   renderLocationList();
   return result;
  });
 }
 return nationalSanctuaryImportPromise;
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
 if(firstPhoto){panelImage.src=firstPhoto.url;panelImage.alt="Photograph of "+feature.name;panelImage.classList.remove("no-photo")}
 else{panelImage.removeAttribute("src");panelImage.alt="Photograph preview";panelImage.classList.add("no-photo")}
 panelImage.onerror=()=>{panelImage.onerror=null;panelImage.removeAttribute("src");panelImage.classList.add("no-photo")};
 $("panelImageLabel").textContent=firstPhoto?"OPEN PHOTO GALLERY ↗":"SEARCH MORE PHOTOGRAPHS ↗";
 if(!firstPhoto){
  ensureFeaturePhotos(feature).then(photos=>{
   if(activeFeature!==feature)return;
   if(photos[0]){panelImage.src=photos[0].url;panelImage.alt="Photograph of "+feature.name;panelImage.classList.remove("no-photo");$("panelImageLabel").textContent="OPEN PHOTO GALLERY ↗"}
  }).catch(()=>{});
 }
 $("panelName").textContent=feature.name;
 if(isWildlifeFeature(feature)&&featurePhotos(feature).length<4){
  ensureFeaturePhotos(feature).then(photos=>{
   if(activeFeature!==feature)return;
   if(photos[0]){panelImage.src=photos[0].url;panelImage.alt=photos[0].description||"Wildlife photograph at "+feature.name;panelImage.classList.remove("no-photo");$("panelImageLabel").textContent="OPEN PHOTO GALLERY ↗"}
  }).catch(()=>{});
 }

 $("panelSummary").textContent=feature.summary||"Explore the geography and ecological setting of this location.";
 const guideText=$("panelGuideText");if(guideText){guideText.textContent=feature.description||feature.summary||"A detailed guide for this location is being prepared.";guideText.setAttribute("aria-label","300 to 400 word location summary for "+feature.name);}
 let cultureSection=$("panelCulture");
 if(feature.type==="State"&&feature.culture){
  if(!cultureSection){cultureSection=document.createElement("section");cultureSection.id="panelCulture";cultureSection.className="panel-culture";$("panelFacts").insertAdjacentElement("beforebegin",cultureSection)}
  cultureSection.replaceChildren();
  const heading=document.createElement("h4");heading.textContent="CULTURE & TRADITION";
  const festivalTitle=document.createElement("strong");festivalTitle.textContent="Festival & celebrations";
  const festivalText=document.createElement("p");festivalText.textContent=feature.culture.festival;
  const dressTitle=document.createElement("strong");dressTitle.textContent="Traditional dress";
  const dressText=document.createElement("p");dressText.textContent=feature.culture.dress;
  cultureSection.append(heading,festivalTitle,festivalText,dressTitle,dressText);cultureSection.hidden=false;
 }else if(cultureSection){cultureSection.hidden=true;cultureSection.replaceChildren()}

 $("panelFacts").replaceChildren();
 const facts=[["REGION",feature.region||"India"],["DISTRICT / AREA",feature.district||"Not supplied"],["LATITUDE",feature.lat.toFixed(3)+"° N"],["LONGITUDE",feature.lon.toFixed(3)+"° E"]];
 facts.forEach(([label,value])=>{
  const box=document.createElement("div");box.className="panel-fact";
  const small=document.createElement("small");small.textContent=label;
  const strong=document.createElement("strong");strong.textContent=value;
  box.append(small,strong);$("panelFacts").append(box);
 });
 if(featurePhotos(feature).every(photo=>photo.scope==="exact-location")&&featurePhotos(feature).length){$("panelSource").href=featurePhotos(feature)[0].sourceUrl;$("panelSource").textContent="Open uploaded photograph ↗"}else{$("panelSource").href=commonsSearchUrl(feature);$("panelSource").textContent="Search photographs on Wikimedia Commons ↗"}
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
 const dot=document.createElement("span");dot.className="location-dot "+(feature.type==="National Park"?"location-dot-national-park":feature.type==="Wildlife Sanctuary"?"location-dot-wildlife-sanctuary":feature.type==="Biosphere Reserve"?"location-dot-biosphere":feature.type==="Biodiversity Hotspot"?"location-dot-hotspot":feature.type==="Tiger Reserve"?"location-dot-tiger-reserve":"");
 const content=document.createElement("span");
 const name=document.createElement("strong");name.textContent=feature.name;
 const meta=document.createElement("small");meta.textContent=feature.type+" · "+feature.state;
 content.append(name,meta);button.append(dot,content);
 button.addEventListener("click",()=>selectFeature(feature.id,updatePanel));
 return button;
}
function renderLocationList(){
 const shown=mapVisibleFeatures().filter(item=>item.type!=="State"||$("typeFilter").value==="State");
 $("featureCount").textContent=String(shown.length).padStart(2,"0");
 $("locationList").replaceChildren();
 shown.forEach(feature=>$("locationList").append(makeLocationButton(feature)));
}
function normaliseStoredPhoto(photo){
 return {
  url:photo.url||photo.thumb,
  alt:photo.alt||photo.caption||photo.description||photo.displayName||"Location photograph",
  caption:photo.caption||photo.description||photo.displayName||"Location photograph",
  thumb:photo.thumb||photo.url,
  title:photo.title||photo.displayName||photo.source||"",
  displayName:photo.displayName||photo.title||photo.description||"Location photograph",
  sourceUrl:photo.sourceUrl||photo.source||"https://commons.wikimedia.org/",
  author:photo.author||"Author listed on source page",
  license:photo.license||"See source page",
  licenseUrl:photo.licenseUrl||photo.source||"https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia",
  credit:photo.credit||photo.author||"Wikimedia Commons contributor",
  description:photo.description||"",
  scope:photo.scope||"exact-location"
 };
}
function isHumanDepictionPhoto(photo){
 const text=[photo.title,photo.displayName,photo.description,photo.caption,photo.alt,photo.url].join(" ").toLowerCase();
 return /\b(people|person|man|woman|men|women|tourist|tourists|visitor|visitors|guide|guides|officer|officers|ranger|rangers|children|child|crowd|portrait|villager|villagers|dancer|dancers|farmer|farmers|worker|workers|selfie|safari jeep|safari vehicle|tour group)\b/.test(text);
}
function isWildlifeFeature(feature){return feature.type!=="State"&&feature.type!=="Country"}
function featurePhotos(feature){
 const saved=Array.isArray(feature._photos)&&feature._photos.length?feature._photos:(Array.isArray(feature.images)?feature.images.map(normaliseStoredPhoto):(feature.image?[normaliseStoredPhoto({url:feature.image,source:feature.imageSource,author:feature.imageAuthor,license:feature.imageLicense,licenseUrl:feature.imageLicenseUrl,description:feature.imageCaption})]:[]));
 return isWildlifeFeature(feature)?saved.filter(photo=>!isHumanDepictionPhoto(photo)):saved;
}
function commonsSearchUrl(feature){
 return "https://commons.wikimedia.org/w/index.php?search="+encodeURIComponent(feature.name+" "+feature.state+" India")+"&title=Special:MediaSearch&type=image";
}
async function ensureFeaturePhotos(feature){
 const saved=featurePhotos(feature);
 if(saved.length>=5){feature._photos=saved.slice(0,5);return feature._photos}
 if(feature._photosPromise)return feature._photosPromise;
 feature._photosPromise=(async()=>{
  const wildlife=isWildlifeFeature(feature);
  const wildlifeTerms=Array.isArray(feature.wildlifePhotoSearchTerms)?feature.wildlifePhotoSearchTerms:[];
  const terms=feature.type==="State"
   ?[...(feature.culture?.photoSearchTerms||[]),feature.name+" traditional dress India",feature.name+" traditional clothing",feature.name+" festival",feature.name+" people culture",feature.name]
   :[...wildlifeTerms,feature.name+" "+feature.state+" India wildlife",feature.name+" "+feature.state+" birds animals",feature.name+" India mammals birds",feature.name+" wildlife fauna India",feature.name+" "+feature.state+" forest wildlife"];
  const clean=value=>String(value||"").replace(/<[^>]*>/g," ").replace(/&amp;/g,"&").replace(/&#039;/g,"'").replace(/\s+/g," ").trim();
  const collected=[...saved],seen=new Set(collected.map(photo=>photo.title||photo.url));
  let lastError=null;
  for(const term of [...new Set(terms)]){
   if(collected.length>=4)break;
   try{
    const searchParams=new URLSearchParams({action:"query",list:"search",srsearch:term+" -tourist -people -portrait -visitor -guide",srnamespace:"6",srlimit:"50",format:"json",origin:"*",utf8:"1"});
    const searchResponse=await fetch("https://commons.wikimedia.org/w/api.php?"+searchParams.toString(),{headers:{"Accept":"application/json"}});
    if(!searchResponse.ok)throw new Error("Commons search HTTP "+searchResponse.status);
    const searchResult=await searchResponse.json();
    const titles=(searchResult.query?.search||[]).map(item=>item.title).filter(Boolean);
    if(!titles.length)continue;
    const imageParams=new URLSearchParams({action:"query",titles:titles.join("|"),prop:"imageinfo",iiprop:"url|extmetadata",iiurlwidth:"1200",format:"json",origin:"*"});
    const imageResponse=await fetch("https://commons.wikimedia.org/w/api.php?"+imageParams.toString(),{headers:{"Accept":"application/json"}});
    if(!imageResponse.ok)throw new Error("Commons image details HTTP "+imageResponse.status);
    const imageResult=await imageResponse.json();
    for(const page of Object.values(imageResult.query?.pages||{})){
     const info=page.imageinfo?.[0];if(!info)continue;
     const title=page.title||feature.name;if(seen.has(title))continue;
     const mime=String(info.mime||"");if(mime&&!/^image\/(jpeg|png|webp|gif)$/i.test(mime))continue;
     const meta=info.extmetadata||{};
     const description=clean(meta.ImageDescription?.value||title||feature.name);
     const candidate={title,displayName:title,description,caption:description,alt:description,url:info.thumburl||info.url};
     if(wildlife&&isHumanDepictionPhoto(candidate))continue;
     const fileName=title.replace(/^File:/i,"");
     const directUrl="https://commons.wikimedia.org/wiki/Special:FilePath/"+encodeURIComponent(fileName)+"?width=1200";
     const photo={...candidate,url:directUrl,thumb:info.thumburl||directUrl,fallbackUrl:info.url||info.thumburl||directUrl,sourceUrl:info.descriptionurl||info.url||"https://commons.wikimedia.org/",author:clean(meta.Artist?.value||meta.Credit?.value||"Photographer not stated"),license:clean(meta.LicenseShortName?.value||"License details on source page"),licenseUrl:meta.LicenseUrl?.value||"https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia",credit:clean(meta.Credit?.value||"Wikimedia Commons contributor"),scope:"location-search"};
     seen.add(title);collected.push(photo);if(collected.length>=4)break;
    }
   }catch(error){lastError=error}
  }
  feature._photos=collected.slice(0,4);
  if(!feature._photos.length&&lastError)throw lastError;
  return feature._photos;
 })().finally(()=>{delete feature._photosPromise});
 return feature._photosPromise;
}
function beginPhotoSlotLoading(button){
 button.hidden=false;button.replaceChildren();button.classList.remove("image-ready","image-failed");
 const ring=document.createElement("span");ring.className="photo-loading-ring";ring.setAttribute("aria-label","Loading photograph");
 button.append(ring);
}
function paintPhotoPair(pair,feature,photos){
 const buttons=[...pair.querySelectorAll(".feature-photo-choice")];
 buttons.forEach((button,index)=>{
  const photo=photos[index];
  button.replaceChildren();button.classList.remove("image-ready","image-failed");
  if(!photo){button.hidden=true;return}
  button.hidden=false;
  const image=document.createElement("img");
  image.loading="eager";image.decoding="async";image.src=photo.url;

  image.alt=photo.alt||photo.caption||("Photograph of "+(photo.displayName||feature.name));image.title=photo.title||photo.displayName||feature.name;
  const ring=document.createElement("span");ring.className="photo-loading-ring";ring.setAttribute("aria-label","Loading photograph");
  const cue=document.createElement("span");cue.className="image-cue";cue.textContent=photo.scope==="exact-location"?"UPLOADED PHOTO ↗":"WIKIMEDIA COMMONS PHOTO ↗";
  button.append(image,ring,cue);
  let imageTimeout=setTimeout(()=>{
   if(!button.classList.contains("image-ready")&&!button.classList.contains("image-failed"))failed();
  },30000);
  const loaded=()=>{clearTimeout(imageTimeout);button.classList.add("image-ready");ring.remove()};
  let triedFallback=false;
  const failed=()=>{
   if(!triedFallback&&photo.fallbackUrl&&photo.fallbackUrl!==photo.url){
    triedFallback=true;image.src=photo.fallbackUrl;return;
   }
   clearTimeout(imageTimeout);button.classList.add("image-failed");ring.remove();image.remove();
   const badge=document.createElement("span");badge.className="photo-image-error";badge.textContent="PHOTO UNAVAILABLE";button.append(badge);
  };
  image.addEventListener("load",loaded,{once:true});
  image.addEventListener("error",failed,{once:true});
  if(image.complete&&image.naturalWidth>0)loaded();
  button.setAttribute("aria-label","Open photograph "+(index+1)+" for "+feature.name);
  button.onclick=()=>openImageViewer(feature,index);
 });
 const status=pair.querySelector(".photo-pair-status");
 const keyReady=true;
 status.textContent=photos.length
  ? photos.length+(photos.some(photo=>photo.scope==="exact-location")?" uploaded photograph":" reusable photograph")+(photos.length===1?"":"s")
  :"No photographs found for this place.";
 pair.classList.toggle("has-photos",photos.length>0);
 pair.classList.toggle("single-photo",photos.length===1);
 pair.classList.toggle("no-google-key",false);
 pair.classList.remove("photos-error","is-loading");
 const mapsLink=pair.querySelector(".google-maps-photos-link");
 if(photos.length&&photos.every(photo=>photo.scope==="exact-location")){mapsLink.hidden=true;mapsLink.removeAttribute("href")}else{mapsLink.hidden=false;mapsLink.href=commonsSearchUrl(feature);mapsLink.textContent="SEARCH MORE PHOTOGRAPHS ↗"}
}
function observePhotoPair(pair,feature){
 const mapsLink=pair.querySelector(".google-maps-photos-link");
 const status=pair.querySelector(".photo-pair-status");
 mapsLink.href=commonsSearchUrl(feature);
 mapsLink.textContent="SEARCH MORE PHOTOGRAPHS ↗";
 const loadPhotos=()=>{
  if(!photosAllowed||["queued","running","done"].includes(pair.dataset.photoRequest))return;
  pair.dataset.photoRequest="queued";
  pair.classList.add("is-loading");
  status.textContent="Queued for background loading…";
  photoLoadQueue.push(()=>{
   if(pair.dataset.photoRequest!=="queued")return;
   pair.dataset.photoRequest="running";
   pair.classList.remove("no-google-key","photos-error");
   status.textContent="Finding reusable photographs…";
   const buttons=[...pair.querySelectorAll(".feature-photo-choice")];
   buttons.forEach(beginPhotoSlotLoading);
   const timeout=new Promise((_,reject)=>setTimeout(()=>reject(new Error("Wikimedia Commons search timed out.")),25000));
   Promise.race([ensureFeaturePhotos(feature),timeout])
    .then(photos=>{
     pair.dataset.photoRequest="done";
     if(!photos.length)throw new Error("No openly licensed photographs found.");
     paintPhotoPair(pair,feature,photos);
    })
    .catch(error=>{
     pair.dataset.photoRequest="failed";
     pair.classList.remove("is-loading");
     buttons.forEach(button=>{button.replaceChildren();button.hidden=true});
     status.textContent="Photographs could not be loaded. Check your connection or search Commons directly.";
     status.title=error.message;
     mapsLink.textContent="SEARCH PHOTOGRAPHS ↗";
     pair.classList.add("photos-error");
     console.warn("Commons photos not loaded for "+feature.name,error.message);
    })
    .finally(()=>{activePhotoLoads=Math.max(0,activePhotoLoads-1);pumpPhotoQueue()});
  });
  pumpPhotoQueue();
 };
 pair._loadPhotos=loadPhotos;
 if(photoObserver)photoObserver.observe(pair);
}
function pumpPhotoQueue(){
 while(activePhotoLoads<MAX_BACKGROUND_PHOTO_LOADS&&photoLoadQueue.length){
  const task=photoLoadQueue.shift();
  activePhotoLoads++;
  try{task()}catch(error){activePhotoLoads=Math.max(0,activePhotoLoads-1);console.warn("Background photo task failed",error);pumpPhotoQueue()}
 }
}
function enableBackgroundPhotoLoading(){
 photosAllowed=true;
 document.querySelectorAll(".feature-photo-pair").forEach(pair=>{
  if(photoObserver)photoObserver.unobserve(pair);
  pair._loadPhotos?.();
 });
}

function setupKiwiMotion(){
 const reduceMotion=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
 const revealTargets=[...document.querySelectorAll("#assam,#northeast,#india,#biodiversity,.discovery-strip,footer")];
 const revealItems=[];
 revealTargets.forEach(section=>{
  const items=[section.querySelector(".section-heading"),...section.querySelectorAll(".feature-card,.state-chip,.intelligence-card,.source-strip,.strip-panel,footer .footer-grid>div,footer .footer-note,footer .footer-bottom")].filter(Boolean);
  items.forEach((item,index)=>{item.classList.add("kiwi-reveal");item.style.setProperty("--kiwi-delay",Math.min(index%9,8)*75+"ms");revealItems.push(item)});
 });
 if(reduceMotion){revealItems.forEach(item=>item.classList.add("kiwi-visible"));return}
 if("IntersectionObserver"in window){
  const observer=new IntersectionObserver(entries=>{
   entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add("kiwi-visible");observer.unobserve(entry.target)}});
  },{threshold:.12,rootMargin:"0px 0px -35px 0px"});
  revealItems.forEach(item=>observer.observe(item));
 }else revealItems.forEach(item=>item.classList.add("kiwi-visible"));
 const hero=document.querySelector(".hero"),globe=document.querySelector(".hero-globe-wrap"),copy=document.querySelector(".hero-content");
 if(!hero||!globe)return;
 let frame=0,latestY=window.scrollY,px=0,py=0;
 const explorer=document.querySelector("#explorer");
 const grid=hero.querySelector(".hero-grid");
 const paint=()=>{
  frame=0;
  const rect=hero.getBoundingClientRect();
  const progress=Math.max(-1,Math.min(1,-rect.top/Math.max(1,rect.height)));
  const x=px*10,y=py*8;
  globe.style.transform="translate3d("+x+"px,calc(-49% + "+(progress*-48+y)+"px),0) rotate("+(-px*1.2)+"deg)";
  if(copy)copy.style.transform="translate3d("+(-x*.22)+"px,"+(progress*-18)+"px,0)";
  if(grid)grid.style.transform="translate3d(0,"+(progress*-24)+"px,0)";
  if(explorer){
   const mapRect=explorer.getBoundingClientRect();
   const mapProgress=Math.max(-1,Math.min(1,(window.innerHeight-mapRect.top)/(window.innerHeight+mapRect.height)));
   explorer.style.setProperty("--kiwi-explorer-depth",(mapProgress*34-17).toFixed(1)+"px");
  }
 };
 const schedule=()=>{if(!frame)frame=requestAnimationFrame(paint)};
 window.addEventListener("scroll",schedule,{passive:true});
 if(window.matchMedia("(hover:hover) and (pointer:fine)").matches){
  hero.addEventListener("pointermove",event=>{
   const r=hero.getBoundingClientRect();px=(event.clientX-r.left)/r.width-.5;py=(event.clientY-r.top)/r.height-.5;schedule();
  });
  hero.addEventListener("pointerleave",()=>{px=0;py=0;schedule()});
 }
 schedule();
}


function setupMicroInteractions(){
 const interactive=document.querySelectorAll(".button,.icon-button,.clay-control,.feature-card,.intelligence-card,.strip-panel,.state-chip");
 interactive.forEach(el=>{
  el.addEventListener("pointerdown",()=>el.classList.add("is-pressed"));
  ["pointerup","pointercancel","pointerleave"].forEach(type=>el.addEventListener(type,()=>el.classList.remove("is-pressed")));
  if(el.matches(".feature-card,.intelligence-card,.strip-panel")&&window.matchMedia("(hover:hover) and (pointer:fine)").matches){
   el.addEventListener("pointermove",event=>{
    const r=el.getBoundingClientRect(),x=(event.clientX-r.left)/r.width-.5,y=(event.clientY-r.top)/r.height-.5;
    el.style.setProperty("--tilt-x",(-y*2.2).toFixed(2)+"deg");
    el.style.setProperty("--tilt-y",(x*2.2).toFixed(2)+"deg");
   });
   el.addEventListener("pointerleave",()=>{el.style.setProperty("--tilt-x","0deg");el.style.setProperty("--tilt-y","0deg")});
  }
 });
}

function setupPhotoObserver(){
 if(!("IntersectionObserver" in window))return;
 photoObserver=new IntersectionObserver(entries=>{
  entries.forEach(entry=>{
   if(!entry.isIntersecting||!photosAllowed)return;
   photoObserver.unobserve(entry.target);
   entry.target._loadPhotos?.();
  });
 },{rootMargin:"260px 0px",threshold:.05});
}
function makeFeatureCard(feature){
 const article=document.createElement("article");article.className="feature-card";
 const photoPair=document.createElement("div");photoPair.className="feature-photo-pair is-loading";
 const imageButtonA=document.createElement("button");imageButtonA.type="button";imageButtonA.className="feature-photo-choice";imageButtonA.hidden=true;
 const imageButtonB=document.createElement("button");imageButtonB.type="button";imageButtonB.className="feature-photo-choice";imageButtonB.hidden=true;
 const imageButtons=[imageButtonA,imageButtonB];
 for(let i=2;i<5;i++){const extra=document.createElement("button");extra.type="button";extra.className="feature-photo-choice";extra.hidden=true;imageButtons.push(extra)}
 const status=document.createElement("span");status.className="photo-pair-status";status.textContent="Photographs load automatically when this card enters view.";
 const mapsLink=document.createElement("a");mapsLink.className="google-maps-photos-link";mapsLink.href=commonsSearchUrl(feature);mapsLink.target="_blank";mapsLink.rel="noopener noreferrer";mapsLink.textContent="SEARCH MORE PHOTOGRAPHS ↗";
 photoPair.append(...imageButtons,status,mapsLink);
 paintPhotoPair(photoPair,feature,featurePhotos(feature));
 observePhotoPair(photoPair,feature);
 const body=document.createElement("button");body.type="button";body.className="feature-body";
 const top=document.createElement("div");top.className="feature-card-top";
 const tag=document.createElement("span");tag.className="feature-tag";tag.textContent=feature.type;
 const arrow=document.createElement("span");arrow.className="feature-arrow";arrow.textContent="↗";
 top.append(tag,arrow);
 const title=document.createElement("h3");title.textContent=feature.name;
 const summary=document.createElement("p");summary.textContent=feature.summary;
 const guide=document.createElement("details");guide.className="feature-description-details";
 const guideTitle=document.createElement("summary");guideTitle.textContent="Read full destination guide";
 const guideText=document.createElement("p");guideText.textContent=feature.description||"";
 guide.append(guideTitle,guideText);
 const meta=document.createElement("div");meta.className="feature-meta";
 const district=document.createElement("span");district.textContent=feature.district||feature.state;
 const locate=document.createElement("span");locate.textContent="LOCATE ON MAP";
 meta.append(district,locate);body.append(top,title,summary,guide,meta);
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
 const northeast=features.filter(x=>x.region==="Northeast India");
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
   renderLocationList();setVisibleFeatures(mapVisibleFeatures().map(x=>x.id));selectFeature(state.id,updatePanel);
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
 setVisibleFeatures(mapVisibleFeatures().map(x=>x.id));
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
function setGalleryPhoto(photo,index){
 if(!photo)return;
 const image=$("imageViewerImage");image.src=photo.url;image.alt=photo.alt||photo.caption||("Photograph of "+(photo.displayName||currentGalleryFeature.name));image.title=photo.title||photo.displayName||currentGalleryFeature.name;
 image.onerror=()=>{image.onerror=null;image.alt="Photograph could not be loaded"};
 $("imageViewerSource").href=photo.sourceUrl||photo.url;
 $("imageViewerSource").textContent=photo.scope==="exact-location"?"Open uploaded image ↗":"Open source ↗";
 $("imageViewerSource").style.display="inline-flex";
 if(photo.scope==="exact-location"){$("imageViewerLicense").style.display="none"}else{$("imageViewerLicense").href=photo.licenseUrl||"https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia";$("imageViewerLicense").textContent="Licence ↗";$("imageViewerLicense").style.display="inline-flex"}
 $("galleryThumbnails").querySelectorAll("button").forEach((button,i)=>button.classList.toggle("active",i===index));
}
function renderGalleryThumbnails(){
 const tray=$("galleryThumbnails");tray.replaceChildren();
 currentGalleryImages.forEach((photo,index)=>{
  const button=document.createElement("button");button.type="button";button.className=index===0?"active":"";
  button.setAttribute("aria-label","View photograph "+(index+1));
  const img=document.createElement("img");img.loading="lazy";img.decoding="async";img.src=photo.url;img.alt=photo.alt||("Photograph "+(index+1)+" of "+currentGalleryFeature.name);img.title=photo.title||photo.displayName||currentGalleryFeature.name;
  img.onerror=()=>button.remove();
  button.append(img);button.addEventListener("click",()=>setGalleryPhoto(photo,index));tray.append(button);
 });
}
async function fetchGoogleMapsGallery(feature,requestId){
 try{
  const photos=await ensureFeaturePhotos(feature);
  if(requestId!==galleryRequestId)return;
  const existing=currentGalleryImages;
  currentGalleryImages=photos.length?photos:existing;
  if(currentGalleryImages.length){
   setGalleryPhoto(photos[0],0);renderGalleryThumbnails();
   $("galleryStatus").textContent=photos.length+" reusable photographs available. Select a thumbnail to view.";
  }else{
   $("galleryStatus").textContent="No verified Commons photographs are available for this place yet.";
  }
 }catch(error){
  if(requestId!==galleryRequestId)return;
  $("galleryStatus").textContent="Photograph search failed. Check your internet connection and try again.";
  $("imageViewerSource").href=commonsSearchUrl(feature);
  $("imageViewerSource").textContent="Search photographs on Wikimedia Commons ↗";
  $("imageViewerSource").style.display="inline-flex";
  $("imageViewerLicense").style.display="none";

  console.warn("Commons photo search failed for "+feature.name,error);
 }
}
function openImageViewer(feature,index=0){
 lastFocusedElement=document.activeElement;currentGalleryFeature=feature;currentGalleryImages=featurePhotos(feature).slice();galleryRequestId++;
 const requestId=galleryRequestId;
 $("imageViewerRegion").textContent=(feature.type+" · "+feature.state).toUpperCase();
 $("imageViewerTitle").textContent=feature.name;
 $("imageViewerDescription").textContent=feature.summary;
 $("galleryThumbnails").replaceChildren();
 $("galleryStatus").textContent="Loading photographs…";
 $("imageViewerSource").href=commonsSearchUrl(feature);
 $("imageViewerSource").textContent="Search photographs on Wikimedia Commons ↗";
 $("imageViewerSource").style.display="inline-flex";
 $("imageViewerLicense").style.display="none";
 if(currentGalleryImages.length){
  setGalleryPhoto(currentGalleryImages[Math.min(index,currentGalleryImages.length-1)],Math.min(index,currentGalleryImages.length-1));
  renderGalleryThumbnails();
 }else{
  $("imageViewerImage").removeAttribute("src");
  $("imageViewerImage").alt="Wikimedia Commons photographs have not loaded";

 }
 $("imageViewer").classList.add("open");$("imageViewer").setAttribute("aria-hidden","false");
 document.body.style.overflow="hidden";$("closeImageViewer").focus();
 if(currentGalleryImages.length<4)fetchGoogleMapsGallery(feature,requestId);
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
function paintLoaderProgress(message){
 const ring=$("loaderProgressRing"),label=$("loaderPercent");
 if(ring)ring.style.strokeDashoffset=String(307.876*(1-loaderProgress/100));
 if(label)label.textContent=loaderProgress+"%";
 window.RahaBoot?.setProgress?.(loaderProgress,message);
}
function startLoaderStallProgress(){
 if(loaderProgressStallTimer)return;
 loaderProgressLastRealUpdate=Date.now();
 loaderProgressLastStallStep=loaderProgressLastRealUpdate;
 loaderProgressStallTimer=setInterval(()=>{
  if(enteredSite||loaderProgress>=99){
   clearInterval(loaderProgressStallTimer);loaderProgressStallTimer=null;return;
  }
  const now=Date.now();
  if(now-loaderProgressLastRealUpdate<1000||now-loaderProgressLastStallStep<1000)return;
  loaderProgress=Math.min(99,loaderProgress+1);
  loaderProgressLastStallStep=now;
  paintLoaderProgress();
 },250);
}
function setLoaderProgress(value,message){
 loaderProgress=Math.max(loaderProgress,Math.min(100,Math.round(value)));
 loaderProgressLastRealUpdate=Date.now();
 if(message&&$("loaderStage"))$("loaderStage").textContent=message;
 paintLoaderProgress(message);
 if(loaderProgress<99&&!enteredSite)startLoaderStallProgress();
 if(loaderProgress>=99&&loaderProgressStallTimer){
  clearInterval(loaderProgressStallTimer);loaderProgressStallTimer=null;
 }
}
function showLoaderRecovery(message){
 const loader=$("siteLoader");
 if(!loader)return;
 $("loaderStage").textContent=message;
 $("loaderRetry").hidden=false;
 $("loaderContinue").hidden=false;
 $("loaderRetry").onclick=()=>location.reload();
 $("loaderContinue").onclick=()=>{
  if(enteredSite)return;
  enteredSite=true;
  hideSiteLoader("Entered in low-bandwidth mode. The Earth may continue loading in the background.");
  enableBackgroundPhotoLoading();
  startExplorerMap();
 };
}
function hideSiteLoader(message="The Earth is ready. Welcome to the wall magazine."){
 setLoaderProgress(100,message);
 const loader=$("siteLoader");
 if(loader){loader.classList.add("loaded");setTimeout(()=>loader.remove(),850)}
 enteredSite=true;
}
function setupNavigation(){
 const menu=$("mobileNav"),button=$("menuButton");
 const close=()=>{menu.classList.remove("open");menu.setAttribute("aria-hidden","true");button.setAttribute("aria-expanded","false")};
 button.addEventListener("click",()=>{menu.classList.add("open");menu.setAttribute("aria-hidden","false");button.setAttribute("aria-expanded","true")});
 $("closeMenu").addEventListener("click",close);menu.querySelectorAll("a").forEach(link=>link.addEventListener("click",close));
 const navLinks=[...document.querySelectorAll('.desktop-nav a[href^="#"],.mobile-nav a[href^="#"]')];
 const sections=[...new Set(navLinks.map(link=>document.querySelector(link.getAttribute("href"))).filter(Boolean))];
 const markActive=id=>navLinks.forEach(link=>{const active=link.getAttribute("href")==="#"+id;link.classList.toggle("active",active);if(active)link.setAttribute("aria-current","page");else link.removeAttribute("aria-current")});
 const updateActive=()=>{let current="home";const headerOffset=window.innerWidth<760?110:100;for(const section of sections){if(section.getBoundingClientRect().top<=headerOffset)current=section.id;}markActive(current)};
 updateActive();window.addEventListener("scroll",updateActive,{passive:true});window.addEventListener("hashchange",updateActive);

 $("headerSearchBtn").addEventListener("click",()=>{$("explorer").scrollIntoView({behavior:reducedMotion()?"auto":"smooth"});setTimeout(()=>$("locationSearch").focus(),350)});
}
function setupSound(){
 const ambient=$("ambientBirds"),ambientButton=$("ambientToggle"),effectsButton=$("effectsToggle");
 const insecurities=$("insecuritiesTrack"),theme96=$("theme96Track");
 const insecuritiesButton=$("insecuritiesToggle"),theme96Button=$("theme96Toggle");
 const musicStatus=$("musicControlStatus");
 ambient.volume=.14;
 insecurities.volume=.55;theme96.volume=.55;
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
 const syncMusicButton=(audio,button,label)=>{
  const playing=!audio.paused;
  button.setAttribute("aria-pressed",String(playing));
  button.textContent=(playing?"Ⅱ ":"▶ ")+label+": "+(playing?"ON":"OFF");
 };
 const bindMusic=(audio,other,button,otherButton,label)=>{
  button.addEventListener("click",async()=>{
   if(!audio.paused){
    audio.pause();syncMusicButton(audio,button,label);
    musicStatus.textContent=label+" stopped.";
    return;
   }
   if(!other.paused){
    musicStatus.textContent="Turn the currently playing track OFF before starting "+label+". Only one song can play at a time.";
    return;
   }
   try{
    await audio.play();
    syncMusicButton(audio,button,label);
    musicStatus.textContent="Now playing: "+label+". Turn it OFF before choosing the other track.";
   }catch(error){
    syncMusicButton(audio,button,label);
    musicStatus.textContent=label+" could not play. Check that its audio file is present and supported by your browser.";
   }
  });
  audio.addEventListener("ended",()=>{
   syncMusicButton(audio,button,label);
   musicStatus.textContent=label+" finished.";
  });
  audio.addEventListener("error",()=>{
   syncMusicButton(audio,button,label);
   musicStatus.textContent=label+" audio file is missing or could not be loaded.";
  });
 };
 if(insecurities&&theme96&&insecuritiesButton&&theme96Button){
  bindMusic(insecurities,theme96,insecuritiesButton,theme96Button,"Insecurities");
  bindMusic(theme96,insecurities,theme96Button,insecuritiesButton,"96 Background Score");
  syncMusicButton(insecurities,insecuritiesButton,"Insecurities");
  syncMusicButton(theme96,theme96Button,"96 Background Score");
 }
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
 $("stateFilter").addEventListener("change",()=>{renderLocationList();closePanel();setVisibleFeatures(mapVisibleFeatures().map(x=>x.id))});
 $("typeFilter").addEventListener("change",()=>{renderLocationList();closePanel();setVisibleFeatures(mapVisibleFeatures().map(x=>x.id))});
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
 $("goIndia").addEventListener("click",flyToIndia);
 $("mapZoomIn").addEventListener("click",zoomIn);
 $("mapZoomOut").addEventListener("click",zoomOut);
 $("mapFullscreen").addEventListener("click",toggleFullscreen);
 const bindLayerToggle=(id,label,apply)=>{
  const button=$(id);
  button.addEventListener("click",()=>{
   const enabled=button.getAttribute("aria-pressed")!=="true";
   button.setAttribute("aria-pressed",String(enabled));
   button.textContent=label+": "+(enabled?"ON":"OFF");
   apply(enabled);
  });
 };
 bindLayerToggle("stateBoundaryToggle","State boundaries",setStateBoundaries);
 bindLayerToggle("nationalBoundaryToggle","National boundaries",setNationalBoundaries);
 ["riversToggle","riverNamesToggle"].forEach(id=>{const control=$(id);if(control)control.dataset.userEnabled="true"});
 bindLayerToggle("riversToggle","Rivers",enabled=>{const control=$("riversToggle");if(control)control.dataset.userEnabled=String(Boolean(enabled));setRivers(enabled)});
 bindLayerToggle("riverNamesToggle","River names",enabled=>{const control=$("riverNamesToggle");if(control)control.dataset.userEnabled=String(Boolean(enabled));setRiverNames(enabled)});
 bindLayerToggle("labelsToggle","State names",setStateLabels);
 const refreshProtectedLayers=()=>{closePanel();setVisibleFeatures(mapVisibleFeatures().map(feature=>feature.id));renderLocationList()};
 $("wildlifeToggle").addEventListener("click",()=>{
  wildlifeSanctuariesEnabled=!wildlifeSanctuariesEnabled;
  const button=$("wildlifeToggle");
  button.setAttribute("aria-pressed",String(wildlifeSanctuariesEnabled));
  button.textContent="Wildlife sanctuaries: "+(wildlifeSanctuariesEnabled?"ON":"OFF");
  refreshProtectedLayers();
 });
 [["nationalParksToggle","National Parks","National Park"],["biosphereToggle","Biosphere reserves","Biosphere Reserve"],["hotspotsToggle","Biodiversity hotspots","Biodiversity Hotspot"],["tigerToggle","Tiger reserves","Tiger Reserve"]].forEach(([id,label,type])=>bindLayerToggle(id,label,enabled=>{mapFeatureVisibility[type]=enabled;refreshProtectedLayers()}));
 $("headerFullscreenBtn").addEventListener("click",()=>{$("explorer").scrollIntoView({behavior:reducedMotion()?"auto":"smooth"});setTimeout(toggleFullscreen,350)});
 document.querySelectorAll("[data-imagery]").forEach(button=>button.addEventListener("click",async()=>{
  document.querySelectorAll("[data-imagery]").forEach(x=>x.classList.remove("active"));button.classList.add("active");button.disabled=true;
  try{
   $("mapAttribution").textContent=await setImagery(button.dataset.imagery);
   const standard=button.dataset.imagery==="standard";
   [["riversToggle","Rivers"],["riverNamesToggle","River names"]].forEach(([id,label])=>{
    const control=$(id);if(!control)return;
    const pref=control.dataset.userEnabled!=="false";
    const shown=!standard&&pref;
    control.disabled=standard;
    control.setAttribute("aria-pressed",String(shown));
    control.textContent=label+": "+(shown?"ON":"OFF")+(standard?" · satellite/topo only":"");
   });
   setStatus("MAP READY · "+button.dataset.imagery.toUpperCase());
  }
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
async function startExplorerMap(){
 try{
  setStatus("LOADING NATIONAL WILDLIFE SANCTUARIES…");
  const sanctuaryImport=await ensureNationalWildlifeSanctuaries();
  await createGlobe("cesiumContainer",features,updatePanel);
  setVisibleFeatures(mapVisibleFeatures().map(x=>x.id));
  $("globeLoading").classList.add("hidden");
  const sanctuaryCount=features.filter(item=>item.type==="Wildlife Sanctuary").length;
  setStatus("MAP READY · "+sanctuaryCount+" WILDLIFE SANCTUARIES"+(sanctuaryImport.error?" · LOCAL DATA ONLY":""));
 }catch(error){
  console.error("Explorer map failed:",error);
  $("globeLoading").classList.add("hidden");
  $("globeError").hidden=false;
  $("globeError").querySelector("p").textContent=error.message+" The rest of the wall magazine remains available.";
  setStatus("MAP UNAVAILABLE · CONTENT IS STILL AVAILABLE");
 }
}
async function load(){
 if(startupPromise)return startupPromise;
 startupPromise=(async()=>{
  try{
   setLoaderProgress(6,"Opening the Raha College wall magazine…");
   const response=await fetch("./data/locations.json",{cache:"no-cache"});
   if(!response.ok)throw new Error("Location data could not be loaded ("+response.status+").");
   const payload=await response.json();
   if(!Array.isArray(payload.features)||!payload.features.length)throw new Error("The location directory is empty.");
   features=payload.features;
   setLoaderProgress(18,"Preparing the geographical directory…");
   renderStates();renderCards();filterStateOptions();renderLocationList();updateRegionButtonState();
   setLoaderProgress(26,"Building the interactive Earth…");
   const hero=await createHeroGlobe("heroGlobe");
   if(!hero)throw new Error("The 3D Earth could not be started. Check the satellite imagery connection.");
   const earthReady=await waitForEarthReady(hero,(progress,message)=>setLoaderProgress(progress,message),28000);
   if(!earthReady){
    setLoaderProgress(94,"Satellite imagery is taking longer than expected.");
    showLoaderRecovery("The Earth imagery is still loading. Check your connection, retry, or enter in low-bandwidth mode.");
    return;
   }
   setLoaderProgress(98,"Earth imagery loaded. Opening the wall magazine…");
   hideSiteLoader("The Earth is ready. Welcome to the wall magazine.");
   enableBackgroundPhotoLoading();
   // The detailed explorer starts after entry so its boundaries and tiles do not delay the homepage.
   startExplorerMap();
  }catch(error){
   console.error("Website startup failed:",error);
   showLoaderRecovery(error.message+" Check your internet connection and retry, or enter in low-bandwidth mode.");
  }
 })();
 return startupPromise;
}
setLoaderProgress(3,"Starting the Raha College Geography Department wall magazine…");
try{
 setupPhotoObserver();setupNavigation();setupTranslator();setupSound();setupControls();setupKiwiMotion();setupMicroInteractions();setupCursorMagnifier();startCarousel();
 load();
}catch(error){
 console.error("Website boot failed:",error);
 showLoaderRecovery("The website encountered a startup error: "+error.message);
}
window.addEventListener("unhandledrejection",event=>{
 console.error("Unhandled startup error:",event.reason);
 if(!enteredSite)showLoaderRecovery("Startup error: "+(event.reason?.message||"The Earth could not finish loading."));
});
