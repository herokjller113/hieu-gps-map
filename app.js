const $=id=>document.getElementById(id),canvas=$("map"),ctx=canvas.getContext("2d");
const DB="hieu-gps-map-db-v22",STORE="items";let maps=[],active=null,scale=1,gpsPos=null,watch=null,recording=false,track=[],marks=[];
function dbOpen(){return new Promise((res,rej)=>{let q=indexedDB.open(DB,1);q.onupgradeneeded=()=>q.result.createObjectStore(STORE);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}
async function dbSet(k,v){let d=await dbOpen();return new Promise((res,rej)=>{let t=d.transaction(STORE,"readwrite");t.objectStore(STORE).put(v,k);t.oncomplete=()=>{d.close();res()};t.onerror=()=>rej(t.error)})}
async function dbGet(k){let d=await dbOpen();return new Promise((res,rej)=>{let q=d.transaction(STORE).objectStore(STORE).get(k);q.onsuccess=()=>{d.close();res(q.result)};q.onerror=()=>rej(q.error)})}
function resize(){let r=canvas.getBoundingClientRect(),d=devicePixelRatio||1;canvas.width=r.width*d;canvas.height=r.height*d;draw()}window.addEventListener("resize",resize);
function project(lat,lon,epsg){if(epsg===4326)return [lon,lat];if(epsg===3857){return [lon*20037508.34/180,Math.log(Math.tan((90+lat)*Math.PI/360))/(Math.PI/180)*20037508.34/180]}if(epsg===32648){const a=6378137,f=1/298.257223563,k0=.9996,lon0=105*Math.PI/180,e2=f*(2-f),ep2=e2/(1-e2),phi=lat*Math.PI/180,lam=lon*Math.PI/180,N=a/Math.sqrt(1-e2*Math.sin(phi)**2),T=Math.tan(phi)**2,C=ep2*Math.cos(phi)**2,A=Math.cos(phi)*(lam-lon0),M=a*((1-e2/4-3*e2**2/64-5*e2**3/256)*phi-(3*e2/8+3*e2**2/32+45*e2**3/1024)*Math.sin(2*phi)+(15*e2**2/256+45*e2**3/1024)*Math.sin(4*phi)-(35*e2**3/3072)*Math.sin(6*phi));return [500000+k0*N*(A+(1-T+C)*A**3/6+(5-18*T+T*T+72*C-58*ep2)*A**5/120),k0*(M+N*Math.tan(phi)*(A*A/2+(5-T+9*C+4*C*C)*A**4/24+(61-58*T+T*T+600*C-330*ep2)*A**6/720))]}return null}
function contains(m,lat,lon){let p=project(lat,lon,m.epsg);if(!p)return false;let [a,b,c,d]=m.bbox;return p[0]>=a&&p[0]<=c&&p[1]>=b&&p[1]<=d}
function draw(){ctx.clearRect(0,0,canvas.width,canvas.height);if(!active){$("empty").hidden=false;return}$("empty").hidden=true;let r=active.canvas,k=Math.min(canvas.width/r.width,canvas.height/r.height)*scale,dw=r.width*k,dh=r.height*k,ox=(canvas.width-dw)/2,oy=(canvas.height-dh)/2;ctx.imageSmoothingEnabled=false;ctx.drawImage(r,ox,oy,dw,dh);if(gpsPos){let p=project(gpsPos.lat,gpsPos.lon,active.epsg);if(p){let [a,b,c,d]=active.bbox,x=(p[0]-a)/(c-a)*r.width,y=(d-p[1])/(d-b)*r.height;if(x>=0&&y>=0&&x<=r.width&&y<=r.height){ctx.beginPath();ctx.arc(ox+x*k,oy+y*k,9*(devicePixelRatio||1),0,7);ctx.fillStyle="#087cff";ctx.fill();ctx.lineWidth=3*(devicePixelRatio||1);ctx.strokeStyle="white";ctx.stroke()}}}}
function chooseMap(){if(!gpsPos)return;let candidates=maps.filter(m=>contains(m,gpsPos.lat,gpsPos.lon));if(candidates.length){let next=candidates.find(m=>m.id===active?.id)||candidates[0];if(next.id!==active?.id){active=next;scale=1;renderList();showMapInfo()}draw();$("gpsStatus").textContent=`GPS OK · ${active.name}`}else{$("gpsStatus").textContent="GPS OK · ngoài phạm vi các tờ đã nạp"}}
function showMapInfo(){$("mapInfo").textContent=active?`${active.name} · ${active.width}×${active.height}px · EPSG:${active.epsg||"?"}`:"Chưa chọn tờ bản đồ";$("crsInfo").textContent=active?`Phạm vi tọa độ bản đồ: X ${active.bbox[0].toFixed(1)}–${active.bbox[2].toFixed(1)} m; Y ${active.bbox[1].toFixed(1)}–${active.bbox[3].toFixed(1)} m.`:""}
function renderList(){$("mapList").innerHTML="";if(!maps.length){$("mapList").textContent="Chưa có bản đồ.";return}maps.forEach(m=>{let row=document.createElement("div");row.style.cssText="display:flex;gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid #e5ebe7";let b=document.createElement("button");b.textContent=(active?.id===m.id?"✓ ":"")+m.name;b.style.cssText="flex:1;text-align:left;border:0;background:#f1f6f2;padding:10px;border-radius:9px;color:#214b3b";b.onclick=()=>{active=m;scale=1;showMapInfo();renderList();draw()};let del=document.createElement("button");del.textContent="Xóa";del.onclick=async()=>{maps=maps.filter(x=>x.id!==m.id);await persistMaps();if(active?.id===m.id)active=maps[0]||null;renderList();showMapInfo();draw()};row.append(b,del);$("mapList").append(row)})}
async function persistMaps(){await dbSet("maps",maps.map(({canvas,...m})=>m));}
async function readFile(f){
  try{
    if(!window.GeoTIFF) throw new Error("Thư viện GeoTIFF chưa tải. Hãy mở ứng dụng khi có Internet rồi thử lại.");
    let t;
    if(typeof f.arrayBuffer==="function"){
      const buf=await f.arrayBuffer();
      t=await GeoTIFF.fromArrayBuffer(buf);
    }else{
      t=await GeoTIFF.fromBlob(f);
    }
    const im=await t.getImage();
    const ras=await im.readRasters({interleave:true});
    const w=im.getWidth(),h=im.getHeight(),s=im.getSamplesPerPixel();
    if(!w||!h||!s) throw new Error("Không đọc được kích thước hoặc số kênh của ảnh TIFF.");
    const c=document.createElement("canvas");
    c.width=w;c.height=h;
    const x=c.getContext("2d");
    if(!x) throw new Error("Không tạo được vùng ảnh trên thiết bị.");
    const id=x.createImageData(w,h);
    let lo=Infinity,hi=-Infinity,palette=null;
    try{palette=im.getColorMap?.()||null}catch(e){}
    for(const v of ras) if(Number.isFinite(v)){lo=Math.min(lo,v);hi=Math.max(hi,v)}
    const range=hi-lo||1;
    for(let i=0;i<w*h;i++){
      const v=ras[i*s];
      if(palette&&palette[0]?.length){
        const q=Math.max(0,Math.min(palette[0].length-1,Math.round(v)));
        id.data[i*4]=palette[0][q]>>8;
        id.data[i*4+1]=palette[1][q]>>8;
        id.data[i*4+2]=palette[2][q]>>8;
      }else{
        for(let ch=0;ch<3;ch++){
          const q=ras[i*s+Math.min(ch,s-1)];
          id.data[i*4+ch]=s===1?Math.round((q-lo)/range*255):Math.max(0,Math.min(255,q));
        }
      }
      id.data[i*4+3]=255;
    }
    x.putImageData(id,0,0);
    const keys=im.getGeoKeys()||{};
    const epsg=keys.ProjectedCSTypeGeoKey||keys.GeographicTypeGeoKey||null;
    const bbox=im.getBoundingBox();
    if(!bbox||bbox.length!==4||!bbox.every(Number.isFinite)) throw new Error("File TIFF không có phạm vi tọa độ hợp lệ (GeoTIFF bounding box).");
    const idKey=f.name+"_"+f.size+"_"+f.lastModified;
    const m={id:idKey,name:f.name,width:w,height:h,epsg,bbox,blob:f,canvas:c};
    maps=maps.filter(q=>q.id!==idKey);
    maps.push(m);active=m;
    await persistMaps();renderList();showMapInfo();draw();
  }catch(e){
    const detail=(e&&e.message)?e.message:String(e);
    alert("Không đọc được "+f.name+": "+detail);
    console.error("GeoTIFF import error:",e);
  }
}
async function handleFiles(list){for(const f of list)await readFile(f)}
$("files").onchange=e=>handleFiles(e.target.files);$("files2").onchange=e=>handleFiles(e.target.files);
$("zoomIn").onclick=()=>{scale=Math.min(12,scale*1.25);draw()};$("zoomOut").onclick=()=>{scale=Math.max(.2,scale/1.25);draw()};
function showGPS(p){let {latitude,longitude,accuracy}=p.coords;gpsPos={lat:latitude,lon:longitude};$("lat").textContent=latitude.toFixed(6);$("lon").textContent=longitude.toFixed(6);$("gpsStatus").textContent=`Có GPS · sai số khoảng ${Math.round(accuracy)} m`;if(recording){track.push({lat:latitude,lon:longitude,time:new Date().toISOString(),accuracy});dbSet("track",track)}chooseMap();draw()}
function locate(){if(!navigator.geolocation){alert("Thiết bị không hỗ trợ GPS.");return}$("gpsStatus").textContent="Đang tìm vị trí…";navigator.geolocation.getCurrentPosition(showGPS,e=>{alert("Không lấy được GPS: "+e.message);$("gpsStatus").textContent="Chưa lấy được GPS"},{enableHighAccuracy:true,maximumAge:0,timeout:30000});if(watch===null)watch=navigator.geolocation.watchPosition(showGPS,()=>{},{enableHighAccuracy:true,maximumAge:1000,timeout:30000})}
$("locate").onclick=locate;$("mark").onclick=async()=>{if(!gpsPos){alert("Bật GPS trước.");return}marks.push({...gpsPos,time:new Date().toISOString()});await dbSet("marks",marks);renderMarks()};
function renderMarks(){$("marks").innerHTML="";if(!marks.length){$("marks").innerHTML="<li>Chưa có điểm.</li>";return}marks.forEach((p,i)=>{let li=document.createElement("li");li.textContent=`Điểm ${i+1}: ${p.lat.toFixed(6)}, ${p.lon.toFixed(6)} · ${new Date(p.time).toLocaleString()}`;$("marks").append(li)})}
$("track").onclick=()=>{recording=!recording;$("track").textContent=recording?"■ Dừng ghi":"▶ Ghi hành trình";if(!recording)dbSet("track",track)};$("export").onclick=()=>{let b=new Blob([JSON.stringify({marks,track},null,2)],{type:"application/json"}),u=URL.createObjectURL(b),a=document.createElement("a");a.href=u;a.download="hieu-gps-data.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
function net(){$("offline").textContent=navigator.onLine?"Có Internet":"Đang ngoại tuyến"}window.addEventListener("online",net);window.addEventListener("offline",net);
(async()=>{try{let saved=await dbGet("maps");if(saved){for(let m of saved){if(m.blob){try{let t=await GeoTIFF.fromBlob(m.blob),im=await t.getImage(),ras=await im.readRasters({interleave:true}),w=im.getWidth(),h=im.getHeight(),s=im.getSamplesPerPixel(),c=document.createElement("canvas");c.width=w;c.height=h;let x=c.getContext("2d"),id=x.createImageData(w,h),lo=Infinity,hi=-Infinity,pal=null;try{pal=im.getColorMap?.()||null}catch(e){}for(let v of ras)if(Number.isFinite(v)){lo=Math.min(lo,v);hi=Math.max(hi,v)}let range=hi-lo||1;for(let i=0;i<w*h;i++){let v=ras[i*s];if(pal&&pal[0]?.length){let q=Math.max(0,Math.min(pal[0].length-1,Math.round(v)));id.data[i*4]=pal[0][q]>>8;id.data[i*4+1]=pal[1][q]>>8;id.data[i*4+2]=pal[2][q]>>8}else{id.data[i*4]=id.data[i*4+1]=id.data[i*4+2]=Math.round((v-lo)/range*255)}id.data[i*4+3]=255}x.putImageData(id,0,0);m.canvas=c;maps.push(m)}catch(e){console.warn("Echec restauration",m.name,e)}}}active=maps[0]||null}marks=await dbGet("marks")||[];track=await dbGet("track")||[];renderList();showMapInfo();renderMarks();draw()}catch(e){console.warn(e)}})();
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(console.error));resize();net();