import {createGlobe,createHeroGlobe,waitForEarthReady,setImagery,selectFeature,setVisibleFeatures,resetGlobe,flyToIndia,flyToAssam,flyToNortheast,setBoundaries,setStateLabels} from "./globe.js?v=20261230-3";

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
let googlePlacesPromise=null;
let loaderProgress=0;
let photoObserver=null;
let photosAllowed=false;
let enteredSite=false;
let startupPromise=null;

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
 if(firstPhoto){panelImage.src=firstPhoto.url;panelImage.alt="Google Maps photo of "+feature.name;panelImage.classList.remove("no-photo")}
 else{panelImage.removeAttribute("src");panelImage.alt="Google Maps photo preview";panelImage.classList.add("no-photo")}
 panelImage.onerror=()=>{panelImage.onerror=null;panelImage.removeAttribute("src");panelImage.classList.add("no-photo")};
 $("panelImageLabel").textContent=firstPhoto?"OPEN GOOGLE MAPS PHOTO GALLERY ↗":"OPEN THIS PLACE IN GOOGLE MAPS ↗";
 if(!firstPhoto){
  ensureFeaturePhotos(feature).then(photos=>{
   if(activeFeature!==feature)return;
   if(photos[0]){panelImage.src=photos[0].url;panelImage.alt="Google Maps photo of "+feature.name;panelImage.classList.remove("no-photo");$("panelImageLabel").textContent="OPEN GOOGLE MAPS PHOTO GALLERY ↗"}
  }).catch(()=>{});
 }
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
 $("panelSource").href=googleMapsSearchUrl(feature);
 $("panelSource").textContent="Open this place in Google Maps ↗";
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
 return Array.isArray(feature._googlePhotos)?feature._googlePhotos:[];
}
function googleMapsSearchUrl(feature){
 const query=feature.googleMapsQuery||(feature.name+", "+feature.state+", India");
 return "https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(query);
}
async function getGooglePlacesLibrary(){
 const key=String(window.RAHA_GOOGLE_MAPS_API_KEY||"").trim();
 if(!key)throw new Error("Google Maps photo access is not configured yet. Add a restricted API key in assets/js/config.js.");
 if(!googlePlacesPromise){
  googlePlacesPromise=(async()=>{
   if(!window.google?.maps?.importLibrary){
    await new Promise((resolve,reject)=>{
     const existing=document.querySelector("script[data-raha-google-maps]");
     if(existing){existing.addEventListener("load",resolve,{once:true});existing.addEventListener("error",()=>reject(new Error("Google Maps could not load.")),{once:true});return}
     const script=document.createElement("script");
     script.dataset.rahaGoogleMaps="true";
     script.async=true;script.defer=true;
     script.src="https://maps.googleapis.com/maps/api/js?key="+encodeURIComponent(key)+"&loading=async&v=weekly";
     script.onload=resolve;
     script.onerror=()=>reject(new Error("Google Maps JavaScript API failed to load. Check the API key and enabled APIs."));
     document.head.appendChild(script);
    });
   }
   if(!window.google?.maps?.importLibrary)throw new Error("Google Maps Places library is unavailable.");
   const library=await window.google.maps.importLibrary("places");
   return library.Place;
  })().catch(error=>{googlePlacesPromise=null;throw error});
 }
 return googlePlacesPromise;
}
function normalizePlaceName(value){
 return String(value||"").toLowerCase().replace(/[^a-z0-9]+/g,"").replace(/nationalpark|wildlifesanctuary|biospherereserve|sanctuary|park|reserve/g,"");
}
async function ensureFeaturePhotos(feature){
 if(feature._googlePhotos?.length)return feature._googlePhotos;
 if(feature._googlePhotosPromise)return feature._googlePhotosPromise;
 feature._googlePhotosPromise=(async()=>{
  const Place=await getGooglePlacesLibrary();
  const query=feature.googleMapsQuery||(feature.name+", "+feature.state+", India");
  const request={
   textQuery:query,
   fields:["displayName","photos","googleMapsURI","location","formattedAddress"],
   locationBias:{center:{lat:feature.lat,lng:feature.lon},radius:50000},
   maxResultCount:5,
   language:"en",
   region:"in"
  };
  const result=await Place.searchByText(request);
  const places=result.places||[];
  if(!places.length)throw new Error("Google Maps did not return a matching place.");
  const wanted=normalizePlaceName(feature.name);
  const place=places.find(item=>{
   const found=normalizePlaceName(item.displayName);
   return found===wanted||found.includes(wanted)||wanted.includes(found);
  });
  if(!place)throw new Error("Google Maps returned results, but none matched this place closely enough.");
  const mapsUri=place.googleMapsURI||googleMapsSearchUrl(feature);
  const rawPhotos=Array.isArray(place.photos)?place.photos:[];
  const photos=rawPhotos.slice(0,10).map((photo,index)=>{
   let url="";
   try{url=photo.getURI({maxWidth:1200,maxHeight:900})||""}catch(error){}
   if(!url)return null;
   const authorAttributions=(photo.authorAttributions||[]).map(attribution=>({
    name:attribution.displayName||"Google Maps contributor",
    uri:attribution.uri||""
   }));
   return {
    url,index,
    displayName:place.displayName||feature.name,
    placeUri:mapsUri,
    authorAttributions,
    width:photo.widthPx||0,
    height:photo.heightPx||0
   };
  }).filter(Boolean);
  if(!photos.length)throw new Error("Google Maps has no photos available for this place.");
  // Google photo objects and URIs stay in memory for this page session only.
  feature._googlePhotos=photos;
  feature._googlePlaceUri=mapsUri;
  return photos;
 })().finally(()=>{delete feature._googlePhotosPromise});
 return feature._googlePhotosPromise;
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
  image.alt="Google Maps photo of "+(photo.displayName||feature.name);
  const ring=document.createElement("span");ring.className="photo-loading-ring";ring.setAttribute("aria-label","Loading photograph");
  const cue=document.createElement("span");cue.className="image-cue";cue.textContent="GOOGLE MAPS PHOTO ↗";
  button.append(image,ring,cue);
  let imageTimeout=setTimeout(()=>{
   if(!button.classList.contains("image-ready")&&!button.classList.contains("image-failed"))failed();
  },30000);
  const loaded=()=>{clearTimeout(imageTimeout);button.classList.add("image-ready");ring.remove()};
  const failed=()=>{clearTimeout(imageTimeout);button.classList.add("image-failed");ring.remove();image.remove();const badge=document.createElement("span");badge.className="photo-image-error";badge.textContent="PHOTO UNAVAILABLE";button.append(badge)};
  image.addEventListener("load",loaded,{once:true});
  image.addEventListener("error",failed,{once:true});
  if(image.complete&&image.naturalWidth>0)loaded();
  button.setAttribute("aria-label","Open Google Maps photo "+(index+1)+" for "+feature.name);
  button.onclick=()=>openImageViewer(feature,index);
 });
 const status=pair.querySelector(".photo-pair-status");
 const keyReady=Boolean(String(window.RAHA_GOOGLE_MAPS_API_KEY||"").trim());
 status.textContent=photos.length
  ? photos.length+" Google Maps photo"+(photos.length===1?"":"s")
  : keyReady?"No Google Maps photos found for this place":"Google Maps photo access is not connected yet.";
 pair.classList.toggle("has-photos",photos.length>0);
 pair.classList.toggle("single-photo",photos.length===1);
 pair.classList.toggle("no-google-key",!keyReady&&!photos.length);
 pair.classList.remove("photos-error","is-loading");
 const mapsLink=pair.querySelector(".google-maps-photos-link");
 mapsLink.href=googleMapsSearchUrl(feature);
 mapsLink.textContent="OPEN PLACE IN GOOGLE MAPS ↗";
}
function observePhotoPair(pair,feature){
 const mapsLink=pair.querySelector(".google-maps-photos-link");
 const status=pair.querySelector(".photo-pair-status");
 const keyReady=Boolean(String(window.RAHA_GOOGLE_MAPS_API_KEY||"").trim());
 if(!keyReady){
  pair.classList.add("no-google-key");
  pair.classList.remove("is-loading");
  status.textContent="Google Maps photo access is not connected yet.";
  mapsLink.textContent="OPEN THIS PLACE IN GOOGLE MAPS ↗";
  pair.dataset.photoRequest="blocked";
  return;
 }
 const loadPhotos=()=>{
  if(!photosAllowed||pair.dataset.photoRequest==="running"||pair.dataset.photoRequest==="done")return;
  pair.dataset.photoRequest="running";
  pair.classList.remove("no-google-key","photos-error");
  pair.classList.add("is-loading");
  status.textContent="Finding Google Maps photographs…";
  const buttons=[...pair.querySelectorAll(".feature-photo-choice")];
  buttons.forEach(beginPhotoSlotLoading);
  const timeout=new Promise((_,reject)=>setTimeout(()=>reject(new Error("Google Places photo search timed out.")),20000));
  Promise.race([ensureFeaturePhotos(feature),timeout])
   .then(photos=>{
    pair.dataset.photoRequest="done";
    if(!photos.length)throw new Error("No Google Maps photos are available for this place.");
    paintPhotoPair(pair,feature,photos);
   })
   .catch(error=>{
    pair.dataset.photoRequest="failed";
    pair.classList.remove("is-loading");
    buttons.forEach(button=>{button.replaceChildren();button.hidden=true});
    status.textContent="Google Maps photos could not be loaded. Check the Maps key, billing and Places API access.";
    status.title=error.message;
    mapsLink.textContent="VIEW THIS PLACE IN GOOGLE MAPS ↗";
    pair.classList.add("photos-error");
    console.warn("Google Maps photos not loaded for "+feature.name+":",error.message);
   });
 };
 pair._loadPhotos=loadPhotos;pair._feature=feature;
 if(photoObserver)photoObserver.observe(pair);
}
function enableBackgroundPhotoLoading(){
 photosAllowed=true;
 document.querySelectorAll(".feature-photo-pair").forEach(pair=>{
  const rect=pair.getBoundingClientRect();
  if(rect.top<window.innerHeight+300&&rect.bottom>-300){
   if(photoObserver)photoObserver.unobserve(pair);
   pair._loadPhotos?.();
  }else if(photoObserver)photoObserver.observe(pair);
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
 const photoPair=document.createElement("div");photoPair.className="feature-photo-pair no-google-key";
 const imageButtonA=document.createElement("button");imageButtonA.type="button";imageButtonA.className="feature-photo-choice";imageButtonA.hidden=true;
 const imageButtonB=document.createElement("button");imageButtonB.type="button";imageButtonB.className="feature-photo-choice";imageButtonB.hidden=true;
 const status=document.createElement("span");status.className="photo-pair-status";status.textContent=String(window.RAHA_GOOGLE_MAPS_API_KEY||"").trim()?"Google Maps photographs will load here.":"Google Maps photo access is not connected yet.";
 const mapsLink=document.createElement("a");mapsLink.className="google-maps-photos-link";mapsLink.href=googleMapsSearchUrl(feature);mapsLink.target="_blank";mapsLink.rel="noopener noreferrer";mapsLink.textContent="OPEN THIS PLACE IN GOOGLE MAPS ↗";
 photoPair.append(imageButtonA,imageButtonB,status,mapsLink);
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
function setGalleryPhoto(photo,index){
 if(!photo)return;
 const image=$("imageViewerImage");image.src=photo.url;image.alt="Google Maps photo of "+(photo.displayName||currentGalleryFeature.name);
 image.onerror=()=>{image.onerror=null;image.alt="Google Maps photo could not be loaded"};
 const credit=$("imageViewerCredit");credit.replaceChildren();
 const note=document.createElement("span");note.textContent="Photo from Google Maps Places · "+(photo.displayName||currentGalleryFeature.name)+". ";
 credit.append(note);
 (photo.authorAttributions||[]).forEach((author,i)=>{
  if(i)credit.append(document.createTextNode(" · "));
  const link=document.createElement("a");link.textContent=author.name;
  if(author.uri){link.href=author.uri;link.target="_blank";link.rel="noopener noreferrer"}
  credit.append(link);
 });
 $("imageViewerSource").href=photo.placeUri||googleMapsSearchUrl(currentGalleryFeature);
 $("imageViewerSource").textContent="Open place on Google Maps ↗";
 $("imageViewerSource").style.display="inline-flex";
 $("imageViewerLicense").style.display="none";
 $("galleryThumbnails").querySelectorAll("button").forEach((button,i)=>button.classList.toggle("active",i===index));
}
function renderGalleryThumbnails(){
 const tray=$("galleryThumbnails");tray.replaceChildren();
 currentGalleryImages.forEach((photo,index)=>{
  const button=document.createElement("button");button.type="button";button.className=index===0?"active":"";
  button.setAttribute("aria-label","View Google Maps photograph "+(index+1));
  const img=document.createElement("img");img.loading="lazy";img.src=photo.url;img.alt="Google Maps photo "+(index+1);
  img.onerror=()=>button.remove();
  button.append(img);button.addEventListener("click",()=>setGalleryPhoto(photo,index));tray.append(button);
 });
}
async function fetchGoogleMapsGallery(feature,requestId){
 try{
  const photos=await ensureFeaturePhotos(feature);
  if(requestId!==galleryRequestId)return;
  currentGalleryImages=photos;
  if(photos.length){
   setGalleryPhoto(photos[0],0);renderGalleryThumbnails();
   $("galleryStatus").textContent=photos.length+" Google Maps photos available. Select a thumbnail to view.";
  }else{
   $("galleryStatus").textContent="No Google Maps photos are available for this place.";
  }
 }catch(error){
  if(requestId!==galleryRequestId)return;
  $("galleryStatus").textContent=String(window.RAHA_GOOGLE_MAPS_API_KEY||"").trim()
   ?"Google Maps photo lookup failed. Open the place in Google Maps to view its photographs."
   :"Google Maps photo access is not configured. Add your restricted API key in assets/js/config.js, or open the place in Google Maps.";
  $("imageViewerSource").href=googleMapsSearchUrl(feature);
  $("imageViewerSource").textContent="View photos on Google Maps ↗";
  $("imageViewerSource").style.display="inline-flex";
  $("imageViewerLicense").style.display="none";
  $("imageViewerCredit").textContent="This site does not copy images from Google Maps pages. Photos are displayed through the official Places Photos API when a key is configured.";
 }
}
function openImageViewer(feature,index=0){
 lastFocusedElement=document.activeElement;currentGalleryFeature=feature;currentGalleryImages=featurePhotos(feature).slice();galleryRequestId++;
 const requestId=galleryRequestId;
 $("imageViewerRegion").textContent=(feature.type+" · "+feature.state).toUpperCase();
 $("imageViewerTitle").textContent=feature.name;
 $("imageViewerDescription").textContent=feature.summary;
 $("galleryThumbnails").replaceChildren();
 $("galleryStatus").textContent="Connecting to Google Maps Places…";
 $("imageViewerSource").href=googleMapsSearchUrl(feature);
 $("imageViewerSource").textContent="View photos on Google Maps ↗";
 $("imageViewerSource").style.display="inline-flex";
 $("imageViewerLicense").style.display="none";
 if(currentGalleryImages.length){
  setGalleryPhoto(currentGalleryImages[Math.min(index,currentGalleryImages.length-1)],Math.min(index,currentGalleryImages.length-1));
  renderGalleryThumbnails();
 }else{
  $("imageViewerImage").removeAttribute("src");
  $("imageViewerImage").alt="Google Maps photos have not loaded";
  $("imageViewerCredit").textContent="Google Maps photos are requested live and are not stored by this site.";
 }
 $("imageViewer").classList.add("open");$("imageViewer").setAttribute("aria-hidden","false");
 document.body.style.overflow="hidden";$("closeImageViewer").focus();
 if(!currentGalleryImages.length)fetchGoogleMapsGallery(feature,requestId);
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
function setLoaderProgress(value,message){
 loaderProgress=Math.max(loaderProgress,Math.min(100,Math.round(value)));
 const ring=$("loaderProgressRing"),label=$("loaderPercent");
 if(ring)ring.style.strokeDashoffset=String(307.876*(1-loaderProgress/100));
 if(label)label.textContent=loaderProgress+"%";
 if(message&&$("loaderStage"))$("loaderStage").textContent=message;
 window.RahaBoot?.setProgress?.(loaderProgress,message);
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
 $("goIndia").addEventListener("click",flyToIndia);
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
async function startExplorerMap(){
 try{
  setStatus("LOADING THE GEOGRAPHY EXPLORER…");
  await createGlobe("cesiumContainer",features,updatePanel);
  setVisibleFeatures(regionFeatures().map(x=>x.id));
  $("globeLoading").classList.add("hidden");
  setStatus("GLOBE READY · FIXED SCALE · ROTATION ENABLED");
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
 setupPhotoObserver();setupNavigation();setupTranslator();setupSound();setupControls();startCarousel();
 load();
}catch(error){
 console.error("Website boot failed:",error);
 showLoaderRecovery("The website encountered a startup error: "+error.message);
}
window.addEventListener("unhandledrejection",event=>{
 console.error("Unhandled startup error:",event.reason);
 if(!enteredSite)showLoaderRecovery("Startup error: "+(event.reason?.message||"The Earth could not finish loading."));
});
