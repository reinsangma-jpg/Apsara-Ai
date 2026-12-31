export async function createHeroGlobe(containerId){
  const element=document.getElementById(containerId);
  if(!element) return null;
  if(typeof window.Globe!=="function"){
    console.error("Globe.gl did not load from jsDelivr.");
    element.classList.add("globe-unavailable");
    element.innerHTML='<img src="./assets/images/earth-orbit.svg" alt="Earth illustration" class="hero-globe-fallback">';
    return {__earthReadyPromise:Promise.resolve(true),__fallback:true};
  }
  try{
    element.replaceChildren();
    const bounds=element.getBoundingClientRect();
    const width=Math.max(320,Math.round(bounds.width||element.clientWidth||640));
    const height=Math.max(320,Math.round(bounds.height||element.clientHeight||640));
    const world=new window.Globe(element,{
      rendererConfig:{alpha:true,antialias:true,powerPreference:"high-performance"},
      waitForGlobeReady:true,
      animateIn:true
    });
    let readyResolve;
    world.__earthReadyPromise=new Promise(resolve=>{readyResolve=resolve});
    let readyTimer=setTimeout(()=>readyResolve(false),22000);
    world.onGlobeReady(()=>{
      if(readyTimer){clearTimeout(readyTimer);readyTimer=null}
      world.__earthReady=true;
      readyResolve(true);
    });
    world
      .width(width)
      .height(height)
      .backgroundColor("rgba(0,0,0,0)")
      .globeImageUrl("https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-blue-marble.jpg")
      .bumpImageUrl("https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-topology.png")
      .showAtmosphere(true)
      .atmosphereColor("#65d9f3")
      .atmosphereAltitude(0.16)
      .showGraticules(true)
      .pointOfView({lat:22,lng:78,altitude:2.35},0);
    const controls=world.controls();
    controls.enableRotate=true;
    controls.enableZoom=false;
    controls.enablePan=false;
    controls.enableDamping=true;
    controls.dampingFactor=0.075;
    controls.autoRotate=true;
    controls.autoRotateSpeed=0.32;
    element._heroGlobe=world;
    world.__earthElement=element;
    const resize=()=>{
      const rect=element.getBoundingClientRect();
      if(rect.width>0&&rect.height>0)world.width(Math.round(rect.width)).height(Math.round(rect.height));
    };
    if("ResizeObserver" in window){
      const observer=new ResizeObserver(resize);
      observer.observe(element);
      element._heroGlobeResizeObserver=observer;
    }else{
      window.addEventListener("resize",resize,{passive:true});
    }
    resize();
    return world;
  }catch(error){
    console.error("Homepage 3D Earth could not initialise:",error);
    element.classList.add("globe-unavailable");
    element.innerHTML='<img src="./assets/images/earth-orbit.svg" alt="Earth illustration" class="hero-globe-fallback">';
    return {__earthReadyPromise:Promise.resolve(true),__fallback:true,error};
  }
}

export function waitForEarthReady(hero,onProgress=()=>{},timeoutMs=24000){
  if(!hero)return Promise.resolve(false);
  if(hero.__fallback)return Promise.resolve(true);
  if(hero.__earthReady)return Promise.resolve(true);
  if(!hero.__earthReadyPromise)return Promise.resolve(false);
  onProgress(32,"Rendering the 3D Earth…");
  const showTextureFallback=()=>{
    const element=hero.__earthElement;
    if(!element||element.querySelector(".hero-globe-fallback"))return;
    console.warn("Homepage Earth texture did not finish loading; showing the local fallback artwork.");
    const image=document.createElement("img");
    image.className="hero-globe-fallback";
    image.src="./assets/images/earth-orbit.svg";
    image.alt="Earth illustration fallback";
    element.classList.add("globe-unavailable");
    element.replaceChildren(image);
  };
  return Promise.race([
    hero.__earthReadyPromise.then(Boolean),
    new Promise(resolve=>setTimeout(()=>resolve(false),timeoutMs))
  ]).then(ready=>{
    if(!ready){
      showTextureFallback();
      onProgress(96,"Using the local Earth fallback. Opening the wall magazine…");
      return true;
    }
    onProgress(96,"3D Earth is ready. Opening the wall magazine…");
    return true;
  });
}



let viewer=null;
let mapFeatures=[];
let mapOnSelect=null;
let markerEntities=new Map();
let selectedId=null;
let stateLabelsEnabled=true;
let riversEnabled=true;
let riverNamesEnabled=true;
let riverLineLayer=null;
let riverNameLayer=null;
let boundariesEnabled=true;
let stateBoundaryLayer=null;
let nationalBoundaryLayer=null;
let stateLabelLayer=null;
let activeTileLayer=null;
let activeImageryKind="satellite";
let tileFailureCount=0;
let mapFallbackActive=false;

const imageryOptions={
 satellite:{
  url:"https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  attribution:"Imagery: Esri, Vantor, Earthstar Geographics and the GIS User Community",
  label:"Satellite imagery · Esri World Imagery",
  maxZoom:19
 },
 standard:{
  url:"https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution:"© OpenStreetMap contributors",
  label:"Map data · OpenStreetMap",
  maxZoom:19
 },
 topographic:{
  url:"https://tile.opentopomap.org/{z}/{x}/{y}.png",
  attribution:"© OpenTopoMap contributors",
  label:"Topographic map · OpenTopoMap",
  maxZoom:17
 }
};

function escapeHtml(value){
 return String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}
function mapStatus(message){
 const status=document.getElementById("mapStatus");
 if(status)status.textContent=message;
}
function setMapAttribution(message){
 const attribution=document.getElementById("mapAttribution");
 if(attribution)attribution.textContent=message;
}
function syncRiverOverlayVisibility(){
 if(!viewer)return;
 const allowed=activeImageryKind!=="standard";
 const showRivers=allowed&&riversEnabled;
 const showNames=allowed&&riverNamesEnabled;
 if(riverLineLayer){
  if(showRivers&&!viewer.hasLayer(riverLineLayer))riverLineLayer.addTo(viewer);
  if(!showRivers&&viewer.hasLayer(riverLineLayer))viewer.removeLayer(riverLineLayer);
 }
 if(riverNameLayer){
  if(showNames&&!viewer.hasLayer(riverNameLayer))riverNameLayer.addTo(viewer);
  if(!showNames&&viewer.hasLayer(riverNameLayer))viewer.removeLayer(riverNameLayer);
 }
}
function applyTileLayer(kind){
 if(!viewer)throw new Error("The map is not ready yet.");
 const L=window.L;
 const option=imageryOptions[kind];
 if(!option)throw new Error("That imagery layer is not supported.");
 if(activeTileLayer)viewer.removeLayer(activeTileLayer);
 activeImageryKind=kind;tileFailureCount=0;mapFallbackActive=false;
 const layer=L.tileLayer(option.url,{
  attribution:option.attribution,
  maxZoom:option.maxZoom,
  crossOrigin:true,
  updateWhenIdle:true,
  keepBuffer:3,
  detectRetina:false
 });
 activeTileLayer=layer;
 layer.on("tileerror",()=>{
  if(activeTileLayer!==layer||activeImageryKind!==kind)return;
  tileFailureCount++;
  if(activeTileLayer===layer&&activeImageryKind===kind&&tileFailureCount>=5&&kind!=="standard"&&!mapFallbackActive){
   mapFallbackActive=true;
   mapStatus("SATELLITE TILES UNAVAILABLE · SWITCHING TO OPENSTREETMAP");
   setMapAttribution("Fallback imagery · © OpenStreetMap contributors");
   applyTileLayer("standard");
  }
 });
 layer.addTo(viewer);
 syncRiverOverlayVisibility();
 setMapAttribution(option.label);
 viewer.invalidateSize({pan:false});
 return mapFallbackActive?"Fallback imagery · OpenStreetMap":option.label;
}
function makeStateLabel(feature){
 const icon=window.L.divIcon({
  className:"state-label-divicon",
  html:'<span>'+escapeHtml(feature.name)+'</span>',
  iconSize:null,
  iconAnchor:[0,0]
 });
 return window.L.marker([feature.lat,feature.lon],{
  icon,
  interactive:false,
  keyboard:false,
  zIndexOffset:900
 });
}
function updateStateLabelVisibility(){
 if(!viewer||!stateLabelLayer)return;
 const zoom=viewer.getZoom();
 const shouldShow=stateLabelsEnabled&&zoom>=4&&zoom<=8;
 if(shouldShow&&!viewer.hasLayer(stateLabelLayer))stateLabelLayer.addTo(viewer);
 if(!shouldShow&&viewer.hasLayer(stateLabelLayer))viewer.removeLayer(stateLabelLayer);
}
async function loadRiverNetwork(onSelect=mapOnSelect){
 if(!viewer)return;
 const response=await fetch("./data/india-major-rivers.geojson",{cache:"force-cache"});
 if(!response.ok)throw new Error("River network data unavailable ("+response.status+").");
 const data=await response.json();
 const L=window.L;
 riverLineLayer=L.geoJSON(data,{
  style:()=>({color:"#061b32",weight:6,opacity:.78,lineCap:"round",lineJoin:"round"}),
  onEachFeature:(feature,layer)=>{
   layer.setStyle({color:"#168dff",weight:3.25,opacity:.98,lineCap:"round",lineJoin:"round"});
   const riverName=feature.properties?.name||"River";
   layer.bindTooltip(escapeHtml(riverName),{sticky:true,opacity:.98,className:"river-map-tooltip"});
   layer.on("click",async()=>{
    try{
     const response=await fetch("./data/river-guides.json",{cache:"force-cache"});
     const guides=response.ok?await response.json():{rivers:{}};
     const guide=guides.rivers?.[riverName]||{summary:riverName+" river corridor.",description:riverName+" is part of India's connected river network. Its basin links catchments, floodplains, wetlands and communities."};
     const center=layer.getBounds().getCenter();
     onSelect?.({id:"river-"+riverName.toLowerCase().replace(/[^a-z0-9]+/g,"-"),name:riverName+" River",type:"River",state:"India",region:"India",district:"River basin",lat:center.lat,lon:center.lng,summary:guide.summary,description:guide.description,images:[]});
    }catch(error){console.warn("River guide could not be opened:",error)}
   });
  },
  interactive:true
 });
 const labels=(data.features||[]).filter(feature=>Array.isArray(feature.properties?.labelCoordinates));
 riverNameLayer=L.layerGroup(labels.map(feature=>{
  const name=escapeHtml(feature.properties.name);
  const icon=L.divIcon({className:"river-name-divicon",html:'<span>'+name+'</span>',iconSize:null,iconAnchor:[0,0]});
  return L.marker(feature.properties.labelCoordinates.slice(),{icon,interactive:false,keyboard:false,zIndexOffset:1200});
 }));
 if(riversEnabled)riverLineLayer.addTo(viewer);
 if(riverNamesEnabled)riverNameLayer.addTo(viewer);
}
async function loadAdministrativeBoundaries(){
 if(!viewer)return;
 const L=window.L;
 const [statesResponse,nationalResponse]=await Promise.all([
  fetch("./data/india-state-ut-boundaries.geojson",{cache:"force-cache"}),
  fetch("./data/india-national-boundary.geojson",{cache:"force-cache"})
 ]);
 if(!statesResponse.ok)throw new Error("State boundary data unavailable ("+statesResponse.status+").");
 if(!nationalResponse.ok)throw new Error("National boundary data unavailable ("+nationalResponse.status+").");
 const [states,national]=await Promise.all([statesResponse.json(),nationalResponse.json()]);
 stateBoundaryLayer=L.geoJSON(states,{
  style:()=>({color:"#ff4658",weight:1.55,opacity:.96,fill:false}),
  interactive:false
 });
 nationalBoundaryLayer=L.geoJSON(national,{
  style:()=>({color:"#ffd278",weight:2.6,opacity:.98,fill:false}),
  interactive:false
 });
 if(boundariesEnabled){
  nationalBoundaryLayer.addTo(viewer);
  stateBoundaryLayer.addTo(viewer);
 }
}
function addFeatureMarkers(features,onSelect){
 const L=window.L;
 markerEntities.clear();
 stateLabelLayer=L.layerGroup();
 features.forEach(feature=>{
  if(!Number.isFinite(feature.lat)||!Number.isFinite(feature.lon))return;
  if(feature.type==="State"){
   const marker=makeStateLabel(feature);
   stateLabelLayer.addLayer(marker);
   marker.featureData=feature;
   markerEntities.set(feature.id,marker);
   return;
  }
  const markerColor=feature.type==="National Park"?"#20b65a":feature.type==="Wildlife Sanctuary"?"#000000":feature.type==="Biosphere Reserve"?"#8d72d6":feature.type==="Biodiversity Hotspot"?"#d6a62b":feature.type==="Tiger Reserve"?"#ec4899":feature.state==="Assam"?"#75e0b3":"#f2c66f";
  const isTigerReserve=feature.type==="Tiger Reserve";
  const marker=L.circleMarker([feature.lat,feature.lon],{
   radius:isTigerReserve?8.2:(feature.state==="Assam"?5.8:4.8),
   color:feature.type==="Wildlife Sanctuary"?"#000000":isTigerReserve?"#ec4899":"#f7ffff",
   weight:isTigerReserve?2.2:1.4,
   fillColor:markerColor,
   fillOpacity:.96
  });
  marker.featureData=feature;
  marker.bindTooltip(escapeHtml(feature.name),{
   direction:"top",offset:[0,-7],opacity:.96,className:"place-map-tooltip"
  });
  marker.on("click",()=>selectFeature(feature.id,onSelect));
  markerEntities.set(feature.id,marker);
  marker.addTo(viewer);
 });
}
export async function createGlobe(containerId,features,onSelect){
 if(!window.L)throw new Error("Leaflet map library did not load. Refresh the page or check the CDN connection.");
 const L=window.L;
 const container=document.getElementById(containerId);
 if(!container)throw new Error("The geography map container is missing.");
 mapFeatures=features;mapOnSelect=onSelect;
 if(viewer){viewer.remove();viewer=null}
 container.classList.add("leaflet-map-active");
 viewer=L.map(container,{
  zoomControl:false,
  scrollWheelZoom:true,
  touchZoom:true,
  doubleClickZoom:true,
  dragging:true,
  boxZoom:true,
  keyboard:true,
  zoomSnap:.5,
  zoomDelta:.5,
  minZoom:3,
  maxZoom:18,
  preferCanvas:true,
  attributionControl:true
 });
 viewer.setView([22.5,79],5);
 // Zoom is provided by the custom +/− controls and mouse-wheel / touch gestures.
 viewer.on("zoomend",updateStateLabelVisibility);
 await applyTileLayer("satellite");
 addFeatureMarkers(features,onSelect);
 try{
  await loadAdministrativeBoundaries();
 }catch(error){
  console.warn("Boundary overlays could not be loaded:",error);
  mapStatus("MAP READY · BOUNDARY DATA UNAVAILABLE");
 }
 try{await loadRiverNetwork()}catch(error){console.warn("River overlays could not be loaded:",error)}
 setTimeout(()=>{if(viewer)viewer.invalidateSize({pan:false})},120);
 setTimeout(()=>{if(viewer)viewer.invalidateSize({pan:false})},700);
 updateStateLabelVisibility();
 return viewer;
}

export async function setImagery(kind){
 return applyTileLayer(kind);
}
export function setBoundaries(enabled){
 boundariesEnabled=Boolean(enabled);
 setNationalBoundaries(enabled);
 setStateBoundaries(enabled);
 return boundariesEnabled;
}
export function setNationalBoundaries(enabled){
 const layer=nationalBoundaryLayer;
 if(!viewer||!layer)return Boolean(enabled);
 if(enabled&&!viewer.hasLayer(layer))layer.addTo(viewer);
 if(!enabled&&viewer.hasLayer(layer))viewer.removeLayer(layer);
 return Boolean(enabled);
}
export function setStateBoundaries(enabled){
 const layer=stateBoundaryLayer;
 if(!viewer||!layer)return Boolean(enabled);
 if(enabled&&!viewer.hasLayer(layer))layer.addTo(viewer);
 if(!enabled&&viewer.hasLayer(layer))viewer.removeLayer(layer);
 return Boolean(enabled);
}
export function setRivers(enabled){
 riversEnabled=Boolean(enabled);
 syncRiverOverlayVisibility();
 return riversEnabled&&activeImageryKind!=="standard";
}
export function setRiverNames(enabled){
 riverNamesEnabled=Boolean(enabled);
 syncRiverOverlayVisibility();
 return riverNamesEnabled&&activeImageryKind!=="standard";
}
export function setStateLabels(enabled){
 stateLabelsEnabled=Boolean(enabled);
 updateStateLabelVisibility();
}
export function flyTo(lat,lon,zoom=9){
 if(!viewer)return;
 viewer.flyTo([lat,lon],zoom,{animate:true,duration:.85});
}
export function selectFeature(id,onSelect=mapOnSelect){
 const marker=markerEntities.get(id);
 if(!marker||!viewer)return;
 const feature=marker.featureData;
 selectedId=id;
 if(feature.type==="State"){
  flyTo(feature.lat,feature.lon,7);
 }else{
  flyTo(feature.lat,feature.lon,10);
 }
 if(typeof onSelect==="function")onSelect(feature);
}
export function setVisibleFeatures(ids){
 if(!viewer)return;
 const visible=new Set(ids);
 markerEntities.forEach((marker,id)=>{
  const feature=marker.featureData;
  if(feature.type==="State"){
   if(!visible.has(id)&&stateLabelLayer&&stateLabelLayer.hasLayer(marker))stateLabelLayer.removeLayer(marker);
   if(visible.has(id)&&stateLabelsEnabled&&stateLabelLayer&&!stateLabelLayer.hasLayer(marker))stateLabelLayer.addLayer(marker);
   return;
  }
  if(visible.has(id)&&!viewer.hasLayer(marker))marker.addTo(viewer);
  if(!visible.has(id)&&viewer.hasLayer(marker))viewer.removeLayer(marker);
  if(!visible.has(id)&&selectedId===id)selectedId=null;
 });
 updateStateLabelVisibility();
}
export function resetGlobe(){
 if(!viewer)return;
 selectedId=null;
 viewer.flyTo([22.5,79],5,{animate:true,duration:.9});
}
export function zoomIn(){if(viewer)viewer.zoomIn(.75,{animate:true})}
export function zoomOut(){if(viewer)viewer.zoomOut(.75,{animate:true})}
export function flyToIndia(){if(viewer)viewer.flyTo([22.5,79],5,{animate:true,duration:.9})}
export function flyToAssam(){if(viewer)viewer.flyTo([26.2,92.8],7.5,{animate:true,duration:.9})}
export function flyToNortheast(){if(viewer)viewer.flyTo([26.4,93.2],6.5,{animate:true,duration:.9})}
export function getViewer(){return viewer}
