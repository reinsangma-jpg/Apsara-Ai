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
  const C=window.Cesium;
  const element=document.getElementById(containerId);
  if(!C||!element)return null;
  try{
    // The hero Earth deliberately uses no Cesium atmosphere/dynamic lighting.
    // This avoids the setDynamicLighting render-loop crash seen on some cached builds.
    const skyAtmosphere = false;
    const heroViewer=new C.Viewer(containerId,{
      animation:false,timeline:false,baseLayerPicker:false,geocoder:false,
      homeButton:false,sceneModePicker:false,navigationHelpButton:false,
      fullscreenButton:false,infoBox:false,selectionIndicator:false,
      baseLayer:false,terrainProvider:new C.EllipsoidTerrainProvider(),
      requestRenderMode:false,shadows:false,shouldAnimate:false,
      showRenderLoopErrors:false,
      skyBox:false,
      skyAtmosphere:false
    });
    heroViewer.scene.renderError?.addEventListener((scene,error)=>{\n      console.error("Hero Earth render error; keeping the page usable:",error);\n      scene.requestRender?.();\n    });\n    heroViewer.scene.globe.baseColor=C.Color.fromCssColorString("#08233a");
    heroViewer.scene.globe.enableLighting=false;
    heroViewer.scene.backgroundColor=C.Color.TRANSPARENT;
    const controller=heroViewer.scene.screenSpaceCameraController;
    controller.enableRotate=true;
    controller.enableZoom=false;
    controller.enableTranslate=false;
    controller.enableTilt=false;
    controller.enableLook=false;
    controller.minimumZoomDistance=18500000;
    controller.maximumZoomDistance=18500000;
    const provider=new C.UrlTemplateImageryProvider({
      url:"https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      credit:"Esri World Imagery",maximumLevel:8
    });
    heroViewer.imageryLayers.addImageryProvider(provider);
    heroViewer.camera.setView({
      destination:C.Cartesian3.fromDegrees(78,22,22500000),
      orientation:{heading:0,pitch:C.Math.toRadians(-90),roll:0}
    });
    heroViewer.scene.screenSpaceCameraController.inertiaSpin=0.88;
    heroViewer.scene.requestRender();
    element._cesiumViewer=heroViewer;
    return heroViewer;
  }catch(error){
    console.warn("Hero Earth globe could not initialise:",error);
    element.classList.add("globe-unavailable");
    return null;
  }
}

export function waitForEarthReady(heroViewer,onProgress=()=>{},timeoutMs=28000){
  if(!heroViewer||heroViewer.isDestroyed?.())return Promise.resolve(false);
  const scene=heroViewer.scene;
  const globe=scene.globe;
  let maxPending=1;
  let stableFrames=0;
  let completed=false;
  let timeoutId=null;
  let removeProgress=null;
  let removeFrame=null;
  let lastProgress=26;
  const startedAt=performance.now();
  const imageryProvider=heroViewer.imageryLayers.length?heroViewer.imageryLayers.get(0).imageryProvider:null;
  const publish=(value,message)=>{
    const bounded=Math.max(lastProgress,Math.min(98,Math.round(value)));
    lastProgress=bounded;
    onProgress(bounded,message);
  };
  publish(30,"Waiting for the first satellite imagery tiles…");
  return new Promise(resolve=>{
    const finish=ready=>{
      if(completed)return;
      completed=true;
      if(timeoutId)clearTimeout(timeoutId);
      if(removeProgress)removeProgress();
      if(removeFrame)removeFrame();
      if(ready)publish(98,"Satellite imagery rendered. Opening the wall magazine…");
      resolve(ready);
    };
    if(globe.tileLoadProgressEvent?.addEventListener){
      removeProgress=globe.tileLoadProgressEvent.addEventListener(remaining=>{
        maxPending=Math.max(maxPending,remaining);
        if(remaining>0){
          const fraction=1-(remaining/maxPending);
          publish(30+fraction*62,"Loading satellite imagery… "+remaining+" map tiles remaining");
        }else{
          publish(94,"Finishing the Earth display…");
        }
      });
    }
    let firstRender=false;
    const afterRender=()=>{
      firstRender=true;
      const providerReady=!imageryProvider||imageryProvider.ready!==false;
      const minimumVisibleTime=performance.now()-startedAt>=1000;
      if(globe.tilesLoaded&&providerReady&&heroViewer.imageryLayers.length>0&&minimumVisibleTime)stableFrames++;
      else stableFrames=0;
      if(stableFrames>=4)finish(true);
    };
    removeFrame=scene.postRender.addEventListener(afterRender);
    timeoutId=setTimeout(()=>{
      finish(false);
    },timeoutMs);
    // A few frames may be required before Cesium starts requesting visible tiles.
    scene.requestRender();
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
  viewer.scene.renderError?.addEventListener((scene,error)=>{\n    console.error("Geography globe render error; keeping the magazine usable:",error);\n    scene.requestRender?.();\n  });\n  viewer.scene.globe.baseColor=C.Color.fromCssColorString("#071b2e");
  viewer.scene.globe.enableLighting=false;
  viewer.scene.skyAtmosphere=false;
  viewer.scene.backgroundColor=C.Color.fromCssColorString("#04101d");
  const cameraControls=viewer.scene.screenSpaceCameraController;
  cameraControls.enableRotate=true;
  cameraControls.enableZoom=false;
  cameraControls.enableTranslate=false;
  cameraControls.enableTilt=false;
  cameraControls.enableLook=false;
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
  const provider=new C.UrlTemplateImageryProvider({
    url:option.url,credit:option.credit,
    maximumLevel:kind==="topographic"?17:19
  });
  const layer=viewer.imageryLayers.addImageryProvider(provider);
  layer.alpha=1;
  viewer.scene.requestRender();
  return option.label;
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
export function flyToIndia(){flyTo(22.5,79)}
export function flyToAssam(){flyTo(26.2,92.8)}
export function flyToNortheast(){flyTo(26.4,93.2)}
export function getViewer(){return viewer}
