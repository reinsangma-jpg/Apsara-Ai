(function(){
  const select=document.getElementById("languageSelect");
  const menu=document.getElementById("infoMenuButton");
  const mobile=document.getElementById("infoMobileNav");
  if(select){
    try{
      const cookie=document.cookie.split("; ").find(item=>item.startsWith("googtrans="));
      const language=cookie?cookie.split("=")[1].split("/").filter(Boolean).pop():"en";
      if(["en","hi","as"].includes(language))select.value=language;
    }catch(error){}
    select.addEventListener("change",function(){
      const language=select.value;
      try{
        if(language==="en"){
          document.cookie="googtrans=;path=/;max-age=0;SameSite=Lax";
          document.cookie="googtrans=;path=/;domain="+location.hostname+";max-age=0;SameSite=Lax";
        }else{
          document.cookie="googtrans=/en/"+language+";path=/;max-age=31536000;SameSite=Lax";
          document.cookie="googtrans=/en/"+language+";path=/;domain="+location.hostname+";max-age=31536000;SameSite=Lax";
        }
      }catch(error){}
      const combo=document.querySelector(".goog-te-combo");
      if(combo){combo.value=language;combo.dispatchEvent(new Event("change"));}
      else location.reload();
    });
  }
  if(menu&&mobile){
    menu.addEventListener("click",function(){
      const open=mobile.classList.toggle("open");
      menu.setAttribute("aria-expanded",String(open));
      mobile.setAttribute("aria-hidden",String(!open));
    });
    const close=document.getElementById("infoCloseMenu");
    if(close)close.addEventListener("click",function(){
      mobile.classList.remove("open");menu.setAttribute("aria-expanded","false");mobile.setAttribute("aria-hidden","true");
    });
    mobile.querySelectorAll("a").forEach(link=>link.addEventListener("click",function(){
      mobile.classList.remove("open");menu.setAttribute("aria-expanded","false");mobile.setAttribute("aria-hidden","true");
    }));
  }
})();