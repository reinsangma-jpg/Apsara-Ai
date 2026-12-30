import {createGlobe,setImagery,selectFeature,resetGlobe,zoomIn,zoomOut,flyToIndia,getViewer} from "./globe.js";

const $=id=>document.getElementById(id);
let features=[];
let activeFeature=null;
let slideIndex=0;
let slideTimer=null;

const slides=[
  ["GEOGRAPHICAL INTELLIGENCE · 01","Explore India's diverse mountain ecosystems.","From Himalayan ranges to the highlands of Northeast India."],
  ["GEOGRAPHICAL INTELLIGENCE · 02","Discover extraordinary forest biodiversity.","Explore tropical rainforests, subtropical forests and riverine habitats."],
  ["GEOGRAPHICAL INTELLIGENCE · 03","Understand rivers, wetlands and floodplains.","Follow the Brahmaputra basin and the wetlands that sustain life."],
  ["GEOGRAPHICAL INTELLIGENCE · 04","Read the Earth through satellite imagery.","Remote sensing reveals patterns of land and environmental change."]
];

function setStatus(text){$("mapStatus").textContent=text}
function safeText(value){return String(value??"")}
function filteredFeatures(){
  const state=$("stateFilter").value;
  const type=$("typeFilter").value;
  return features.filter(item=>(state==="all"||item.state===state)&&(type==="all"||item.type===type));
}
function updatePanel(feature){
  activeFeature=feature;
  $("panelType").textContent=feature.type+" · "+feature.state;
  $("panelName").textContent=feature.name;
  $("panelSummary").textContent=feature.summary;
  $("panelFacts").replaceChildren();
  const facts=[["STATE",feature.state],["DISTRICT / AREA",feature.district||"Not supplied"],["LATITUDE",feature.lat.toFixed(3)+"° N"],["LONGITUDE",feature.lon.toFixed(3)+"° E"]];
  facts.forEach(([label,value])=>{
    const box=document.createElement("div");box.className="panel-fact";
    const small=document.createElement("small");small.textContent=label;
    const strong=document.createElement("strong");strong.textContent=value;
    box.append(small,strong);$("panelFacts").append(box);
  });
  $("panelSource").href=feature.officialUrl||"https://forest.assam.gov.in/";
  $("placePanel").classList.add("open");
  $("placePanel").setAttribute("aria-hidden","false");
  document.querySelectorAll(".location-item").forEach(button=>button.classList.toggle("active",button.dataset.id===feature.id));
}
function closePanel(){
  $("placePanel").classList.remove("open");
  $("placePanel").setAttribute("aria-hidden","true");
  activeFeature=null;
  document.querySelectorAll(".location-item").forEach(button=>button.classList.remove("active"));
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
  const candidates=filteredFeatures();
  const shown=$("typeFilter").value==="State"?candidates:candidates.filter(item=>item.type!=="State");
  $("featureCount").textContent=String(shown.length).padStart(2,"0");
  $("locationList").replaceChildren();
  shown.forEach(feature=>$("locationList").append(makeLocationButton(feature)));
}
function makeFeatureCard(feature){
  const button=document.createElement("button");button.type="button";button.className="feature-card";
  const top=document.createElement("div");top.className="feature-card-top";
  const tag=document.createElement("span");tag.className="feature-tag";tag.textContent=feature.type;
  const arrow=document.createElement("span");arrow.className="feature-arrow";arrow.textContent="↗";
  top.append(tag,arrow);
  const title=document.createElement("h3");title.textContent=feature.name;
  const summary=document.createElement("p");summary.textContent=feature.summary;
  const meta=document.createElement("div");meta.className="feature-meta";
  const district=document.createElement("span");district.textContent=feature.district||feature.state;
  const locate=document.createElement("span");locate.textContent="LOCATE ON GLOBE";
  meta.append(district,locate);button.append(top,title,summary,meta);
  button.addEventListener("click",()=>{
    selectFeature(feature.id,updatePanel);
    $("explorer").scrollIntoView({behavior:reducedMotion()?"auto":"smooth"});
  });
  return button;
}
function renderCards(){
  const assam=features.filter(item=>item.state==="Assam"&&item.type!=="State");
  const northeast=features.filter(item=>item.region==="Northeast India"&&item.state!=="Assam"&&item.type!=="State");
  $("assamGrid").replaceChildren(...assam.map(makeFeatureCard));
  $("northeastGrid").replaceChildren(...northeast.map(makeFeatureCard));
}
function renderStates(){
  const states=features.filter(item=>item.type==="State"&&item.region==="Northeast India");
  const grid=$("stateGrid");grid.replaceChildren();
  states.forEach((state,index)=>{
    const button=document.createElement("button");button.className="state-chip";button.type="button";
    const abbreviation=state.abbreviation||String(index+1).padStart(2,"0");
    const b=document.createElement("b");b.textContent=abbreviation;
    const span=document.createElement("span");span.textContent=state.name;
    button.append(b,span);
    button.addEventListener("click",()=>{
      $("stateFilter").value=state.name;
      $("typeFilter").value="all";
      renderLocationList();
      selectFeature(state.id,updatePanel);
      grid.querySelectorAll("button").forEach(el=>el.classList.toggle("active",el===button));
      $("explorer").scrollIntoView({behavior:reducedMotion()?"auto":"smooth"});
    });
    grid.append(button);
  });
}
function searchLocations(query){
  const value=query.trim().toLocaleLowerCase();
  if(!value)return [];
  return features.filter(item=>(item.name+" "+item.state+" "+item.type+" "+(item.district||"")+" "+(item.summary||"")).toLocaleLowerCase().includes(value)).slice(0,8);
}
function renderSearch(){
  const box=$("searchResults");
  const matches=searchLocations($("locationSearch").value);
  box.replaceChildren();
  if(!matches.length){box.classList.remove("open");return}
  matches.forEach(feature=>{
    const button=document.createElement("button");button.type="button";
    button.textContent=feature.name;
    const small=document.createElement("small");small.textContent=feature.type+" · "+feature.state;
    button.append(small);
    button.addEventListener("click",()=>{
      $("locationSearch").value=feature.name;box.classList.remove("open");
      $("stateFilter").value="all";$("typeFilter").value="all";
      renderLocationList();selectFeature(feature.id,updatePanel);
    });
    box.append(button);
  });
  box.classList.add("open");
}
function setSlide(index){
  slideIndex=index;const slide=slides[index];
  $("slideKicker").textContent=slide[0];$("slideTitle").textContent=slide[1];$("slideBody").textContent=slide[2];
  $("slideDots").querySelectorAll("button").forEach((button,i)=>button.classList.toggle("active",i===index));
}
function startCarousel(){
  if(slideTimer)clearInterval(slideTimer);
  if(!window.matchMedia("(prefers-reduced-motion: reduce)").matches){
    slideTimer=setInterval(()=>setSlide((slideIndex+1)%slides.length),3500);
  }
}
function reducedMotion(){return window.matchMedia("(prefers-reduced-motion: reduce)").matches}
function setupNavigation(){
  const menu=$("mobileNav"),button=$("menuButton");
  const close=()=>{menu.classList.remove("open");menu.setAttribute("aria-hidden","true");button.setAttribute("aria-expanded","false")};
  button.addEventListener("click",()=>{menu.classList.add("open");menu.setAttribute("aria-hidden","false");button.setAttribute("aria-expanded","true")});
  $("closeMenu").addEventListener("click",close);
  menu.querySelectorAll("a").forEach(link=>link.addEventListener("click",close));
  $("headerSearchBtn").addEventListener("click",()=>{$("explorer").scrollIntoView({behavior:reducedMotion()?"auto":"smooth"});setTimeout(()=>$("locationSearch").focus(),350)});
}
function setupControls(){
  $("stateFilter").addEventListener("change",()=>{renderLocationList();closePanel()});
  $("typeFilter").addEventListener("change",()=>{renderLocationList();closePanel()});
  $("locationSearch").addEventListener("input",renderSearch);
  $("locationSearch").addEventListener("keydown",event=>{
    if(event.key==="Enter"){const first=$("searchResults").querySelector("button");if(first)first.click()}
    if(event.key==="Escape")$("searchResults").classList.remove("open");
  });
  $("clearSearch").addEventListener("click",()=>{$("locationSearch").value="";$("searchResults").classList.remove("open");$("locationSearch").focus()});
  document.addEventListener("click",event=>{if(!event.target.closest(".search-wrap"))$("searchResults").classList.remove("open")});
  $("closePanel").addEventListener("click",closePanel);
  $("resetView").addEventListener("click",()=>{resetGlobe();closePanel()});
  $("zoomIn").addEventListener("click",zoomIn);$("zoomOut").addEventListener("click",zoomOut);$("goIndia").addEventListener("click",flyToIndia);
  $("mapFullscreen").addEventListener("click",toggleFullscreen);
  $("headerFullscreenBtn").addEventListener("click",()=>{ $("explorer").scrollIntoView({behavior:reducedMotion()?"auto":"smooth"});setTimeout(toggleFullscreen,350)});
  document.querySelectorAll("[data-imagery]").forEach(button=>button.addEventListener("click",async()=>{
    document.querySelectorAll("[data-imagery]").forEach(item=>item.classList.remove("active"));
    button.classList.add("active");button.disabled=true;
    try{$("mapAttribution").textContent=await setImagery(button.dataset.imagery);setStatus("GLOBE READY · "+button.dataset.imagery.toUpperCase())}
    catch(error){setStatus("IMAGERY ERROR");$("mapAttribution").textContent=error.message}
    finally{button.disabled=false}
  }));
  $("slideDots").querySelectorAll("button").forEach((button,index)=>button.addEventListener("click",()=>{setSlide(index);startCarousel()}));
}
async function toggleFullscreen(){
  const element=$("explorerShell");
  try{
    if(!document.fullscreenElement)await element.requestFullscreen();
    else await document.exitFullscreen();
  }catch(error){setStatus("FULLSCREEN NOT SUPPORTED ON THIS DEVICE")}
}
async function load(){
  try{
    const response=await fetch("./data/locations.json",{cache:"no-cache"});
    if(!response.ok)throw new Error("Location data could not be loaded ("+response.status+").");
    const payload=await response.json();
    if(!Array.isArray(payload.features)||!payload.features.length)throw new Error("The location directory is empty.");
    features=payload.features;
    renderStates();renderCards();renderLocationList();
    await createGlobe("cesiumContainer",features,updatePanel);
    $("globeLoading").classList.add("hidden");
    setStatus("GLOBE READY · SATELLITE IMAGERY");
  }catch(error){
    console.error(error);$("globeLoading").classList.add("hidden");
    $("globeError").hidden=false;setStatus("GLOBE UNAVAILABLE");
    $("globeError").querySelector("p").textContent=error.message+" Please refresh after checking your connection.";
  }
}
setupNavigation();setupControls();startCarousel();load();
