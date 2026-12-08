
(() => {
  const gallery = document.querySelector(".cards");
  const track = document.createElement("div");
  track.className = "gallery-track";
  gallery.replaceWith(track);
  track.append(gallery, gallery.cloneNode(true));

  const panels = Array.from(track.querySelectorAll("img"));
  let centers = [];
  let galleryWidth = 0;
  function measureGallery() {
    galleryWidth = document.documentElement.clientWidth;
    centers = panels.map(panel => panel.offsetLeft + panel.offsetWidth / 2);
  }
  function curveGallery() {
    const offset = track.getBoundingClientRect().left;
    panels.forEach((panel, index) => {
      const position = Math.max(-1.25, Math.min(1.25, 2 * (centers[index] + offset) / galleryWidth - 1));
      const distance = Math.min(1, Math.abs(position));
      const scale = 0.80 + 0.27 * distance ** 1.5;
      const tilt = -position * 26;
      panel.style.transform = `translateY(${12 * (1 - distance)}px) perspective(${galleryWidth * 0.55}px) rotateY(${tilt}deg) scale(${scale})`;
    });
  }
  track.style.position = "relative";
  measureGallery();
  window.addEventListener("resize", measureGallery);
  const hero = document.querySelector("#hero");
  const figure = document.querySelector("#figure");
  const front = document.querySelector("#front");
  const canvas = document.querySelector("#reveal");
  const hintText = document.querySelector("#hintText");
  const touchMQ = matchMedia("(hover: none), (pointer: coarse)");
  let coarse;

  function syncTouch() {
    coarse = touchMQ.matches;
    hintText.textContent = coarse ? "滑动指尖，看看我的另一面" : "移动鼠标，看看我的另一面";
  }

  syncTouch();
  touchMQ.addEventListener("change", syncTouch);

  const mask = document.createElement("canvas");
  const buf = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const mctx = mask.getContext("2d");
  const bctx = buf.getContext("2d");
  const back = new Image();
  let backReady = false;
  let frontReady = false;
  let W, H, dpr;
  let last = null;
  let lastMove = performance.now();
  let lastAuto = null;
  let autoT = 0;
  let stamps = [];
  const LIFE = 1100;

  const whiteLayer = document.createElement("canvas");
  const digitalLayer = document.createElement("canvas");
  let needsPaint = true;
  let wasRevealing = false;
  function cachePortraits() {
    if (!canvas.width || !canvas.height || !frontReady) return;
    for (const layer of [whiteLayer, digitalLayer]) {
      layer.width = canvas.width;
      layer.height = canvas.height;
    }
    drawPortrait(whiteLayer.getContext("2d"), front);
    if (backReady) {
      const digital = digitalLayer.getContext("2d");
      drawPortrait(digital, back);
      digital.globalCompositeOperation = "destination-in";
      digital.drawImage(whiteLayer, 0, 0);
    }
    needsPaint = true;
  }
  function resize() {
    const rect = figure.getBoundingClientRect();
    W = rect.width;
    H = rect.height;
    dpr = Math.min(devicePixelRatio, 2);
    for (const layer of [canvas, mask, buf]) {
      layer.width = Math.round(W * dpr);
      layer.height = Math.round(H * dpr);
    }
    cachePortraits();
    last = null;
    lastAuto = null;
  }

  function loadFront() {
    frontReady = true;
    resize();
    canvas.classList.add("ready");
  }

  back.addEventListener("load", () => { backReady = true; cachePortraits(); });
  back.src = document.querySelectorAll('link[as="image"]')[1].href;
  resize();
  if (front.complete && front.naturalWidth) {
    loadFront();
  } else {
    front.addEventListener("load", loadFront, { once: true });
  }
  window.addEventListener("resize", resize);

  function addStamp(x, y, now) {
    const base = Math.max(W, 260) * (coarse ? 0.15 : 0.12);
    if (x < -base * 1.5 || x > W + base * 1.5 || y < -base * 1.5 || y > H + base * 1.5) return;
    const count = 3 + Math.floor(Math.random() * 3);
    const lobes = [];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const distance = Math.random() * base * 0.45;
      lobes.push({
        dx: Math.cos(angle) * distance,
        dy: Math.sin(angle) * distance,
        r: base * (0.45 + Math.random() * 0.55)
      });
    }
    stamps.push({ x, y, t: now, lobes });
  }

  function pointerTo(clientX, clientY, now) {
    const rect = figure.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (last) {
      const dx = x - last.x;
      const dy = y - last.y;
      const step = Math.max(W, 260) * 0.04;
      const intervals = Math.min(41, Math.ceil(Math.hypot(dx, dy) / step));
      for (let i = 1; i < intervals; i++) {
        addStamp(last.x + dx * i / intervals, last.y + dy * i / intervals, now);
      }
    }
    addStamp(x, y, now);
    last = { x, y };
    lastMove = now;
    lastAuto = null;
  }

  hero.addEventListener("pointermove", event => {
    pointerTo(event.clientX, event.clientY, performance.now());
  });
  hero.addEventListener("pointerleave", () => {
    last = null;
  });
  hero.addEventListener("pointerdown", ({ clientX, clientY }) => {
    pointerTo(clientX, clientY, performance.now());
  });

  function autoWander(now) {
    if (now - lastMove < 2500) return;
    autoT += 0.016;
    const x = W * (0.5 + Math.sin(autoT * 1.3) * 0.28);
    const y = H * (0.32 + Math.sin(autoT * 0.9 + 1) * 0.22);
    if (!lastAuto || Math.hypot(x - lastAuto.x, y - lastAuto.y) > W * 0.02) {
      addStamp(x, y, now);
      lastAuto = { x, y };
    }
  }

  function drawPortrait(context, img) {
    const scale = Math.min(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
    const width = img.naturalWidth * scale;
    const height = img.naturalHeight * scale;
    context.drawImage(img, (canvas.width - width) / 2, canvas.height - height, width, height);
  }

  let framePending = false;
  function scheduleHomeFrame() {
    if (framePending || ["#about","#projects"].includes(location.hash)) return;
    framePending = true;
    requestAnimationFrame(render);
  }
  function render(now) {
    framePending = false;
    if (["#about","#projects"].includes(location.hash)) return;
    curveGallery();
    if (coarse) autoWander(now);
    stamps = stamps.filter(stamp => now - stamp.t < LIFE);
    const revealing = stamps.length > 0 && backReady && frontReady;
    if (!revealing && !wasRevealing && !needsPaint) {
      scheduleHomeFrame();
      return;
    }
    wasRevealing = revealing;
    needsPaint = false;
    const { width, height } = canvas;

    mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    mctx.clearRect(0, 0, width / dpr, height / dpr);
    mctx.fillStyle = "#000";
    for (const stamp of stamps) {
      const k = 1 - Math.max(0, now - stamp.t) / LIFE;
      const scale = k < 0.75 ? k / 0.75 : 1;
      for (const { dx, dy, r } of stamp.lobes) {
        mctx.beginPath();
        mctx.arc(stamp.x + dx * scale, stamp.y + dy * scale, r * scale ** 0.8, 0, Math.PI * 2);
        mctx.fill();
      }
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, width, height);
    if (frontReady) ctx.drawImage(whiteLayer, 0, 0);

    if (revealing && width && height) {
      ctx.globalCompositeOperation = "destination-out";
      ctx.drawImage(mask, 0, 0);
      ctx.globalCompositeOperation = "source-over";

      if (frontReady && backReady) {
        bctx.globalCompositeOperation = "source-over";
        bctx.clearRect(0, 0, width, height);
        bctx.drawImage(mask, 0, 0);
        bctx.globalCompositeOperation = "source-in";
        bctx.drawImage(digitalLayer, 0, 0);
        ctx.drawImage(buf, 0, 0);
      }
    }

    scheduleHomeFrame();
  }

  const latin = document.querySelector(".latin");
  const han = document.querySelector(".han");
  const metrics = document.createElement("canvas").getContext("2d");
  function descent(element) {
    const style = getComputedStyle(element);
    metrics.font = style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
    return metrics.measureText(element.textContent).actualBoundingBoxDescent;
  }
  function alignTitle() {
    latin.style.transform = "translateY(" + (descent(han) - descent(latin)) + "px)";
  }
  document.fonts.ready.then(alignTitle);
  window.addEventListener("resize", alignTitle);
  const copyButton = document.querySelector(".email-card button");
  const emailAddress = document.querySelector("#email-address");
  const contact = copyButton.closest(".contact");
  let copyAttempt = 0;
  function resetCopy() {
    copyAttempt++;
    copyButton.classList.remove("copied");
    copyButton.setAttribute("aria-label", "复制邮箱");
  }
  contact.addEventListener("pointerleave", () => {
    if (contact.contains(document.activeElement)) document.activeElement.blur();
    resetCopy();
  });
  contact.addEventListener("focusout", event => {
    if (!contact.contains(event.relatedTarget)) resetCopy();
  });
  copyButton.addEventListener("click", async () => {
    resetCopy();
    const attempt = copyAttempt;
    let copied = false;
    try {
      await navigator.clipboard.writeText(emailAddress.textContent);
      copied = true;
    } catch {
      if (attempt !== copyAttempt) return;
      const range = document.createRange();
      range.selectNodeContents(emailAddress);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      try { copied = document.execCommand("copy"); }
      finally { selection.removeAllRanges(); }
    }
    if (copied && attempt === copyAttempt) {
      copyButton.classList.add("copied");
      copyButton.setAttribute("aria-label", "邮箱已复制");
    }
  });
  const about = document.querySelector("#about");
  const aboutLink = document.querySelector('a[href="#about"]');
  const nav = document.querySelector("header.nav");
  const introductions = {
    "同济大学硕士":"我在同济大学攻读管理科学与工程，获得硕士学位。",
    "AI 产品经理":"我主导 AI 宠物写真与周边定制小程序从需求验证到上线，把用户需求整理为宠物写真、人宠合照和文字创作三种体验。",
    "创业合伙人":"作为创业合伙人，我从 200 份问卷和 15 次深度访谈出发，推动宠物写真与实物周边结合，支持手机壳、木质拼图等 13 类定制。",
    "数据分析师":"在上汽奥迪 App 社区项目中，我用 SQL 分析发帖和互动路径。社区优化上线首月，用户互动率较上月相对提升 27%。"
  };
  const tagDetail = about.querySelector("#tag-detail");
  const tagButtons = about.querySelectorAll(".about-tags button");
  for (const button of tagButtons) {
    button.addEventListener("click", () => {
      const expand = button.getAttribute("aria-expanded") === "false";
      for (const tag of tagButtons) tag.setAttribute("aria-expanded", String(expand && tag === button));
      tagDetail.textContent = expand ? introductions[button.textContent] : "";
      tagDetail.hidden = !expand;
    });
  }
  const aboutHeading = document.querySelector("#about-heading");
  about.querySelector(".avatar-white").src = front.src;
  about.querySelector(".avatar-ai").src = back.src;
  const projects = document.querySelector("#projects");
  const stops = [...projects.querySelectorAll(".stop")];
  function expandExperience(selected) {
    for (const stop of stops) {
      const expanded = stop === selected;
      stop.inert = Boolean(selected && !expanded);
      stop.classList.toggle("expanded", expanded);
      const toggle = stop.querySelector("button");
      toggle.setAttribute("aria-expanded", String(expanded));
      toggle.querySelector(".stop-action span").textContent = expanded ? "收起" : "展开";
      stop.querySelector(".experience").inert = !expanded;
    }
  }
  for (const stop of stops) {
    stop.querySelector("button").addEventListener("click", () => {
      expandExperience(stop.classList.contains("expanded") ? null : stop);
    });
  }
  let projectEntry = document.querySelector('.links a[href="#projects"]');
  for (const link of document.querySelectorAll('a[href="#projects"]')) {
    link.addEventListener("click", () => { projectEntry = link; });
  }
  function routePage(animate) {
    const showAbout = location.hash === "#about";
    const showProjects = location.hash === "#projects";
    const returningTo = !projects.hidden ? projectEntry : !about.hidden ? aboutLink : null;
    projects.hidden = !showProjects;
    about.hidden = !showAbout;
    about.classList.toggle("arriving", showAbout && animate);
    nav.inert = hero.inert = showAbout || showProjects;
    document.body.style.overflowY = hero.inert ? "hidden" : "";
    if (showProjects) {
      expandExperience(null);
      projects.scrollTop = 0;
      projects.querySelector("h2").focus({preventScroll:true});
    } else if (showAbout) {
      about.scrollTop = 0;
      aboutHeading.focus({preventScroll:true});
    } else if (returningTo) {
      stamps = [];
      needsPaint = true;
      scheduleHomeFrame();
      returningTo.focus({preventScroll:true});
    }
  }
  window.addEventListener("hashchange", () => routePage(true));
  routePage(true);

  const profile = JSON.parse(document.querySelector("#public-profile").textContent);
  const form = about.querySelector("form");
  const input = form.querySelector("textarea");
  const send = form.querySelector("button");
  const log = about.querySelector(".letter-log");
  const history = [];
  const welcome = log.firstElementChild.cloneNode(true);
  const suggestions = [
    [...welcome.querySelectorAll("button")].map(button => button.textContent),
    ["你在同济大学读的是什么专业？","你如何用数据分析社区互动？"],
    ["宠物写真可以做成哪些周边？","如何联系你？"]
  ];
  let suggestionGroup = 0;
  let pendingRequest;
  function showWelcome() {
    const card = welcome.cloneNode(true);
    card.querySelectorAll("button").forEach((button, index) => {
      button.textContent = suggestions[suggestionGroup][index];
      button.onclick = () => ask(button.textContent);
    });
    log.replaceChildren(card);
  }
  function resetChat() {
    pendingRequest?.abort();
    pendingRequest = null;
    history.length = 0;
    lastFact = undefined;
    busy = false;
    input.value = "";
    syncSend();
    suggestionGroup = (suggestionGroup + 1) % suggestions.length;
    showWelcome();
    log.querySelector("button").focus({preventScroll:true});
  }
  let busy = false;
  let lastFact;
  function localReply(question) {
    const text = question.toLowerCase();
    const ranked = profile.map(fact => ({fact, score:fact[2].split("|").filter(word => text.includes(word)).length})).sort((a,b) => b.score-a.score);
    const fact = ranked[0].score ? ranked[0].fact : /具体|展开|然后|结果|举例|多少|继续/.test(text) ? lastFact : null;
    if (!fact || /薪资|营收|营收额|收入|年龄|生日|身份证|地址|成本|利润|手机号/.test(text)) {
      return {answer:"我的公开资料没有提供这方面的信息。你可以问我关于教育背景、宠物写真产品或上汽奥迪社区的经历。",source:""};
    }
    lastFact = fact;
    return {answer:fact[1],source:fact[0]};
  }
  function syncSend() { send.disabled = busy || !input.value.trim(); }
  input.addEventListener("input", syncSend);
  input.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
      event.preventDefault(); form.requestSubmit();
    }
  });
  function addText(parent,tag,text) {
    const el = document.createElement(tag);
    el.textContent = text; parent.append(el); return el;
  }
  async function ask(question) {
    if (busy || !question) return;
    busy = true; input.value = ""; syncSend();
    if (!history.length) log.replaceChildren();
    const letter = addText(log,"div",""); letter.className = "letter";
    const heading = addText(letter,"h3",question);
    const close = addText(heading,"button","");
    close.type = "button";
    close.className = "close-chat";
    close.setAttribute("aria-label","关闭对话并更换推荐问题");
    close.innerHTML = '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="m4 4 8 8m0-8-8 8"/></svg>';
    close.onclick = resetChat;
    const request = new AbortController();
    pendingRequest = request;
    const reply = addText(letter,"div",""); reply.className = "reply";
    const body = addText(reply,"p","正在查找资料…");
    log.scrollTop = log.scrollHeight;
    try {
      let result;
      if (location.protocol.startsWith("http") && document.documentElement.dataset.chat === "live") {
        const response = await fetch("/api/ask",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question,history:history.slice(-4)}),signal:AbortSignal.any([request.signal,AbortSignal.timeout(30000)])});
        if (!response.ok) throw Error();
        result = await response.json();
      } else { result = localReply(question); }
      if (request.signal.aborted) return;
      body.textContent = result.answer;
      history.push({question,answer:result.answer});
    } catch {
      if (request.signal.aborted) return;
      body.textContent = "暂时无法取得回答。";
      const retry = addText(reply,"button","重新提问");
      retry.onclick = () => { if (!busy) { letter.remove(); ask(question); } };
    } finally {
      if (pendingRequest === request) {
        pendingRequest = null; busy = false; syncSend(); log.scrollTop = log.scrollHeight;
      }
    }
  }
  showWelcome();
  form.addEventListener("submit",event => { event.preventDefault(); ask(input.value.trim()); });

  scheduleHomeFrame();
})();
