let viewer=null;
let markerEntities=new Map();
let selectedId=null;
let stateLabelsEnabled=true;
let boundariesEnabled=true;
let boundarySources=[];
let boundaryEntities=[];

const imageryOptions={
  satellite:{
    url:"https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    credit:"Esri World Imagery",
    label:"Imagery: Esri World Imagery"
  },
  standard:{
    url:"https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    credit:"© OpenStreetMap contributors",
    label:"Map data: © OpenStreetMap contributors"
  },
  topographic:{
    url:"https://tile.opentopomap.org/{z}/{x}/{y}.png",
    credit:"© OpenTopoMap contributors",
    label:"Map data: © OpenTopoMap contributors"
  }
};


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

export async function createGlobe(containerId, features, onSelect){
  if(!window.Cesium) throw new Error("CesiumJS did not load. Check the CDN connection.");
  const C=window.Cesium;
  viewer=new C.Viewer(containerId,{
    animation:false,timeline:false,baseLayerPicker:false,geocoder:false,
    homeButton:false,sceneModePicker:false,navigationHelpButton:false,
    fullscreenButton:false,infoBox:false,selectionIndicator:false,
    baseLayer:false,terrainProvider:new C.EllipsoidTerrainProvider(),
    requestRenderMode:false,shadows:false,shouldAnimate:false,
    skyAtmosphere:false,showRenderLoopErrors:false
  });
  viewer.scene.renderError?.addEventListener((scene,error)=>{
    console.error("Geography globe render error:",error);
    const status=document.getElementById("mapStatus");
    if(status)status.textContent="MAP RENDER ERROR · "+(error?.message||"check browser graphics support").slice(0,100);
  });
  viewer.scene.globe.baseColor=C.Color.fromCssColorString("#071b2e");
  viewer.scene.globe.enableLighting=false;
  viewer.scene.globe.show=true;
  // The Viewer already disabled skyAtmosphere in its constructor. Do not assign false here: Cesium expects a SkyAtmosphere instance or undefined.
  viewer.scene.backgroundColor=C.Color.fromCssColorString("#04101d");
  const cameraControls=viewer.scene.screenSpaceCameraController;
  cameraControls.enableRotate=true;
  cameraControls.enableZoom=true;       // Mouse wheel and touch-pinch zoom.
  cameraControls.enableTranslate=true;  // Right-drag / two-finger pan.
  cameraControls.enableTilt=true;       // Right-drag tilt in 3D satellite mode.
  cameraControls.enableLook=false;
  cameraControls.minimumZoomDistance=120000;
  cameraControls.maximumZoomDistance=18000000;
  cameraControls.zoomFactor=2.0;
  cameraControls.inertiaZoom=0.78;
  cameraControls.inertiaTranslate=0.82;
  await setImagery("satellite");
  markerEntities.clear();
  features.forEach(feature=>{
    if(!Number.isFinite(feature.lat)||!Number.isFinite(feature.lon)) return;
    const entity=viewer.entities.add({
      id:feature.id,
      name:feature.name,
      position:C.Cartesian3.fromDegrees(feature.lon,feature.lat),
      point:{
        pixelSize:feature.type==="State"?1:10,
        color:C.Color.fromCssColorString(feature.type==="State"?"#68c6e8":feature.state==="Assam"?"#78dfa7":"#f0ca75"),
        outlineColor:C.Color.WHITE,outlineWidth:2,
        heightReference:C.HeightReference.CLAMP_TO_GROUND,
        show:feature.type!=="State"
      },
      label:{
        text:feature.name,font:"11px Inter, sans-serif",
        fillColor:C.Color.WHITE,outlineColor:C.Color.fromCssColorString("#071522"),outlineWidth:4,
        style:C.LabelStyle.FILL_AND_OUTLINE,
        show:feature.type==="State",showBackground:feature.type==="State",
        backgroundColor:C.Color.fromCssColorString("#061624").withAlpha(.78),
        backgroundPadding:new C.Cartesian2(6,4),
        verticalOrigin:C.VerticalOrigin.CENTER,
        pixelOffset:new C.Cartesian2(0,0),
        scaleByDistance:new C.NearFarScalar(1500000,1.15,10000000,.82),
        disableDepthTestDistance:Number.POSITIVE_INFINITY
      }
    });
    entity.featureData=feature;
    markerEntities.set(feature.id,entity);
  });
  viewer.screenSpaceEventHandler.removeInputAction(C.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);
  viewer.screenSpaceEventHandler.setInputAction(event=>{
    const picked=viewer.scene.pick(event.position);
    if(picked&&picked.id&&picked.id.featureData){
      selectFeature(picked.id.featureData.id,onSelect);
    }
  },C.ScreenSpaceEventType.LEFT_CLICK);
  // Keep a consistent India-scale view; boundary lines are added before the loader closes.
  viewer.camera.changed.addEventListener(updateStateLabelVisibility);
  flyTo(22.5,79);
  updateStateLabelVisibility();
  loadAdministrativeBoundaries().catch(error=>console.warn("Boundary loading did not complete:",error));
  return viewer;
}

function updateStateLabelVisibility(){
  if(!viewer)return;
  const height=viewer.camera.positionCartographic.height;
  const show=stateLabelsEnabled&&height<14000000;
  markerEntities.forEach(entity=>{
    if(entity.featureData.type==="State")entity.label.show=show&&entity.show;
  });
}
function featureProperty(entity,keys,C){
  const props=entity.properties;
  for(const key of keys){
    const value=props?.[key];
    if(value===undefined||value===null)continue;
    const resolved=typeof value.getValue==="function"?value.getValue(C.JulianDate.now()):value;
    if(resolved!==undefined&&resolved!==null&&String(resolved).trim())return String(resolved).trim();
  }
  return "";
}
function addBoundaryHierarchy(hierarchy,color,width,C){
  if(!hierarchy)return;
  if(Array.isArray(hierarchy.positions)&&hierarchy.positions.length>1){
    const line=viewer.entities.add({
      polyline:{
        positions:hierarchy.positions,
        clampToGround:true,
        arcType:C.ArcType.GEODESIC,
        width,
        material:color,
        zIndex:100
      }
    });
    line.show=boundariesEnabled;
    boundaryEntities.push(line);
  }
  (hierarchy.holes||[]).forEach(hole=>addBoundaryHierarchy(hole,color,width,C));
}
async function loadAdministrativeBoundaries(){
  if(!viewer)return;
  const C=window.Cesium;
  const sources=[
    {url:"./data/india-state-ut-boundaries.geojson",kind:"states"},
    {url:"https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson",kind:"countries"}
  ];
  for(const source of sources){
    try{
      const ds=await C.GeoJsonDataSource.load(source.url,{
        clampToGround:true,
        stroke:C.Color.WHITE,
        strokeWidth:1,
        fill:C.Color.TRANSPARENT
      });
      const lineColor=C.Color.fromCssColorString(source.kind==="states"?"#79e6f2":"#ffd77a");
      for(const entity of ds.entities.values){
        if(!entity.polygon)continue;
        if(source.kind==="countries"){
          const country=featureProperty(entity,["ADMIN","NAME","NAME_EN","name"],C);
          if(country.toLowerCase()!=="india")continue;
        }
        const hierarchy=entity.polygon.hierarchy?.getValue?.(C.JulianDate.now());
        addBoundaryHierarchy(hierarchy,lineColor,source.kind==="states"?2:4,C);
      }
      if(!boundaryEntities.length&&source.kind==="states")throw new Error("No state polygon boundaries were returned.");
      console.info("Loaded "+source.kind+" boundary lines.");
    }catch(error){
      console.warn("Boundary overlay unavailable:",source.kind,error);
    }
  }
  viewer.scene.requestRender();
}
export async function setBoundaries(enabled){
  boundariesEnabled=Boolean(enabled);
  boundarySources.forEach(source=>source.show=boundariesEnabled);
  boundaryEntities.forEach(entity=>entity.show=boundariesEnabled);
  if(viewer)viewer.scene.requestRender();
  return boundariesEnabled;
}
export function setStateLabels(enabled){
  stateLabelsEnabled=Boolean(enabled);updateStateLabelVisibility();
}
export async function setImagery(kind){
  if(!viewer) throw new Error("The globe is not ready yet.");
  const C=window.Cesium;
  const option=imageryOptions[kind];
  if(!option) throw new Error("That imagery layer is not supported.");
  viewer.imageryLayers.removeAll(true);
  let provider;
  let activeLabel=option.label;
  try{
    if(kind==="satellite"&&C.ArcGisMapServerImageryProvider?.fromUrl){
      provider=await C.ArcGisMapServerImageryProvider.fromUrl(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer",
        {enablePickFeatures:false}
      );
    }else{
      provider=new C.UrlTemplateImageryProvider({
        url:option.url,credit:option.credit,
        maximumLevel:kind==="topographic"?17:19
      });
    }
  }catch(error){
    console.warn("Primary "+kind+" imagery provider failed; falling back to OpenStreetMap.",error);
    provider=new C.UrlTemplateImageryProvider({
      url:"https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      credit:"© OpenStreetMap contributors",
      maximumLevel:19
    });
    activeLabel="Imagery fallback: © OpenStreetMap contributors";
  }
  const layer=viewer.imageryLayers.addImageryProvider(provider);
  layer.alpha=1;layer.show=true;
  let failedTiles=0;
  provider.errorEvent?.addEventListener(()=>{
    failedTiles++;
    if(kind==="satellite"&&failedTiles>=6&&!layer._fallbackApplied){
      layer._fallbackApplied=true;
      console.warn("Satellite tile service is failing repeatedly; switching to OpenStreetMap.");
      viewer.imageryLayers.remove(layer,false);
      const fallback=new C.UrlTemplateImageryProvider({
        url:"https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        credit:"© OpenStreetMap contributors",
        maximumLevel:19
      });
      viewer.imageryLayers.addImageryProvider(fallback);
      activeLabel="Imagery fallback: © OpenStreetMap contributors";
      const status=document.getElementById("mapStatus");
      if(status)status.textContent="SATELLITE TILES UNAVAILABLE · USING OPENSTREETMAP";
      viewer.scene.requestRender();
    }
  });
  viewer.scene.globe.show=true;
  viewer.scene.requestRender();
  return activeLabel;
}

const LOCKED_GLOBE_HEIGHT=4000000;
export function flyTo(lat,lon){
  if(!viewer) return;
  const C=window.Cesium;
  viewer.camera.flyTo({
    destination:C.Cartesian3.fromDegrees(lon,lat,LOCKED_GLOBE_HEIGHT),
    orientation:{heading:0,pitch:C.Math.toRadians(-90),roll:0},
    duration:1.25
  });
}

export function selectFeature(id,onSelect){
  const entity=markerEntities.get(id);
  if(!entity||!viewer) return;
  if(selectedId&&markerEntities.has(selectedId)){
    markerEntities.get(selectedId).label.show=markerEntities.get(selectedId).featureData.type==="State"&&stateLabelsEnabled&&viewer.camera.positionCartographic.height<9000000;
  }
  selectedId=id;
  entity.label.show=entity.featureData.type!=="State"||stateLabelsEnabled;
  viewer.selectedEntity=entity;
  onSelect(entity.featureData);
  const p=entity.featureData;
  flyTo(p.lat,p.lon);
}

export function setVisibleFeatures(ids){
  if(!viewer) return;
  const visible=new Set(ids);
  markerEntities.forEach((entity,id)=>{
    entity.show=visible.has(id);
    if(!entity.show && selectedId===id){
      selectedId=null;
      viewer.selectedEntity=undefined;
    }
  });
}
export function resetGlobe(){
  if(!viewer) return;
  selectedId=null;
  viewer.selectedEntity=undefined;
  flyTo(22.5,79);
}

export function zoomIn(){
  if(!viewer)return;
  const height=viewer.camera.positionCartographic.height;
  viewer.camera.zoomIn(Math.max(20000,height*0.32));
}
export function zoomOut(){
  if(!viewer)return;
  const height=viewer.camera.positionCartographic.height;
  viewer.camera.zoomOut(Math.max(20000,height*0.32));
}

export function flyToIndia(){flyTo(22.5,79)}
export function flyToAssam(){flyTo(26.2,92.8)}
export function flyToNortheast(){flyTo(26.4,93.2)}
export function getViewer(){return viewer}
